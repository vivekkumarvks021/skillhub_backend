const {
  updateMessageReceipts,
  markConversationAsRead,
  getMessageInfo,
  getPendingMessageDeliveries,
} = require("../services/messageReceipt.service");

const { getIO } = require("../socket/socket.server");

const { publishReceiptChanges } = require("../socket/events/receipt.events");

// ==================== Event Publishing Helper ====================

const publishRestReceiptChanges = async (userId, result) => {
  try {
    await publishReceiptChanges(getIO(), userId, result);
  } catch (error) {
    console.error("Receipt event publishing failed:", error.message);
  }
};

// ==================== Update Message Receipts Controller ====================

const updateMessageReceiptsController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    const { messageIds, status } = req.body || {};

    // Update receipts in database
    const result = await updateMessageReceipts(userId, id, {
      messageIds,
      status,
    });

    // Publish receipt changes
    await publishRestReceiptChanges(userId, result);

    return res.status(200).json({
      success: true,

      message: "Message receipts updated successfully",

      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Mark Conversation As Read Controller ====================

const markConversationAsReadController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    const { upToMessageId } = req.body || {};

    // Mark conversation as read
    const result = await markConversationAsRead(userId, id, upToMessageId);

    // Publish read receipt changes
    await publishRestReceiptChanges(userId, result);

    return res.status(200).json({
      success: true,

      message: "Conversation read status updated successfully",

      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Get Message Info Controller ====================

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

// ==================== Get Pending Message Deliveries ====================

const getPendingMessageDeliveriesController = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const { limit, cursor } = req.query;

    const result = await getPendingMessageDeliveries(userId, {
      limit,
      cursor,
    });

    return res.status(200).json({
      success: true,

      message: "Pending message deliveries fetched successfully",

      data: result.deliveries,

      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  updateMessageReceiptsController,
  markConversationAsReadController,
  getMessageInfoController,
  getPendingMessageDeliveriesController,
};
