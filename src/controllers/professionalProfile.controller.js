const professionalProfileService = require("../services/professionalProfile.service");

const sendResponse = (res, data, message, statusCode = 200) => {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
};

const asyncHandler = (handler) => {
  return async (req, res, next) => {
    try {
      await handler(req, res, next);
    } catch (error) {
      next(error);
    }
  };
};

const getUserId = (req) => {
  const userId = req.user?._id || req.user?.id;

  if (!userId) {
    const error = new Error("Authentication required");
    error.statusCode = 401;
    throw error;
  }

  return userId;
};

const createProfile = asyncHandler(async (req, res) => {
  const profile = await professionalProfileService.createProfile({
    userId: getUserId(req),
    role: req.user.role,
    payload: req.body,
  });

  return sendResponse(
    res,
    profile,
    "Professional profile created successfully",
    201,
  );
});

const getMyProfile = asyncHandler(async (req, res) => {
  const profile = await professionalProfileService.getMyProfile(getUserId(req));

  return sendResponse(
    res,
    profile,
    profile
      ? "Professional profile fetched successfully"
      : "Professional profile not created yet",
  );
});

const getPublicProfile = asyncHandler(async (req, res) => {
  const profile = await professionalProfileService.getPublicProfile(
    req.params.userId,
  );

  return sendResponse(
    res,
    profile,
    "Professional profile fetched successfully",
  );
});

const updateProfile = asyncHandler(async (req, res) => {
  const profile = await professionalProfileService.updateProfile({
    userId: getUserId(req),
    role: req.user.role,
    payload: req.body,
  });

  return sendResponse(
    res,
    profile,
    "Professional profile updated successfully",
  );
});

const addExperience = asyncHandler(async (req, res) => {
  const profile = await professionalProfileService.addExperience({
    userId: getUserId(req),
    payload: req.body,
  });

  return sendResponse(res, profile, "Experience added successfully", 201);
});

const updateExperience = asyncHandler(async (req, res) => {
  const profile = await professionalProfileService.updateExperience({
    userId: getUserId(req),
    experienceId: req.params.id,
    payload: req.body,
  });

  return sendResponse(res, profile, "Experience updated successfully");
});

const deleteExperience = asyncHandler(async (req, res) => {
  const profile = await professionalProfileService.deleteExperience({
    userId: getUserId(req),
    experienceId: req.params.id,
  });

  return sendResponse(res, profile, "Experience deleted successfully");
});

const addEducation = asyncHandler(async (req, res) => {
  const profile = await professionalProfileService.addEducation({
    userId: getUserId(req),
    payload: req.body,
  });

  return sendResponse(res, profile, "Education added successfully", 201);
});

const updateEducation = asyncHandler(async (req, res) => {
  const profile = await professionalProfileService.updateEducation({
    userId: getUserId(req),
    educationId: req.params.id,
    payload: req.body,
  });

  return sendResponse(res, profile, "Education updated successfully");
});

const deleteEducation = asyncHandler(async (req, res) => {
  const profile = await professionalProfileService.deleteEducation({
    userId: getUserId(req),
    educationId: req.params.id,
  });

  return sendResponse(res, profile, "Education deleted successfully");
});

const updateSkills = asyncHandler(async (req, res) => {
  const profile = await professionalProfileService.updateSkills({
    userId: getUserId(req),
    skills: req.body.skills,
  });

  return sendResponse(res, profile, "Skills updated successfully");
});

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
