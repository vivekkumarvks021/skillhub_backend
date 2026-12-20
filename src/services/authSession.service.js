const jwt = require("jsonwebtoken");
const User = require("../models/user.model");

// ==================== Helper ====================

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;

  return error;
};

// ==================== Authenticate Session ====================

const authenticateSession = async (token) => {
  // 1. Validate token
  if (typeof token !== "string" || !token.trim()) {
    throw createError("Please log in to continue", 401);
  }

  let decoded;

  // 2. Verify JWT
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
  } catch (error) {
    if (
      ["TokenExpiredError", "JsonWebTokenError", "NotBeforeError"].includes(
        error.name,
      )
    ) {
      throw createError(
        "Invalid or expired session. Please log in again.",
        401,
      );
    }

    throw error;
  }

  // 3. Validate decoded user ID
  if (
    !decoded ||
    typeof decoded !== "object" ||
    typeof decoded.userId !== "string" ||
    !/^[a-fA-F0-9]{24}$/.test(decoded.userId)
  ) {
    throw createError("Invalid session. Please log in again.", 401);
  }

  // 4. Fetch authenticated user
  const user = await User.findById(decoded.userId).select(
    "_id name email role createdAt",
  );

  if (!user) {
    throw createError("Account no longer exists. Please log in again.", 401);
  }

  // 5. Extract session expiration
  const expiresAt =
    typeof decoded.exp === "number" && Number.isFinite(decoded.exp * 1000)
      ? decoded.exp * 1000
      : null;

  return {
    user,
    expiresAt,
  };
};

module.exports = {
  authenticateSession,
};
