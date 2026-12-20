const mongoose = require("mongoose");

const Conversation = require("../models/conversation.model");
const Message = require("../models/message.model");
const MessageReceipt = require("../models/messageReceipt.model");
const User = require("../models/user.model");
const {
  CONVERSATION_TYPE,
  MESSAGE_RECEIPT_STATUS,
} = require("../constants/chat.constants");

const { validateConversationAccess } = require("./conversation.service");

// ==================== Helpers ====================

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;

  return error;
};

// ==================== Get Receipt Status ====================

const getReceiptStatus = (receipt) => {
  if (receipt.readAt) {
    return MESSAGE_RECEIPT_STATUS.READ;
  }

  if (receipt.deliveredAt) {
    return MESSAGE_RECEIPT_STATUS.DELIVERED;
  }

  return MESSAGE_RECEIPT_STATUS.SENT;
};

const formatReceiptSummary = (summary = {}) => {
  const { totalRecipients = 0, deliveredCount = 0, readCount = 0 } = summary;

  let status = MESSAGE_RECEIPT_STATUS.SENT;

  if (totalRecipients > 0) {
    if (readCount === totalRecipients) {
      status = MESSAGE_RECEIPT_STATUS.READ;
    } else if (deliveredCount === totalRecipients) {
      status = MESSAGE_RECEIPT_STATUS.DELIVERED;
    }
  }

  return {
    status,
    totalRecipients,
    deliveredCount,
    readCount,
    unreadCount: totalRecipients - readCount,
  };
};

// ==================== Update Message Receipts ====================

const updateMessageReceipts = async (
  userId,
  conversationId,
  { messageIds, status } = {},
) => {
  // 1. Validate IDs
  if (
    !mongoose.isObjectIdOrHexString(userId) ||
    !mongoose.isObjectIdOrHexString(conversationId)
  ) {
    throw createError("Invalid user or conversation ID", 400);
  }

  userId = new mongoose.Types.ObjectId(userId);
  conversationId = new mongoose.Types.ObjectId(conversationId);

  // 2. Validate status
  const allowedStatuses = [
    MESSAGE_RECEIPT_STATUS.DELIVERED,
    MESSAGE_RECEIPT_STATUS.READ,
  ];

  if (!allowedStatuses.includes(status)) {
    throw createError("Invalid receipt status", 400);
  }

  // 3. Validate message IDs
  if (
    !Array.isArray(messageIds) ||
    !messageIds.length ||
    messageIds.length > 50
  ) {
    throw createError("Invalid message IDs", 400);
  }

  if (
    messageIds.some((messageId) => !mongoose.isObjectIdOrHexString(messageId))
  ) {
    throw createError("Invalid message ID", 400);
  }

  // 4. Normalize and remove duplicate IDs
  messageIds = [
    ...new Set(
      messageIds.map((messageId) =>
        String(new mongoose.Types.ObjectId(messageId)),
      ),
    ),
  ].map((messageId) => new mongoose.Types.ObjectId(messageId));

  // 5. Start transaction
  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(async () => {
      // 6. Validate conversation access
      const { conversation, membership } = await validateConversationAccess(
        userId,
        conversationId,
        { session },
      );

      // 7. Serialize with group membership changes
      if (conversation.type === CONVERSATION_TYPE.GROUP) {
        const result = await Conversation.updateOne(
          {
            _id: conversationId,
            deletedAt: null,
          },
          {
            $inc: {
              membershipVersion: 1,
            },
          },
          { session },
        );

        if (result.matchedCount !== 1) {
          throw createError("Conversation not found", 404);
        }
      }

      // 8. Fetch eligible messages
      const messages = await Message.find({
        _id: {
          $in: messageIds,
        },

        conversation: conversationId,

        sender: {
          $ne: userId,
        },

        deletedAt: null,

        createdAt: {
          $gte: membership.joinedAt,
        },
      })
        .select("_id sender")
        .session(session)
        .lean();

      const validMessageIds = messages.map((message) => message._id);

      const senderMap = new Map(
        messages.map((message) => [String(message._id), message.sender]),
      );

      const now = new Date();

      // 9. Prepare receipt filter
      const receiptFilter = {
        conversation: conversationId,

        user: userId,

        message: {
          $in: validMessageIds,
        },
      };

      // 10. Mark messages as delivered
      const deliveredResult = await MessageReceipt.updateMany(
        {
          ...receiptFilter,
          deliveredAt: null,
        },
        {
          $set: {
            deliveredAt: now,
          },
        },
        {
          session,
          runValidators: true,
        },
      );

      let newlyReadCount = 0;

      // 11. Mark messages as read
      if (status === MESSAGE_RECEIPT_STATUS.READ) {
        const readResult = await MessageReceipt.updateMany(
          {
            ...receiptFilter,
            readAt: null,
          },
          {
            $set: {
              readAt: now,
            },
          },
          {
            session,
            runValidators: true,
          },
        );

        newlyReadCount = readResult.modifiedCount;
      }

      // 12. Fetch updated receipts
      const receipts = await MessageReceipt.find(receiptFilter)
        .select("message user deliveredAt readAt")
        .session(session)
        .lean();

      // 13. Format response
      return {
        conversationId,

        newlyDeliveredCount: deliveredResult.modifiedCount,

        newlyReadCount,

        ignoredCount: messageIds.length - receipts.length,

        receipts: receipts.map((receipt) => ({
          messageId: receipt.message,

          senderId: senderMap.get(String(receipt.message)) || null,

          userId: receipt.user,

          status: getReceiptStatus(receipt),

          deliveredAt: receipt.deliveredAt,

          readAt: receipt.readAt,
        })),
      };
    });
  } finally {
    await session.endSession();
  }
};

