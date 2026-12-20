const { validateMessageSendAccess } = require("../../services/message.service");

const { validateSocketSession } = require("../utils/socketSession.utils");

const { getConversationRoom } = require("../utils/socketRooms.utils");

const { startTyping, stopTyping } = require("../utils/typingState.utils");

const { publishTypingUpdate } = require("../events/typing.events");

const TYPING_THROTTLE_MS = 1500;

// ==================== Helpers ====================

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;

  return error;
};

const validateConversationId = (conversationId) => {
  if (
    typeof conversationId !== "string" ||
    !/^[a-fA-F0-9]{24}$/.test(conversationId)
  ) {
    throw createError("Invalid conversation ID", 400);
  }

  return conversationId.toLowerCase();
};

const respond = (ack, response) => {
  if (typeof ack === "function") {
    ack(response);
  }
};

const handleSocketError = (ack, error) => {
  const statusCode = error.statusCode || 500;

  respond(ack, {
    success: false,

    statusCode,

    message:
      statusCode === 500 ? "Unable to update typing status" : error.message,
  });
};

// ==================== Register Typing Handlers ====================

const registerTypingHandlers = (io, socket) => {
  let lastTypingStartedAt = 0;
  let lastConversationId = null;
  let actionVersion = 0;

  // ==================== Start Typing ====================

  socket.on("typing:start", async (payload, ack) => {
    try {
      // 1. Validate socket session
      validateSocketSession(socket);

      const userId = socket.data.user._id;

      // 2. Validate conversation ID
      const conversationId = validateConversationId(payload?.conversationId);

      // 3. Verify socket has opened this conversation
      const room = getConversationRoom(conversationId);

      if (!socket.rooms.has(room)) {
        throw createError(
          "Join conversation before sending typing events",
          403,
        );
      }

      // 4. Throttle frequent typing events
      const now = Date.now();

      if (
        lastConversationId === conversationId &&
        now - lastTypingStartedAt < TYPING_THROTTLE_MS
      ) {
        return respond(ack, {
          success: true,
          throttled: true,
        });
      }

      lastTypingStartedAt = now;
      lastConversationId = conversationId;

      const currentVersion = ++actionVersion;

      // 5. Verify messaging permissions
      await validateMessageSendAccess(userId, conversationId);

      // 6. Handle newer stop/start requests
      if (currentVersion !== actionVersion) {
        return respond(ack, {
          success: true,
          ignored: true,
        });
      }

      // 7. Recheck session and room access
      validateSocketSession(socket);

      if (!socket.rooms.has(room)) {
        throw createError("Conversation is no longer open", 403);
      }

      // 8. Update typing state
      const { previousStopped, current } = startTyping({
        socketId: socket.id,

        userId,

        conversationId,

        onTimeout: (typingState) => publishTypingUpdate(io, typingState),
      });

      // 9. Notify previous conversation if needed
      if (previousStopped) {
        void publishTypingUpdate(io, previousStopped);
      }

      // 10. Notify current conversation
      void publishTypingUpdate(io, current);

      respond(ack, {
        success: true,
        message: "Typing status updated",
      });
    } catch (error) {
      handleSocketError(ack, error);
    }
  });

  // ==================== Stop Typing Helper ====================

  const stopSocketTyping = (conversationId = null) => {
    // Cancel pending typing start operations
    actionVersion++;

    lastTypingStartedAt = 0;
    lastConversationId = null;

    // Remove socket typing state
    const stopped = stopTyping(socket.id, conversationId);

    if (stopped) {
      void publishTypingUpdate(io, stopped);
    }
  };

  // ==================== Stop Typing Event ====================

  socket.on("typing:stop", (payload, ack) => {
    try {
      validateSocketSession(socket);

      const conversationId = validateConversationId(payload?.conversationId);

      stopSocketTyping(conversationId);

      respond(ack, {
        success: true,
        message: "Typing stopped",
      });
    } catch (error) {
      handleSocketError(ack, error);
    }
  });

  // ==================== Conversation Leave Cleanup ====================

  socket.on("conversation:leave", (payload) => {
    try {
      const conversationId = validateConversationId(payload?.conversationId);

      stopSocketTyping(conversationId);
    } catch {
      // Invalid leave requests are handled
      // by conversation.handler.js
    }
  });

  // ==================== Disconnect Cleanup ====================

  socket.once("disconnect", () => {
    stopSocketTyping();
  });
};

module.exports = {
  registerTypingHandlers,
};
