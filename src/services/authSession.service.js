const jwt = require("jsonwebtoken");

const User = require("../models/user.model");
const RevokedSession = require("../models/revokedSession.model");

// ==================== Helpers ====================

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;

  return error;
};

const isValidSessionId = (sessionId) => {
  return (
    typeof sessionId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      sessionId,
    )
  );
};

// ==================== Verify Session Token ====================

const verifySessionToken = (token) => {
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

  // 4. Validate unique session ID
  if (!isValidSessionId(decoded.jti)) {
    throw createError("Invalid session ID. Please log in again.", 401);
  }

  // 5. Validate session expiration
  if (!Number.isSafeInteger(decoded.exp)) {
    throw createError("Invalid session expiration", 401);
  }

  const expiresAt = decoded.exp * 1000;

  if (
    !Number.isFinite(new Date(expiresAt).getTime()) ||
    expiresAt <= Date.now()
  ) {
    throw createError("Session expired. Please log in again.", 401);
  }

  return {
    userId: decoded.userId,
    sessionId: decoded.jti.toLowerCase(),
    expiresAt,
  };
};

// ==================== Validate Session Revocation ====================

const assertSessionNotRevoked = async (sessionId) => {
  if (!isValidSessionId(sessionId)) {
    throw createError("Invalid session ID", 401);
  }

  const revokedSession = await RevokedSession.exists({
    sessionId: sessionId.toLowerCase(),
  });

  if (revokedSession) {
    throw createError("Session has been revoked. Please log in again.", 401);
  }
};

// ==================== Authenticate Session ====================

const authenticateSession = async (token) => {
  // 1. Verify token and extract session information
  const { userId, sessionId, expiresAt } = verifySessionToken(token);

  // 2. Fetch authenticated user
  const user = await User.findById(userId).select(
    "_id name email role createdAt",
  );

  if (!user) {
    throw createError("Account no longer exists. Please log in again.", 401);
  }

  // 3. Verify session has not been revoked
  await assertSessionNotRevoked(sessionId);

  // 4. Recheck expiration after database operations
  if (expiresAt <= Date.now()) {
    throw createError("Session expired. Please log in again.", 401);
  }

  // 5. Return authenticated session
  return {
    user,
    sessionId,
    expiresAt,
  };
};

// ==================== Revoke Session ====================

const revokeSession = async (token) => {
  let session;

  // 1. Verify token
  try {
    session = verifySessionToken(token);
  } catch (error) {
    // Missing, invalid or expired token can be
    // treated as an already logged-out session
    if (error.statusCode === 401) {
      return null;
    }

    throw error;
  }

  const { userId, sessionId, expiresAt } = session;

  // 2. Store revoked session in database
  try {
    await RevokedSession.create({
      sessionId,
      user: userId,
      revokedAt: new Date(),
      expiresAt: new Date(expiresAt),
    });
  } catch (error) {
    // Handle repeated or concurrent logout requests
    if (error.code !== 11000) {
      throw error;
    }

    const alreadyRevoked = await RevokedSession.exists({
      sessionId,
    });

    if (!alreadyRevoked) {
      throw error;
    }
  }

  // 3. Return revoked session information
  return {
    userId,
    sessionId,
    expiresAt,
  };
};

// ==================== Exports ====================

module.exports = {
  authenticateSession,
  verifySessionToken,
  assertSessionNotRevoked,
  revokeSession,
};
