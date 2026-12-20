const { validateMessageSendAccess } = require("../../services/message.service");

const { getConversationRoom } = require("../utils/socketRooms.utils");

let lastEventVersion = 0;

// ==================== Generate Event Version ====================

const getNextEventVersion = () => {
  lastEventVersion = Math.max(Date.now(), lastEventVersion + 1);

  return lastEventVersion;
};

// ==================== Publish Typing Update ====================

const publishTypingUpdate = async (io, typingState) => {
  // Generate version before asynchronous operations
  const version = getNextEventVersion();

  try {
    const { userId, conversationId, isTyping, expiresAt = null } = typingState;

    // 1. Ignore expired typing events
    if (isTyping && (!Number.isFinite(expiresAt) || expiresAt <= Date.now())) {
      return;
    }

    // 2. Validate conversation permissions
    const { conversation, recipientIds } = await validateMessageSendAccess(
      userId,
      conversationId,
    );

    if (!recipientIds.length) {
      return;
    }

    // 3. Prepare eligible recipients
    const eligibleRecipients = new Set(recipientIds.map(String));

    // 4. Generate conversation room
    const room = getConversationRoom(conversation._id);

    // 5. Fetch sockets currently in conversation
    const sockets = await io.in(room).fetchSockets();

    // 6. Filter authorized recipient sockets
    const targetSocketIds = sockets
      .filter((targetSocket) => {
        const targetUserId = targetSocket.data.user?._id;

        return (
          targetUserId &&
          String(targetUserId) !== String(userId) &&
          eligibleRecipients.has(String(targetUserId)) &&
          targetSocket.data.expiresAt > Date.now()
        );
      })
      .map((targetSocket) => targetSocket.id);

    if (!targetSocketIds.length) {
      return;
    }

    // 7. Recheck typing expiration after async operations
    if (isTyping && expiresAt <= Date.now()) {
      return;
    }

    // 8. Broadcast typing state
    io.to(targetSocketIds).emit("typing:updated", {
      conversationId: String(conversation._id),

      userId: String(userId),

      isTyping,

      expiresAt: isTyping ? expiresAt : null,

      version,
    });
  } catch (error) {
    // Suppress typing events when access is revoked
    if ([403, 404].includes(error.statusCode)) {
      return;
    }

    console.error("Typing event publishing failed:", error.message);
  }
};

module.exports = {
  publishTypingUpdate,
};
