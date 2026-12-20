const {
  updateMessageReceipts,
  markConversationAsRead,
} = require("../../services/messageReceipt.service");

const { publishReceiptChanges } = require("../events/receipt.events");

const { validateSocketSession } = require("../utils/socketSession.utils");

// ==================== Helpers ====================

const validatePayload = (payload) => {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    const error = new Error("Invalid receipt payload");

    error.statusCode = 400;

    throw error;
  }
};

const handleSocketError = (ack, error) => {
  const statusCode = error.statusCode || 500;

  ack({
    success: false,

    statusCode,

    message:
      statusCode === 500 ? "Unable to update message receipts" : error.message,
  });
};

// ==================== Register Receipt Handlers ====================

const registerReceiptHandlers = (io, socket) => {
  // ==================== Update Message Receipts ====================

  socket.on("receipt:update", async (payload, ack) => {
    if (typeof ack !== "function") {
      return;
    }

    let result;

    try {
      // 1. Validate session and payload
      validateSocketSession(socket);
      validatePayload(payload);

      // 2. Extract receipt information
      const userId = socket.data.user._id;

      const { conversationId, messageIds, status } = payload;

      // 3. Execute existing receipt service
      result = await updateMessageReceipts(userId, conversationId, {
        messageIds,
        status,
      });
    } catch (error) {
      return handleSocketError(ack, error);
    }

    // 4. Acknowledge successful update
    ack({
      success: true,
      statusCode: 200,
      message: "Message receipts updated successfully",
      data: result,
    });

    // 5. Publish receipt changes
    await publishReceiptChanges(io, socket.data.user._id, result, {
      excludeSocketId: socket.id,
    });
  });

  // ==================== Mark Conversation As Read ====================

  socket.on("conversation:read", async (payload, ack) => {
    if (typeof ack !== "function") {
      return;
    }

    let result;

    try {
      // 1. Validate session and payload
      validateSocketSession(socket);
      validatePayload(payload);

      // 2. Extract conversation information
      const userId = socket.data.user._id;

      const { conversationId, upToMessageId } = payload;

      // 3. Execute existing conversation read service
      result = await markConversationAsRead(
        userId,
        conversationId,
        upToMessageId,
      );
    } catch (error) {
      return handleSocketError(ack, error);
    }

    // 4. Acknowledge successful update
    ack({
      success: true,
      statusCode: 200,
      message: "Conversation read status updated successfully",
      data: result,
    });

    // 5. Publish receipt changes
    await publishReceiptChanges(io, socket.data.user._id, result, {
      excludeSocketId: socket.id,
    });
  });
};

module.exports = {
  registerReceiptHandlers,
};
