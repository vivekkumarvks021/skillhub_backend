const mongoose = require("mongoose");

const Conversation = require("../models/conversation.model");
const ConversationMember = require("../models/conversationMember.model");
const Message = require("../models/message.model");
const MessageReceipt = require("../models/messageReceipt.model");

const {
  CONVERSATION_TYPE,
  CHAT_LIMITS,
} = require("../constants/chat.constants");

const {
  validateConversationAccess,
  validateDirectChatAccess,
} = require("./conversation.service");

// ==================== Helpers ====================

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;

  return error;
};

const formatMessage = (message) => {
  return {
    _id: message._id,

    conversation: message.conversation,

    sender: message.sender,

    clientMessageId: message.clientMessageId,

    content: message.deletedAt ? null : message.content,

    replyTo: message.replyTo || null,

    editedAt: message.editedAt || null,

    deletedAt: message.deletedAt || null,

    isDeleted: Boolean(message.deletedAt),

    createdAt: message.createdAt,

    updatedAt: message.updatedAt,
  };
};

// ==================== Message Send Authorization ====================

const validateMessageSendAccess = async (
  userId,
  conversationId,
  { session = null } = {},
) => {
  // 1. Validate active conversation membership
  const { conversation, membership } = await validateConversationAccess(
    userId,
    conversationId,
    { session },
  );

  // 2. Fetch active recipients
  const recipientsQuery = ConversationMember.find({
    conversation: conversation._id,
    user: { $ne: userId },
    leftAt: null,
  }).select("user");

  if (session) {
    recipientsQuery.session(session);
  }

  const recipients = await recipientsQuery.lean();

  // 3. Verify direct chat access
  if (conversation.type === CONVERSATION_TYPE.DIRECT) {
    if (recipients.length !== 1) {
      throw createError("Direct chat recipient not found", 404);
    }

    const connectionKey = await validateDirectChatAccess(
      userId,
      recipients[0].user,
    );

    if (connectionKey !== conversation.conversationKey) {
      throw createError("Invalid direct conversation", 409);
    }
  }

  return {
    conversation,
    membership,
    recipientIds: recipients.map((recipient) => recipient.user),
  };
};

// ==================== Duplicate Message Validation ====================

const getExistingMessage = async (filter, membership, session = null) => {
  const query = Message.findOne(filter);

  if (session) {
    query.session(session);
  }

  const message = await query.lean();

  if (!message) {
    return null;
  }

  // Prevent access to messages from previous membership periods
  if (
    new Date(message.createdAt).getTime() <
    new Date(membership.joinedAt).getTime()
  ) {
    throw createError(
      "Message ID belongs to a previous membership period",
      409,
    );
  }

  return message;
};

// ==================== Send Message ====================

const sendMessage = async (userId, conversationId, payload = {}) => {
  // 1. Validate IDs
  if (
    !mongoose.isObjectIdOrHexString(userId) ||
    !mongoose.isObjectIdOrHexString(conversationId)
  ) {
    throw createError("Invalid user or conversation ID", 400);
  }

  userId = new mongoose.Types.ObjectId(userId);
  conversationId = new mongoose.Types.ObjectId(conversationId);

  // 2. Validate payload
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw createError("Invalid message payload", 400);
  }

  const { clientMessageId, content, replyTo = null } = payload;

  // 3. Validate client message ID
  if (
    typeof clientMessageId !== "string" ||
    !clientMessageId.trim() ||
    clientMessageId.trim().length > 128
  ) {
    throw createError("Invalid client message ID", 400);
  }

  // 4. Validate message content
  if (
    typeof content !== "string" ||
    !content.trim() ||
    content.trim().length > CHAT_LIMITS.MAX_MESSAGE_LENGTH
  ) {
    throw createError("Invalid message content", 400);
  }

  // 5. Validate reply message ID
  if (replyTo !== null && !mongoose.isObjectIdOrHexString(replyTo)) {
    throw createError("Invalid reply message ID", 400);
  }

  // Unique message identifier
  const filter = {
    conversation: conversationId,
    sender: userId,
    clientMessageId: clientMessageId.trim(),
  };

  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(async () => {
      // 6. Validate conversation permissions
      const { conversation, membership, recipientIds } =
        await validateMessageSendAccess(userId, conversationId, { session });

      // 7. Handle duplicate requests
      const existingMessage = await getExistingMessage(
        filter,
        membership,
        session,
      );

      if (existingMessage) {
        return {
          message: formatMessage(existingMessage),
          created: false,
        };
      }

      // 8. Validate reply message
      if (replyTo) {
        const repliedMessage = await Message.exists({
          _id: replyTo,
          conversation: conversationId,
          deletedAt: null,

          createdAt: {
            $gte: membership.joinedAt,
          },
        }).session(session);

        if (!repliedMessage) {
          throw createError("Reply message not found or unavailable", 404);
        }
      }

      // 9. Create message
      const [message] = await Message.create(
        [
          {
            ...filter,
            content: content.trim(),
            replyTo,
          },
        ],
        { session },
      );

      // 10. Create message receipts for recipients
      if (recipientIds.length) {
        await MessageReceipt.insertMany(
          recipientIds.map((recipientId) => ({
            conversation: conversationId,

            message: message._id,

            user: recipientId,

            deliveredAt: null,

            readAt: null,
          })),
          { session },
        );
      }

      // 11. Update conversation last message
      const updateResult = await Conversation.updateOne(
        {
          _id: conversation._id,
          deletedAt: null,
        },
        {
          $set: {
            lastMessage: message._id,
            lastMessageAt: message.createdAt,
          },
        },
        {
          session,
          runValidators: true,
        },
      );

      if (updateResult.matchedCount !== 1) {
        throw createError("Conversation not found", 404);
      }

      return {
        message: formatMessage(message.toObject()),
        created: true,
      };
    });
  } catch (error) {
    // Handle concurrent duplicate message requests
    if (error.code === 11000) {
      const { membership } = await validateMessageSendAccess(
        userId,
        conversationId,
      );

      const existingMessage = await getExistingMessage(filter, membership);

      if (existingMessage) {
        return {
          message: formatMessage(existingMessage),
          created: false,
        };
      }
    }

    throw error;
  } finally {
    await session.endSession();
  }
};

module.exports = {
  sendMessage,
  validateMessageSendAccess,
};
