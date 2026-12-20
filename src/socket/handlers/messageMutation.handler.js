const {
  editMessage,
  deleteMessage,
} = require("../../services/message.service");

const { publishMessageMutation } = require("../events/message.events");

const { validateSocketSession } = require("../utils/socketSession.utils");

// ==================== Helper ====================

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;

  return error;
};

// ==================== Register Mutation Handlers ====================

const registerMessageMutationHandlers = (io, socket) => {
  const handleMutation = (action) => {
    return async (payload, ack) => {
      // Acknowledgement callback is required
      if (typeof ack !== "function") {
        return;
      }

      let message;

      try {
        // 1. Validate socket session
        validateSocketSession(socket);

        // 2. Validate payload
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
          throw createError("Invalid message payload", 400);
        }

        // 3. Extract authenticated user
        const userId = socket.data.user._id;

        const { conversationId, messageId, content, expectedUpdatedAt } =
          payload;

        // 4. Perform message mutation
        if (action === "edit") {
          message = await editMessage(userId, conversationId, messageId, {
            content,
            expectedUpdatedAt,
          });
        } else {
          message = await deleteMessage(
            userId,
            conversationId,
            messageId,
            expectedUpdatedAt,
          );
        }
      } catch (error) {
        const statusCode = error.statusCode || 500;

        return ack({
          success: false,

          statusCode,

          message:
            statusCode === 500 ? "Unable to update message" : error.message,
        });
      }

      // 5. Send acknowledgement to requesting socket
      ack({
        success: true,

        statusCode: 200,

        message:
          action === "edit"
            ? "Message updated successfully"
            : "Message deleted successfully",

        data: message,
      });

      // 6. Determine event type
      const eventName =
        action === "edit" ? "message:updated" : "message:deleted";

      // 7. Publish real-time event
      await publishMessageMutation(io, message, eventName, {
        excludeSocketId: socket.id,
      });
    };
  };

  // ==================== Edit Message Event ====================

  socket.on("message:edit", handleMutation("edit"));

  // ==================== Delete Message Event ====================

  socket.on("message:delete", handleMutation("delete"));
};

module.exports = {
  registerMessageMutationHandlers,
};
