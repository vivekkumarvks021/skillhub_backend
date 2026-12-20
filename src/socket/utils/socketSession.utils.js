const {
  assertSessionNotRevoked,
} = require("../../services/authSession.service");

const MAX_TIMEOUT = 2147483647;

// ==================== Validate Socket Session ====================

const validateSocketSession = (socket) => {
  if (
    !socket.connected ||
    !socket.data.user?._id ||
    typeof socket.data.sessionId !== "string" ||
    !socket.data.sessionId ||
    socket.data.isSessionRevoked === true ||
    !Number.isFinite(socket.data.expiresAt) ||
    socket.data.expiresAt <= Date.now()
  ) {
    const error = new Error("Invalid or expired session");

    error.statusCode = 401;

    throw error;
  }
};

// ==================== Validate Persistent Session Revocation ====================

const validateSocketSessionRevocation = async (socket) => {
  // 1. Validate current socket session
  validateSocketSession(socket);

  try {
    // 2. Check whether session has been revoked in MongoDB
    await assertSessionNotRevoked(socket.data.sessionId);
  } catch (error) {
    if (error.statusCode === 401) {
      // Mark current socket session as revoked
      socket.data.isSessionRevoked = true;

      if (socket.connected) {
        // Notify client
        socket.emit("session:revoked");

        // Disconnect revoked socket
        socket.disconnect(true);
      }
    }

    throw error;
  }

  // 3. Recheck session after async database operation
  validateSocketSession(socket);
};

// ==================== Register Session Expiry ====================

const registerSocketSessionExpiry = (socket) => {
  let expiryTimer = null;

  const scheduleExpiry = () => {
    if (!socket.connected) {
      return;
    }

    const remainingTime = socket.data.expiresAt - Date.now();

    // Disconnect expired session
    if (!Number.isFinite(remainingTime) || remainingTime <= 0) {
      socket.emit("session:expired");

      socket.disconnect(true);

      return;
    }

    // Schedule session expiration
    expiryTimer = setTimeout(
      scheduleExpiry,
      Math.min(remainingTime, MAX_TIMEOUT),
    );

    expiryTimer.unref();
  };

  // Clear timer when socket disconnects
  socket.once("disconnect", () => {
    if (expiryTimer) {
      clearTimeout(expiryTimer);
      expiryTimer = null;
    }
  });

  scheduleExpiry();
};

// ==================== Exports ====================

module.exports = {
  validateSocketSession,
  validateSocketSessionRevocation,
  registerSocketSessionExpiry,
};
