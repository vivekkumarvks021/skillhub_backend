// userId -> Set of socket IDs
const onlineUsers = new Map();

// socketId -> userId
const socketUsers = new Map();

// ==================== Mark User Online ====================

const markUserOnline = (userId, socketId) => {
  const normalizedUserId = String(userId);

  const existingUserId = socketUsers.get(socketId);

  if (existingUserId && existingUserId !== normalizedUserId) {
    throw new Error("Socket already belongs to another user");
  }

  if (!onlineUsers.has(normalizedUserId)) {
    onlineUsers.set(normalizedUserId, new Set());
  }

  const userSockets = onlineUsers.get(normalizedUserId);

  // Check whether this is the first connection
  const wasOnline = userSockets.size > 0;

  // Register socket connection
  userSockets.add(socketId);

  socketUsers.set(socketId, normalizedUserId);

  return {
    userId: normalizedUserId,

    isOnline: true,

    changed: !wasOnline,

    activeConnections: userSockets.size,
  };
};

// ==================== Mark User Offline ====================

const markUserOffline = (socketId) => {
  // Find authenticated user for this socket
  const userId = socketUsers.get(socketId);

  if (!userId) {
    return null;
  }

  // Remove socket reference
  socketUsers.delete(socketId);

  const userSockets = onlineUsers.get(userId);

  if (!userSockets) {
    return null;
  }

  userSockets.delete(socketId);

  // Other devices are still connected
  if (userSockets.size > 0) {
    return {
      userId,

      isOnline: true,

      changed: false,

      activeConnections: userSockets.size,
    };
  }

  // Last socket disconnected
  onlineUsers.delete(userId);

  return {
    userId,

    isOnline: false,

    changed: true,

    activeConnections: 0,
  };
};

// ==================== Check User Presence ====================

const isUserOnline = (userId) => {
  const userSockets = onlineUsers.get(String(userId));

  return Boolean(userSockets?.size);
};

// ==================== Get User Presence ====================

const getUserPresence = (userId) => {
  return {
    userId: String(userId),

    isOnline: isUserOnline(userId),
  };
};

module.exports = {
  markUserOnline,
  markUserOffline,
  isUserOnline,
  getUserPresence,
};
