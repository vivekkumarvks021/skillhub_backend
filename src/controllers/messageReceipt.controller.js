const {
  updateMessageReceipts,
  markConversationAsRead,
  getMessageInfo,
} = require("../services/messageReceipt.service");

// ==================== Update Message Receipts ====================

const updateMessageReceiptsController = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const { id } = req.params;

    const { messageIds, status } = req.body || {};

    const result = await updateMessageReceipts(userId, id, {
      messageIds,
      status,
    });

    return res.status(200).json({
      success: true,
      message: "Message receipts updated successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const markConversationAsReadController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;
    const { upToMessageId } = req.body || {};

    const result = await markConversationAsRead(userId, id, upToMessageId);

    return res.status(200).json({
      success: true,
      message: "Conversation read status updated successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getMessageInfoController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id, messageId } = req.params;

    const result = await getMessageInfo(userId, id, messageId);

    return res.status(200).json({
      success: true,
      message: "Message info fetched successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  updateMessageReceiptsController,
  markConversationAsReadController,
  getMessageInfoController,
};
