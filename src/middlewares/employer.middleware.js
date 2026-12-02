const EmployerProfile = require("../models/employerProfile.model");

const requireVerifiedEmployer = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const employerProfile = await EmployerProfile.findOne({
      user: userId,
    })
      .select("user company verificationStatus")
      .populate({
        path: "company",
        select: "name isActive",
      })
      .lean();

    // 1. Check employer profile
    if (!employerProfile) {
      return res.status(403).json({
        success: false,
        code: "EMPLOYER_PROFILE_NOT_FOUND",
        message: "Employer profile not found",
      });
    }

    // 2. Check verification status
    if (employerProfile.verificationStatus !== "approved") {
      return res.status(403).json({
        success: false,
        code: "EMPLOYER_NOT_VERIFIED",
        message: "Employer verification is required",
        verificationStatus: employerProfile.verificationStatus,
      });
    }

    // 3. Check company existence
    if (!employerProfile.company) {
      return res.status(403).json({
        success: false,
        code: "COMPANY_NOT_FOUND",
        message: "Associated company not found",
      });
    }

    // 4. Check company activation status
    if (employerProfile.company.isActive !== true) {
      return res.status(403).json({
        success: false,
        code: "COMPANY_INACTIVE",
        message: "Your company is currently inactive",
      });
    }

    // 5. Attach employer context to request
    req.employer = {
      id: employerProfile._id,
      userId: employerProfile.user,
      companyId: employerProfile.company._id,
      companyName: employerProfile.company.name,
      verificationStatus: employerProfile.verificationStatus,
    };

    next();
  } catch (error) {
    next(error);
  }
};

module.exports = {
  requireVerifiedEmployer,
};
