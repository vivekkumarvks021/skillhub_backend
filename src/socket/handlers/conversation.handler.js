const mongoose = require("mongoose");

const { validateMessageSendAccess } = require("../../services/message.service");

const { getConversationRoom } = require("../utils/socketRooms.utils");

const { validateSocketSession } = require("../utils/socketSession.utils");

// ==================== Helpers ====================

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;

  return error;
};

// ==================== Validate Conversation ID ====================

const validateConversationId = (conversationId) => {
  if (
    typeof conversationId !== "string" ||
    !mongoose.isObjectIdOrHexString(conversationId)
  ) {
    throw createError("Invalid conversation ID", 400);
  }

  return conversationId.toLowerCase();
};

// ==================== Handle Socket Error ====================

const handleSocketError = (error, acknowledge) => {
  const statusCode = error.statusCode || 500;

  if (statusCode >= 500) {
    console.error("Conversation socket error:", error.message);
  }

  acknowledge({
    success: false,
    statusCode,
    message: statusCode < 500 ? error.message : "Something went wrong",
  });
};

// ==================== Register Conversation Handlers ====================

const registerConversationHandlers = (socket) => {
  // ==================== Join Conversation ====================

  socket.on("conversation:join", async (payload, acknowledge) => {
    if (typeof acknowledge !== "function") {
      return;
    }

    let room = null;

    try {
      // 1. Validate socket session
      validateSocketSession(socket);

      const userId = socket.data.user._id;

      // 2. Validate conversation ID
      const conversationId = validateConversationId(payload?.conversationId);

      room = getConversationRoom(conversationId);

      // 3. Validate membership and messaging permission
      await validateMessageSendAccess(userId, conversationId);

      // 4. Revalidate socket session
      validateSocketSession(socket);

      // 5. Join conversation room
      await socket.join(room);

      // 6. Recheck access after joining
      await validateMessageSendAccess(userId, conversationId);

      // 7. Verify socket session again
      validateSocketSession(socket);

      // 8. Return acknowledgement
      acknowledge({
        success: true,
        statusCode: 200,
        message: "Conversation joined successfully",
        data: {
          conversationId,
        },
      });
    } catch (error) {
      // Remove socket from room if authorization fails
      if (room && socket.rooms.has(room)) {
        try {
          await socket.leave(room);
        } catch (leaveError) {
          console.error(
            "Failed to leave conversation room:",
            leaveError.message,
          );
        }
      }

      handleSocketError(error, acknowledge);
    }
  });

  // ==================== Leave Conversation ====================

  socket.on("conversation:leave", async (payload, acknowledge) => {
    if (typeof acknowledge !== "function") {
      return;
    }

    try {
      // 1. Validate socket session
      validateSocketSession(socket);

      // 2. Validate conversation ID
      const conversationId = validateConversationId(payload?.conversationId);

      // 3. Generate conversation room
      const room = getConversationRoom(conversationId);

      // 4. Leave conversation room
      await socket.leave(room);

      // 5. Return acknowledgement
      acknowledge({
        success: true,
        statusCode: 200,
        message: "Conversation left successfully",
        data: {
          conversationId,
        },
      });
    } catch (error) {
      handleSocketError(error, acknowledge);
    }
  });
};

// ==================== Exports ====================

module.exports = {
  registerConversationHandlers,
};
