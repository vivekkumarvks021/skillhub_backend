const validateJobApplication = (req, res, next) => {
  const { coverLetter = "" } = req.body || {};

  const errors = [];

  if (typeof coverLetter !== "string" || coverLetter.length > 3000) {
    errors.push("Invalid cover letter");
  }

  if (errors.length) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  req.validatedApplicationData = {
    coverLetter: coverLetter.trim(),
  };

  next();
};

module.exports = { validateJobApplication };
