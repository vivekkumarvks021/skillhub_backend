const validatePost = (req, res, next) => {
  const { content = "" } = req.body || {};

  const errors = [];

  if (typeof content !== "string") {
    errors.push("Invalid post content");
  } else if (content.trim().length > 3000) {
    errors.push("Post content cannot exceed 3000 characters");
  } else if (req.method === "POST" && !content.trim() && !req.files?.length) {
    errors.push("Post content or attachment is required");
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
