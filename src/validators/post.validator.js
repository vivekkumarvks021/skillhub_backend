const validatePost = (req, res, next) => {
  const { content } = req.body || {};

  const errors = [];

  if (typeof content !== "string" || !content.trim()) {
    errors.push("Post content is required");
  } else if (content.trim().length > 3000) {
    errors.push("Post content cannot exceed 3000 characters");
  }

  if (errors.length) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  req.validatedPostData = {
    content: content.trim(),
  };

  next();
};

module.exports = { validatePost };