const markConversationAsRead = async (
  userId,
  conversationId,
  upToMessageId,
) => {
  // 1. Validate IDs
  if (
    !mongoose.isObjectIdOrHexString(userId) ||
    !mongoose.isObjectIdOrHexString(conversationId) ||
    !mongoose.isObjectIdOrHexString(upToMessageId)
  ) {
    throw createError("Invalid ID", 400);
  }

  userId = new mongoose.Types.ObjectId(userId);
  conversationId = new mongoose.Types.ObjectId(conversationId);
  upToMessageId = new mongoose.Types.ObjectId(upToMessageId);

  const session = await mongoose.startSession();

  let result;

  try {
    await session.withTransaction(async () => {
      // 2. Validate conversation membership
      const { conversation, membership } = await validateConversationAccess(
        userId,
        conversationId,
        { session },
      );

      // 3. Protect against concurrent group membership changes
      if (conversation.type === CONVERSATION_TYPE.GROUP) {
        const lockResult = await Conversation.updateOne(
          {
            _id: conversationId,
            deletedAt: null,
          },
          {
            $inc: {
              membershipVersion: 1,
            },
          },
          { session },
        );

        if (!lockResult.matchedCount) {
          throw createError("Conversation not found", 404);
        }
      }

      // 4. Find reference message
      const anchorMessage = await Message.findOne({
        _id: upToMessageId,
        conversation: conversationId,
        createdAt: {
          $gte: membership.joinedAt,
        },
      })
        .select("_id createdAt")
        .session(session)
        .lean();

      if (!anchorMessage) {
        throw createError("Reference message not found", 404);
      }

      // 5. Find eligible unread receipts
      const batchSize = 500;

      const unreadReceipts = await MessageReceipt.aggregate([
        {
          $match: {
            conversation: conversationId,
            user: userId,
            readAt: null,
          },
        },
        {
          $lookup: {
            from: Message.collection.name,
            localField: "message",
            foreignField: "_id",
            as: "message",
          },
        },
        {
          $unwind: "$message",
        },
        {
          $match: {
            "message.conversation": conversationId,
            "message.sender": { $ne: userId },
            "message.deletedAt": null,
            "message.createdAt": {
              $gte: membership.joinedAt,
            },
            $or: [
              {
                "message.createdAt": {
                  $lt: anchorMessage.createdAt,
                },
              },
              {
                "message.createdAt": anchorMessage.createdAt,
                "message._id": {
                  $lte: anchorMessage._id,
                },
              },
            ],
          },
        },
        {
          $limit: batchSize + 1,
        },
        {
          $project: {
            _id: 1,
            messageId: "$message._id",
          },
        },
      ]).session(session);

      // 6. Check whether more unread messages exist
      const hasMore = unreadReceipts.length > batchSize;
      const receipts = unreadReceipts.slice(0, batchSize);

      const receiptIds = receipts.map((receipt) => receipt._id);

      // 7. Prepare receipt filter
      const receiptFilter = {
        _id: { $in: receiptIds },
        conversation: conversationId,
        user: userId,
        readAt: null,
      };

      const now = new Date();

      // 8. Mark undelivered messages as delivered
      const deliveryResult = await MessageReceipt.updateMany(
        {
          ...receiptFilter,
          deliveredAt: null,
        },
        {
          $set: {
            deliveredAt: now,
          },
        },
        {
          session,
          runValidators: true,
        },
      );

      // 9. Mark messages as read
      const readResult = await MessageReceipt.updateMany(
        receiptFilter,
        {
          $set: {
            readAt: now,
          },
        },
        {
          session,
          runValidators: true,
        },
      );

      // 10. Prepare response
      result = {
        conversationId,
        upToMessageId,
        newlyDeliveredCount: deliveryResult.modifiedCount,
        newlyReadCount: readResult.modifiedCount,
        hasMore,
        readAt: readResult.modifiedCount > 0 ? now : null,
        updatedMessageIds: receipts.map((receipt) => receipt.messageId),
      };
    });

    return result;
  } finally {
    await session.endSession();
  }
};

