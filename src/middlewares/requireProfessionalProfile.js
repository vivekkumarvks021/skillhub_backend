const ProfessionalProfile = require("../models/professionalProfile.model");

const requireProfessionalProfile = async (req, res, next) => {
  try {
    const userId = req.user?._id || req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const profile = await ProfessionalProfile.findOne({
      user: userId,
    })
      .select("_id user isPublic")
      .lean();

    if (!profile) {
      return res.status(403).json({
        success: false,
        code: "PROFESSIONAL_PROFILE_REQUIRED",
        message: "Please create your professional profile first",
      });
    }

    req.professionalProfile = profile;

    next();
  } catch (error) {
    next(error);
  }
};

module.exports = requireProfessionalProfile;
