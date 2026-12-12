function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  // MongoDB duplicate key error
  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "An account with these details already exists",
    });
  }

  // Invalid JSON request body
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON request body",
    });
  }

  // Handle custom HTTP errors
  const statusCode = error.statusCode || error.status || 500;

  if (Number.isInteger(statusCode) && statusCode >= 400 && statusCode < 500) {
    return res.status(statusCode).json({
      success: false,
      message: error.message,
    });
  }

  // Unexpected server errors
  console.error("Request failed:", error.message);

  return res.status(500).json({
    success: false,
    message: "Something went wrong",
  });
}

module.exports = errorHandler;
