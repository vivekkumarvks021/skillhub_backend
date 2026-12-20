const MAX_TIMEOUT = 2147483647;

// ==================== Validate Socket Session ====================

const validateSocketSession = (socket) => {
  if (
    !socket.connected ||
    !socket.data.user?._id ||
    !Number.isFinite(socket.data.expiresAt) ||
    socket.data.expiresAt <= Date.now()
  ) {
    const error = new Error("Invalid or expired session");

    error.statusCode = 401;

    throw error;
  }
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
    }
  });

  scheduleExpiry();
};

module.exports = {
  validateSocketSession,
  registerSocketSessionExpiry,
};
