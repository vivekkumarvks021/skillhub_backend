const { authenticateSession } = require("../../services/authSession.service");

const socketAuthMiddleware = async (socket, next) => {
  try {
    // 1. Extract JWT from cookie
    const token = socket.request.cookies?.token;

    // 2. Authenticate session
    const { user, sessionId, expiresAt } = await authenticateSession(token);

    // 3. Validate allowed roles
    const allowedRoles = ["developer", "employer"];

    if (!allowedRoles.includes(user.role)) {
      const error = new Error("You are not authorized to use messaging");

      error.statusCode = 403;

      throw error;
    }

    // 4. Validate session expiry
    if (!expiresAt || expiresAt <= Date.now()) {
      const error = new Error(
        "Invalid or expired session. Please log in again.",
      );

      error.statusCode = 401;

      throw error;
    }

    // 5. Store authenticated user
    socket.data.user = {
      _id: String(user._id),
      name: user.name,
      role: user.role,
    };

    // 6. Store session information
    socket.data.sessionId = sessionId;
    socket.data.expiresAt = expiresAt;

    // 7. Allow socket connection
    next();
  } catch (error) {
    const statusCode = [401, 403].includes(error.statusCode)
      ? error.statusCode
      : 500;

    const socketError = new Error(
      statusCode === 500 ? "Socket authentication failed" : error.message,
    );

    socketError.data = {
      statusCode,
    };

    if (statusCode === 500) {
      console.error("Socket authentication error:", error.message);
    }

    next(socketError);
  }
};

module.exports = socketAuthMiddleware;
