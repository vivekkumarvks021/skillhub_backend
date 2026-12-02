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

module.exports = {
  registerEmployer,
};
