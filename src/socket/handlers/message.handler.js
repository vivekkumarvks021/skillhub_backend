const { sendMessage } = require("../../services/message.service");

const { publishMessageCreated } = require("../events/message.events");

const { validateSocketSession } = require("../utils/socketSession.utils");

const {
  registerMessageMutationHandlers,
} = require("./messageMutation.handler");

// ==================== Register Message Handlers ====================

const registerMessageHandlers = (io, socket) => {
  // Register edit and delete handlers
  registerMessageMutationHandlers(io, socket);

  // ==================== Send Message Event ====================

  socket.on("message:send", async (payload, ack) => {
    if (typeof ack !== "function") {
      return;
    }

    let result;

    try {
      // 1. Validate socket session
      validateSocketSession(socket);

      // 2. Validate message payload
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        const error = new Error("Invalid message payload");

        error.statusCode = 400;

        throw error;
      }

      // 3. Extract authenticated user
      const userId = socket.data.user._id;

      const {
        conversationId,
        clientMessageId,
        content,
        replyTo,
        attachmentIds,
      } = payload;

      // 4. Execute existing message service
      result = await sendMessage(userId, conversationId, {
        clientMessageId,
        content,
        replyTo,
        attachmentIds,
      });
    } catch (error) {
      const statusCode = error.statusCode || 500;

      return ack({
        success: false,

        statusCode,

        message: statusCode === 500 ? "Unable to send message" : error.message,
      });
    }

    // 5. Acknowledge successful message persistence
    ack({
      success: true,

      statusCode: result.created ? 201 : 200,

      message: result.created
        ? "Message sent successfully"
        : "Message already exists",

      data: result.message,
    });

    // 6. Broadcast newly created message
    await publishMessageCreated(io, result, {
      excludeSocketId: socket.id,
    });
  });
};

module.exports = {
  registerMessageHandlers,
};
