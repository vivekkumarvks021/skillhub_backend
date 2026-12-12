const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const User = require("../models/user.model");
const EmployerProfile = require("../models/employerProfile.model");
const { normalizeDomain } = require("../utils/domain.util");

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const getCompanyDomain = (website) => {
  try {
    return normalizeDomain(website);
  } catch (error) {
    throw createError(error.message, 400);
  }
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

      // 3. Create employer profile
      const [employerProfile] = await EmployerProfile.create(
        [
          {
            user: user._id,

            company: null,

            companyInformation: {
              name: company.name.trim(),
              website: company.website.trim(),
              domain,
              industry: company.industry.trim(),
              companySize: company.companySize,
              headquarters: company.headquarters.trim(),
              description: company.description?.trim() || "",
              foundedYear: company.foundedYear,
            },

            designation: designation.trim(),
            workEmail: normalizedEmail,
            phone: phone?.trim() || "",
            verificationStatus: "pending",
          },
        ],
        { session },
      );

      // 4. Prepare response
      return {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
        },

        company: null,

        companyInformation: employerProfile.companyInformation.toObject(),

        employerProfile: {
          id: employerProfile._id,
          designation: employerProfile.designation,
          verificationStatus: employerProfile.verificationStatus,
        },
      };
    });

    return result;
  } catch (error) {
    console.log("Error message:", error.message);
    console.log("Error statusCode:", error.statusCode);
    console.log("Error code:", error.code);

    if (error.code === 11000) {
      if (error.keyPattern?.email || error.keyValue?.email) {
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

  const {
    user,
    company,
    companyInformation,
    verificationStatus,
    designation,
    workEmail,
    phone,
  } = profile;

  if (!user) {
    throw createError("Employer user not found", 409);
  }

  const isApproved = verificationStatus === "approved";

  if (isApproved && !company) {
    throw createError("Verified company not found", 409);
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

    designation,
    workEmail,
    phone,
    company,
    companyInformation,
    verification: {
      status: verificationStatus,
      rejectionReason: profile.rejectionReason,
      reviewedAt: profile.reviewedAt,
    },
  };
};

const updateEmployerProfile = async (user, payload) => {
  const { _id: userId } = user;
  const { name, designation, phone, companyInformation } = payload;

  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(async () => {
      const profile = await EmployerProfile.findOne({
        user: userId,
      }).session(session);

      if (!profile) {
        throw createError("Employer profile not found", 404);
      }

      const {
        verificationStatus,
        updatedAt,
        companyInformation: existingCompanyInformation,
      } = profile;

      const profileUpdates = {};

      // Personal information
      if (designation !== undefined && designation !== profile.designation) {
        profileUpdates.designation = designation;
      }

      if (phone !== undefined && phone !== profile.phone) {
        profileUpdates.phone = phone;
      }

      // Company information
      if (companyInformation !== undefined) {
        const allowedFields = [
          "name",
          "website",
          "industry",
          "companySize",
          "headquarters",
          "foundedYear",
          "description",
        ];

        for (const [field, value] of Object.entries(companyInformation)) {
          if (!allowedFields.includes(field)) {
            throw createError(`Invalid company field: ${field}`, 400);
          }

          if (value === existingCompanyInformation?.[field]) {
            continue;
          }

          if (verificationStatus !== "rejected") {
            throw createError(
              "Company information can only be updated after rejection",
              403,
            );
          }

          profileUpdates[`companyInformation.${field}`] = value;

          if (field === "website") {
            profileUpdates["companyInformation.domain"] =
              getCompanyDomain(value);
          }
        }
      }

      // Update name only if changed
      let isNameChanged = false;

      if (name !== undefined) {
        const result = await User.updateOne(
          { _id: userId, name: { $ne: name } },
          { $set: { name } },
          { session, runValidators: true },
        );

        isNameChanged = result.modifiedCount > 0;
      }

      // No changes
      if (!isNameChanged && !Object.keys(profileUpdates).length) {
        return {
          id: profile._id,
          verificationStatus,
          updated: false,
          requiresReverification: false,
        };
      }

      // Check reverification requirement
      const requiresReverification = verificationStatus === "rejected";

      if (requiresReverification) {
        Object.assign(profileUpdates, {
          company: null,
          verificationStatus: "pending",
          rejectionReason: "",
          reviewedBy: null,
          reviewedAt: null,
        });
      }

      // Update employer profile
      const updatedProfile = await EmployerProfile.findOneAndUpdate(
        {
          _id: profile._id,
          verificationStatus,
          updatedAt,
        },
        {
          $set: {
            ...profileUpdates,
            updatedAt: new Date(),
          },
        },
        {
          returnDocument: "after",
          runValidators: true,
          session,
        },
      );

      if (!updatedProfile) {
        throw createError(
          "Profile has changed. Please refresh and try again.",
          409,
        );
      }

      return {
        id: updatedProfile._id,
        designation: updatedProfile.designation,
        phone: updatedProfile.phone,
        companyInformation: updatedProfile.companyInformation,
        verificationStatus: updatedProfile.verificationStatus,
        updatedAt: updatedProfile.updatedAt,
        updated: true,
        requiresReverification,
      };
    });
  } finally {
    await session.endSession();
  }
};

module.exports = {
  registerEmployer,
  getEmployerProfile,
  updateEmployerProfile,
};
