const ProfessionalProfile = require("../models/professionalProfile.model");

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const findProfileOrThrow = async (userId) => {
  const profile = await ProfessionalProfile.findOne({
    user: userId,
  });

  if (!profile) {
    throw createError("Professional profile not found", 404);
  }

  return profile;
};

const saveProfile = async (profile) => {
  try {
    await profile.save();

    await profile.populate("user", "name role");

    return profile.toObject();
  } catch (error) {
    if (error.name === "VersionError") {
      throw createError(
        "Profile was modified. Please refresh and try again.",
        409,
      );
    }

    throw error;
  }
};

const createProfile = async ({ userId, role, payload }) => {
  if (!["developer", "employer"].includes(role)) {
    throw createError(
      "You are not authorized to create a professional profile",
      403,
    );
  }

  if (role === "employer" && payload.openToWork !== undefined) {
    throw createError("Open to work is only available for developers", 403);
  }

  const existingProfile = await ProfessionalProfile.exists({
    user: userId,
  });

  if (existingProfile) {
    throw createError("Professional profile already exists", 409);
  }

  try {
    const profile = await ProfessionalProfile.create({
      ...payload,
      user: userId,
    });

    await profile.populate("user", "name role");

    return profile.toObject();
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.user) {
      throw createError("Professional profile already exists", 409);
    }

    throw error;
  }
};

const getMyProfile = async (userId) => {
  return ProfessionalProfile.findOne({
    user: userId,
  })
    .populate("user", "name role")
    .lean();
};

const getPublicProfile = async (userId) => {
  const profile = await ProfessionalProfile.findOne({
    user: userId,
    isPublic: true,
  })
    .populate("user", "name role")
    .lean();

  if (!profile) {
    throw createError("Professional profile not found", 404);
  }

  return profile;
};

const updateProfile = async ({ userId, role, payload }) => {
  const profile = await findProfileOrThrow(userId);

  if (role === "employer" && payload.openToWork !== undefined) {
    throw createError("Open to work is only available for developers", 403);
  }

  const allowedFields = [
    "headline",
    "about",
    "location",
    "profileImageUrl",
    "coverImageUrl",
    "skills",
    "openToWork",
    "isPublic",
  ];

  allowedFields.forEach((field) => {
    if (payload[field] !== undefined) {
      profile.set(field, payload[field]);
    }
  });

  if (payload.socialLinks) {
    const allowedLinks = ["linkedin", "github", "portfolio"];

    allowedLinks.forEach((field) => {
      if (payload.socialLinks[field] !== undefined) {
        profile.set(`socialLinks.${field}`, payload.socialLinks[field]);
      }
    });
  }

  return saveProfile(profile);
};

const validateExperienceDates = (experience) => {
  const { startDate, endDate, isCurrentlyWorking } = experience;

  if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
    throw createError("End date cannot be before start date", 400);
  }

  if (isCurrentlyWorking && endDate) {
    throw createError("End date must be empty for current employment", 400);
  }
};

const addExperience = async ({ userId, payload }) => {
  const profile = await findProfileOrThrow(userId);

  if (profile.experience.length >= 50) {
    throw createError("Maximum 50 experiences are allowed", 400);
  }

  validateExperienceDates(payload);

  profile.experience.push(payload);

  return saveProfile(profile);
};

const updateExperience = async ({ userId, experienceId, payload }) => {
  const profile = await findProfileOrThrow(userId);

  const experience = profile.experience.id(experienceId);

  if (!experience) {
    throw createError("Experience not found", 404);
  }

  experience.set(payload);

  validateExperienceDates(experience);

  return saveProfile(profile);
};

const deleteExperience = async ({ userId, experienceId }) => {
  const profile = await findProfileOrThrow(userId);

  const experience = profile.experience.id(experienceId);

  if (!experience) {
    throw createError("Experience not found", 404);
  }

  experience.deleteOne();

  return saveProfile(profile);
};

const validateEducationDates = (education) => {
  const { startDate, endDate } = education;

  if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
    throw createError("End date cannot be before start date", 400);
  }
};

const addEducation = async ({ userId, payload }) => {
  const profile = await findProfileOrThrow(userId);

  if (profile.education.length >= 50) {
    throw createError("Maximum 50 education records are allowed", 400);
  }

  validateEducationDates(payload);

  profile.education.push(payload);

  return saveProfile(profile);
};

const updateEducation = async ({ userId, educationId, payload }) => {
  const profile = await findProfileOrThrow(userId);

  const education = profile.education.id(educationId);

  if (!education) {
    throw createError("Education not found", 404);
  }

  education.set(payload);

  validateEducationDates(education);

  return saveProfile(profile);
};

const deleteEducation = async ({ userId, educationId }) => {
  const profile = await findProfileOrThrow(userId);

  const education = profile.education.id(educationId);

  if (!education) {
    throw createError("Education not found", 404);
  }

  education.deleteOne();

  return saveProfile(profile);
};

const updateSkills = async ({ userId, skills }) => {
  const profile = await findProfileOrThrow(userId);

  profile.skills = skills;

  return saveProfile(profile);
};

module.exports = {
  createProfile,
  getMyProfile,
  getPublicProfile,
  updateProfile,

  addExperience,
  updateExperience,
  deleteExperience,

  addEducation,
  updateEducation,
  deleteEducation,

  updateSkills,
};
