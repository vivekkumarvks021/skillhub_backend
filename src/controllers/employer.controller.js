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

module.exports = {
  registerEmployer,
  getEmployerProfile,
};
