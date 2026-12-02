const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const User = require("../models/user.model");
const Company = require("../models/company.model");
const EmployerProfile = require("../models/employerProfile.model");

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const getCompanyDomain = (website) => {
  return new URL(website).hostname.toLowerCase().replace(/^www\./, "");
};

const registerEmployer = async (payload) => {
  const { name, email, password, designation, phone, company } = payload;

  const normalizedEmail = email.trim().toLowerCase();
  const domain = getCompanyDomain(company.website);

  const hashedPassword = await bcrypt.hash(password, 12);

  const session = await mongoose.startSession();

  try {
    const result = await session.withTransaction(async () => {
      // 1. Check duplicate user
      const existingUser = await User.findOne({
        email: normalizedEmail,
      }).session(session);

      if (existingUser) {
        throw createError("Email already registered", 409);
      }

      // 2. Create employer user
      const [user] = await User.create(
        [
          {
            name: name.trim(),
            email: normalizedEmail,
            password: hashedPassword,
            role: "employer",
          },
        ],
        { session },
      );

      // 3. Find existing company
      let companyRecord = await Company.findOne({
        domain,
      }).session(session);

      // 4. Create company if not available
      if (!companyRecord) {
        [companyRecord] = await Company.create(
          [
            {
              name: company.name.trim(),
              website: company.website.trim(),
              domain,
              industry: company.industry.trim(),
              companySize: company.companySize,
              headquarters: company.headquarters.trim(),
              description: company.description?.trim() || "",
              foundedYear: company.foundedYear,
              createdBy: user._id,
            },
          ],
          { session },
        );
      }

      if (!companyRecord.isActive) {
        throw createError("Company is inactive", 403);
      }

      // 5. Create employer profile
      const [employerProfile] = await EmployerProfile.create(
        [
          {
            user: user._id,
            company: companyRecord._id,
            designation: designation.trim(),
            workEmail: normalizedEmail,
            phone: phone?.trim() || "",
            verificationStatus: "pending",
          },
        ],
        { session },
      );

      // 6. Prepare response
      return {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
        },

        company: {
          id: companyRecord._id,
          name: companyRecord.name,
          domain: companyRecord.domain,
        },

        employerProfile: {
          id: employerProfile._id,
          designation: employerProfile.designation,
          verificationStatus: employerProfile.verificationStatus,
        },
      };
    });

    return result;
  } catch (error) {
    if (error.code === 11000) {
      if (error.keyPattern?.email) {
        throw createError("Email already registered", 409);
      }

      throw createError("Registration conflict. Please try again.", 409);
    }

    throw error;
  } finally {
    await session.endSession();
  }
};

const getEmployerProfile = async (userId) => {
  const profile = await EmployerProfile.findOne({
    user: userId,
  })
    .select("-__v")
    .populate({
      path: "user",
      select: "name email role createdAt",
    })
    .populate({
      path: "company",
      select: `
        name
        website
        domain
        logoUrl
        description
        industry
        companySize
        headquarters
        foundedYear
        isActive
      `,
    })
    .lean();

  if (!profile) {
    throw createError("Employer profile not found", 404);
  }

  const { user, company } = profile;

  if (!user || !company) {
    throw createError("Employer profile data is incomplete", 409);
  }

  return {
    id: profile._id,

    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    },

    designation: profile.designation,
    workEmail: profile.workEmail,
    phone: profile.phone,

    company: {
      id: company._id,
      name: company.name,
      website: company.website,
      domain: company.domain,
      logoUrl: company.logoUrl,
      description: company.description,
      industry: company.industry,
      companySize: company.companySize,
      headquarters: company.headquarters,
      foundedYear: company.foundedYear,
      isActive: company.isActive,
    },

    verification: {
      status: profile.verificationStatus,
      rejectionReason: profile.rejectionReason,
      reviewedAt: profile.reviewedAt,
    },

    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  };
};

module.exports = {
  registerEmployer,
  getEmployerProfile,
};