const getMessageInfo = async (userId, conversationId, messageId) => {
  // 1. Validate IDs
  if (
    !mongoose.isObjectIdOrHexString(userId) ||
    !mongoose.isObjectIdOrHexString(conversationId) ||
    !mongoose.isObjectIdOrHexString(messageId)
  ) {
    throw createError("Invalid ID", 400);
  }

  userId = new mongoose.Types.ObjectId(userId);
  conversationId = new mongoose.Types.ObjectId(conversationId);
  messageId = new mongoose.Types.ObjectId(messageId);

  // 2. Validate conversation access
  const { membership } = await validateConversationAccess(
    userId,
    conversationId,
  );

  // 3. Find visible message
  const message = await Message.findOne({
    _id: messageId,
    conversation: conversationId,
    deletedAt: null,
    createdAt: {
      $gte: membership.joinedAt,
    },
  })
    .select("_id sender createdAt")
    .lean();

  if (!message) {
    throw createError("Message not found", 404);
  }

  // 4. Only sender can view message receipts
  if (String(message.sender) !== String(userId)) {
    throw createError("You can only view receipts for your own messages", 403);
  }

  // 5. Fetch message receipts
  const receipts = await MessageReceipt.find({
    conversation: conversationId,
    message: messageId,
  })
    .select("user deliveredAt readAt")
    .lean();

  // 6. Fetch recipient details
  const recipientIds = receipts.map((receipt) => receipt.user);

  const users = recipientIds.length
    ? await User.find({
        _id: { $in: recipientIds },
        role: {
          $in: ["developer", "employer"],
        },
      })
        .select("_id name role")
        .lean()
    : [];

  const userMap = new Map(users.map((user) => [String(user._id), user]));

  // 7. Prepare receipt categories
  const readBy = [];
  const deliveredTo = [];
  const pendingDelivery = [];

  for (const receipt of receipts) {
    const status = getReceiptStatus(receipt);

    const recipient = {
      userId: receipt.user,

      user: userMap.get(String(receipt.user)) || null,

      status,

      deliveredAt: receipt.deliveredAt || null,

      readAt: receipt.readAt || null,
    };

    if (status === MESSAGE_RECEIPT_STATUS.READ) {
      readBy.push(recipient);
    } else if (status === MESSAGE_RECEIPT_STATUS.DELIVERED) {
      deliveredTo.push(recipient);
    } else {
      pendingDelivery.push(recipient);
    }
  }

  // 8. Sort by latest activity
  readBy.sort((a, b) => new Date(b.readAt) - new Date(a.readAt));

  deliveredTo.sort((a, b) => new Date(b.deliveredAt) - new Date(a.deliveredAt));

  // 9. Calculate overall receipt summary
  const receiptSummary = formatReceiptSummary({
    totalRecipients: receipts.length,

    deliveredCount: readBy.length + deliveredTo.length,

    readCount: readBy.length,
  });

  // 10. Return message info
  return {
    messageId: message._id,

    conversationId,

    sentAt: message.createdAt,

    receiptSummary,

    readBy,

    deliveredTo,

    pendingDelivery,
  };
};

module.exports = {
  getReceiptStatus,
  updateMessageReceipts,
  markConversationAsRead,
  formatReceiptSummary,
  getMessageInfo,
};
