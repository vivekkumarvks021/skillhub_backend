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

// ==================== Personal User Room ====================

const getUserRoom = (userId) => {
  return `user:${normalizeRoomId(userId)}`;
};

// ==================== Conversation Room ====================

const getConversationRoom = (conversationId) => {
  return `conversation:${normalizeRoomId(conversationId)}`;
};

module.exports = {
  getUserRoom,
  getConversationRoom,
};
