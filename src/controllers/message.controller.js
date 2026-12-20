const {
  sendMessage,
  getMessages,
  editMessage,
  deleteMessage,
  searchMessages,
} = require("../services/message.service");

// ==================== Send Message Controller ====================

const sendMessageController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    const result = await sendMessage(userId, id, req.body);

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

    const message = await editMessage(userId, id, messageId, {
      content,
      expectedUpdatedAt,
    });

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

    const message = await deleteMessage(
      userId,
      id,
      messageId,
      expectedUpdatedAt,
    );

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
