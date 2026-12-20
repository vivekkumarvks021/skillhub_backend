const {
  sendMessage,
  getMessages,
  editMessage,
  deleteMessage,
  searchMessages,
} = require("../services/message.service");

const { getIO } = require("../socket/socket.server");

const {
  publishMessageCreated,
  publishMessageMutation,
} = require("../socket/events/message.events");

// ==================== Event Publishing Helper ====================

const publishRestMessageMutation = async (message, eventName) => {
  try {
    await publishMessageMutation(getIO(), message, eventName);
  } catch (error) {
    console.error("Message event publishing failed:", error.message);
  }
};

// ==================== Send Message Controller ====================

const sendMessageController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    // Execute message service
    const result = await sendMessage(userId, id, req.body);

    // Publish new message event
    if (result.created) {
      try {
        await publishMessageCreated(getIO(), result);
      } catch (error) {
        console.error("Message event publishing failed:", error.message);
      }
    }

    return res.status(result.created ? 201 : 200).json({
      success: true,

      message: result.created
        ? "Message sent successfully"
        : "Message already exists",

      data: result.message,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Get Messages Controller ====================

const getMessagesController = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const { id } = req.params;

    const { limit, cursor } = req.query;

    const result = await getMessages(userId, id, {
      limit,
      cursor,
    });

    return res.status(200).json({
      success: true,
      message: "Messages fetched successfully",
      data: result.messages,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Edit Message Controller ====================

const editMessageController = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const { id, messageId } = req.params;

    const { content, expectedUpdatedAt } = req.body || {};

    // Execute message edit service
    const message = await editMessage(userId, id, messageId, {
      content,
      expectedUpdatedAt,
    });

    // Publish updated message
    await publishRestMessageMutation(message, "message:updated");

    return res.status(200).json({
      success: true,
      message: "Message updated successfully",
      data: message,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Delete Message Controller ====================

const deleteMessageController = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const { id, messageId } = req.params;

    const { expectedUpdatedAt } = req.body || {};

    // Execute message delete service
    const message = await deleteMessage(
      userId,
      id,
      messageId,
      expectedUpdatedAt,
    );

    // Publish deleted message
    await publishRestMessageMutation(message, "message:deleted");

    return res.status(200).json({
      success: true,
      message: "Message deleted successfully",
      data: message,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Search Messages Controller ====================

const searchMessagesController = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const { id } = req.params;

    const { search, cursor, limit } = req.query;

    const result = await searchMessages(userId, id, {
      search,
      cursor,
      limit,
    });

    return res.status(200).json({
      success: true,
      message: "Messages searched successfully",
      data: result.messages,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  sendMessageController,
  getMessagesController,
  editMessageController,
  deleteMessageController,
  searchMessagesController,
};
