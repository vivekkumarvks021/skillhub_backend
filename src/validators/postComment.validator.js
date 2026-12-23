const validatePostComment = (req, res, next) => {
  const { content } = req.body || {};

  const errors = [];

  if (typeof content !== "string" || !content.trim()) {
    errors.push("Comment is required");
  } else if (content.trim().length > 1000) {
    errors.push("Comment cannot exceed 1000 characters");
  }

  if (errors.length) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  req.validatedCommentData = {
    content: content.trim(),
  };

  next();
};

module.exports = { validatePostComment };
