// ==================== Normalize Room ID ====================

const normalizeRoomId = (id) => {
  const normalizedId = String(id || "");

  if (!/^[a-fA-F0-9]{24}$/.test(normalizedId)) {
    const error = new Error("Invalid room ID");
    error.statusCode = 400;

    throw error;
  }

  return normalizedId.toLowerCase();
};

// ==================== Normalize Session ID ====================

const normalizeSessionId = (sessionId) => {
  if (
    typeof sessionId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      sessionId,
    )
  ) {
    const error = new Error("Invalid session ID");
    error.statusCode = 400;

    throw error;
  }

  return sessionId.toLowerCase();
};

// ==================== Personal User Room ====================

const getUserRoom = (userId) => {
  return `user:${normalizeRoomId(userId)}`;
};

// ==================== Conversation Room ====================

const getConversationRoom = (conversationId) => {
  return `conversation:${normalizeRoomId(conversationId)}`;
};

// ==================== Session Room ====================

const getSessionRoom = (sessionId) => {
  return `session:${normalizeSessionId(sessionId)}`;
};

module.exports = {
  getUserRoom,
  getConversationRoom,
  getSessionRoom,
};
