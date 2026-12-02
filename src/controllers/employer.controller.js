const employerService = require("../services/employer.service");

const registerEmployer = async (req, res, next) => {
  try {
    const data = await employerService.registerEmployer(req.body);

    return res.status(201).json({
      success: true,
      message: "Employer registered successfully. Awaiting admin approval.",
      data,
    });
  } catch (error) {
    next(error);
  }
};

const getEmployerProfile = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const data = await employerService.getEmployerProfile(userId);

    return res.status(200).json({
      success: true,
      message: "Employer profile fetched successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

const updateEmployerProfile = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const data = await employerService.updateEmployerProfile(
      userId,
      req.validatedBody,
    );

    let message = "Employer profile updated successfully";

    if (!data.updated) {
      message = "No changes detected";
    } else if (data.requiresReverification) {
      message =
        "Profile updated successfully. Admin re-verification is required.";
    }

    return res.status(200).json({
      success: true,
      message,
      data,
    });
  } catch (error) {
    next(error);
  }
};

const resubmitEmployerProfile = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const data = await employerService.resubmitEmployerProfile(userId);

    return res.status(200).json({
      success: true,
      message:
        "Employer profile resubmitted successfully. Awaiting admin approval.",
      data,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  registerEmployer,
  getEmployerProfile,
  updateEmployerProfile,
  resubmitEmployerProfile,
};
