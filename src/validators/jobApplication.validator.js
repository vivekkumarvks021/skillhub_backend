const validateJobApplication = (req, res, next) => {
  const { resumeUrl = "", coverLetter = "" } = req.body || {};

  const errors = [];

  if (typeof coverLetter !== "string" || coverLetter.length > 3000) {
    errors.push("Invalid cover letter");
  }

  if (typeof resumeUrl !== "string" || resumeUrl.length > 2048) {
    errors.push("Invalid resume URL");
  } else if (resumeUrl) {
    try {
      const url = new URL(resumeUrl);

      if (url.protocol !== "https:" || url.username || url.password) {
        errors.push("Resume URL must be a valid HTTPS URL");
      }
    } catch {
      errors.push("Invalid resume URL");
    }
  }

  if (errors.length) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  req.validatedApplicationData = {
    resumeUrl: resumeUrl.trim(),
    coverLetter: coverLetter.trim(),
  };

  next();
};

module.exports = { validateJobApplication };
