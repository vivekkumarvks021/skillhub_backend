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

const updateEmployerProfile = async (userId, payload) => {
  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(async () => {
      const user = await User.findById(userId).session(session);

      if (!user) {
        throw createError("User not found", 404);
      }

      const profile = await EmployerProfile.findOne({
        user: userId,
      }).session(session);

      if (!profile) {
        throw createError("Employer profile not found", 404);
      }

      const profileUpdates = {};

      const isNameChanged =
        payload.name !== undefined && payload.name !== user.name;

      const isDesignationChanged =
        payload.designation !== undefined &&
        payload.designation !== profile.designation;

      const isPhoneChanged =
        payload.phone !== undefined && payload.phone !== profile.phone;

      const hasVerificationChanges = isNameChanged || isDesignationChanged;

      const hasChanges = hasVerificationChanges || isPhoneChanged;

      if (!hasChanges) {
        return {
          id: profile._id,
          verificationStatus: profile.verificationStatus,
          updated: false,
          requiresReverification: false,
        };
      }

      // Update user name
      if (isNameChanged) {
        user.name = payload.name;
        await user.save({ session });
      }

      // Update employer-specific fields
      if (isDesignationChanged) {
        profileUpdates.designation = payload.designation;
      }

      if (isPhoneChanged) {
        profileUpdates.phone = payload.phone;
      }

      // Approved employer must be verified again
      const requiresReverification =
        profile.verificationStatus === "approved" && hasVerificationChanges;

      if (requiresReverification) {
        profileUpdates.verificationStatus = "pending";
        profileUpdates.rejectionReason = "";
        profileUpdates.reviewedBy = null;
        profileUpdates.reviewedAt = null;
      }

      // Refresh review version even for name-only changes
      profileUpdates.updatedAt = new Date();

      const updatedProfile = await EmployerProfile.findOneAndUpdate(
        { _id: profile._id },
        { $set: profileUpdates },
        {
          new: true,
          runValidators: true,
          session,
        },
      );

      if (!updatedProfile) {
        throw createError("Employer profile not found", 404);
      }

      return {
        id: updatedProfile._id,
        name: user.name,
        designation: updatedProfile.designation,
        phone: updatedProfile.phone,
        verificationStatus: updatedProfile.verificationStatus,
        updated: true,
        requiresReverification,
        updatedAt: updatedProfile.updatedAt,
      };
    });
  } finally {
    await session.endSession();
  }
};

const resubmitEmployerProfile = async (userId) => {
  const updatedProfile = await EmployerProfile.findOneAndUpdate(
    {
      user: userId,
      verificationStatus: "rejected",
    },
    {
      $set: {
        verificationStatus: "pending",
        rejectionReason: "",
        reviewedBy: null,
        reviewedAt: null,
      },
    },
    {
      new: true,
      runValidators: true,
    },
  )
    .select(
      `
        verificationStatus
        rejectionReason
        reviewedAt
        updatedAt
      `,
    )
    .lean();

  if (!updatedProfile) {
    const existingProfile = await EmployerProfile.findOne({
      user: userId,
    })
      .select("verificationStatus")
      .lean();

    if (!existingProfile) {
      throw createError("Employer profile not found", 404);
    }

    throw createError(
      "Only rejected employers can resubmit their profile",
      409,
    );
  }

  return {
    id: updatedProfile._id,
    verificationStatus: updatedProfile.verificationStatus,
    rejectionReason: updatedProfile.rejectionReason,
    reviewedAt: updatedProfile.reviewedAt,
    updatedAt: updatedProfile.updatedAt,
  };
};

module.exports = {
  registerEmployer,
  getEmployerProfile,
  updateEmployerProfile,
  resubmitEmployerProfile,
};
