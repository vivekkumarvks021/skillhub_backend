function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "An account with these details already exists",
    });
  }

  if (error.type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON request body",
    });
  }

  if (error.statusCode === 401) {
    return res.status(401).json({
      success: false,
      message: error.message,
    });
  }

  console.error("Request failed:", error.message);

  return res.status(500).json({
    success: false,
    message: "Something went wrong",
  });
}

module.exports = errorHandler;
