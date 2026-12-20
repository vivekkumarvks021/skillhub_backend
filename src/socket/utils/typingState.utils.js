const TYPING_TIMEOUT_MS = 6000;

// One active typing session per socket
const typingSessions = new Map();

// Track multiple sockets for the same user
const typingGroups = new Map();

// ==================== Generate Typing Key ====================

const getTypingKey = (conversationId, userId) => {
  return `${conversationId}:${userId}`;
};

// ==================== Stop Typing ====================

const stopTyping = (socketId, conversationId = null) => {
  const currentSession = typingSessions.get(socketId);

  if (!currentSession) {
    return null;
  }

  // Ignore stop event for unrelated conversation
  if (conversationId && currentSession.conversationId !== conversationId) {
    return null;
  }

  // Clear socket typing timer
  clearTimeout(currentSession.timer);

  typingSessions.delete(socketId);

  const typingKey = getTypingKey(
    currentSession.conversationId,
    currentSession.userId,
  );

  const sockets = typingGroups.get(typingKey);

  if (sockets) {
    sockets.delete(socketId);

    // User is still typing from another tab/device
    if (sockets.size > 0) {
      return null;
    }

    typingGroups.delete(typingKey);
  }

  return {
    conversationId: currentSession.conversationId,

    userId: currentSession.userId,

    isTyping: false,
  };
};

// ==================== Start Typing ====================

const startTyping = ({ socketId, userId, conversationId, onTimeout }) => {
  const currentSession = typingSessions.get(socketId);

  let previousStopped = null;

  // Stop typing in previous conversation
  if (currentSession && currentSession.conversationId !== conversationId) {
    previousStopped = stopTyping(socketId);
  } else if (currentSession) {
    // Refresh existing typing timer
    clearTimeout(currentSession.timer);
  }

  const typingKey = getTypingKey(conversationId, userId);

  if (!typingGroups.has(typingKey)) {
    typingGroups.set(typingKey, new Set());
  }

  typingGroups.get(typingKey).add(socketId);

  const expiresAt = Date.now() + TYPING_TIMEOUT_MS;

  const session = {
    conversationId,

    userId,

    expiresAt,

    timer: null,
  };

  // Automatically stop typing after timeout
  session.timer = setTimeout(() => {
    if (typingSessions.get(socketId) !== session) {
      return;
    }

    const stopped = stopTyping(socketId, conversationId);

    if (stopped && typeof onTimeout === "function") {
      Promise.resolve()
        .then(() => onTimeout(stopped))
        .catch((error) => {
          console.error("Typing timeout error:", error.message);
        });
    }
  }, TYPING_TIMEOUT_MS);

  session.timer.unref();

  typingSessions.set(socketId, session);

  return {
    previousStopped,

    current: {
      conversationId,

      userId,

      isTyping: true,

      expiresAt,
    },
  };
};

module.exports = {
  startTyping,
  stopTyping,
};
