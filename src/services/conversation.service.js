const mongoose = require("mongoose");

const Conversation = require("../models/conversation.model");
const ConversationMember = require("../models/conversationMember.model");
const Connection = require("../models/connection.model");
const User = require("../models/user.model");

const {
  CONVERSATION_TYPE,
  CONVERSATION_MEMBER_ROLE,
  CHAT_LIMITS,
} = require("../constants/chat.constants");

const { CONNECTION_STATUS } = require("../constants/connection.constants");

const { generateConnectionKey } = require("../utils/connection.utils");

const { isBlockedBetweenUsers } = require("./connection.service");

// ==================== Helpers ====================

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;

  return error;
};

// ==================== Direct Chat Authorization ====================

const validateDirectChatAccess = async (userId, recipientId) => {
  // Check user exists
  const recipient = await User.exists({
    _id: recipientId,
    role: { $in: ["developer", "employer"] },
  });

  if (!recipient) {
    throw createError("Recipient not found", 404);
  }

  // Check block status
  const isBlocked = await isBlockedBetweenUsers(userId, recipientId);

  if (isBlocked) {
    throw createError("Messaging is not allowed", 403);
  }

  // Verify accepted connection
  const connectionKey = generateConnectionKey(userId, recipientId);

  const connection = await Connection.exists({
    connectionKey,
    status: CONNECTION_STATUS.ACCEPTED,
  });

  if (!connection) {
    throw createError("You can only message your connections", 403);
  }

  return connectionKey;
};

// ==================== Create or Get Direct Conversation ====================

const createOrGetDirectConversation = async (userId, recipientId) => {
  // 1. Validate IDs
  if (
    !mongoose.isObjectIdOrHexString(userId) ||
    !mongoose.isObjectIdOrHexString(recipientId)
  ) {
    throw createError("Invalid user ID", 400);
  }

  userId = new mongoose.Types.ObjectId(userId);
  recipientId = new mongoose.Types.ObjectId(recipientId);

  // 2. Prevent self-conversation
  if (userId.equals(recipientId)) {
    throw createError("You cannot create a conversation with yourself", 400);
  }

  // 3. Validate connection and block status
  const conversationKey = await validateDirectChatAccess(userId, recipientId);

  const filter = {
    type: CONVERSATION_TYPE.DIRECT,
    conversationKey,
  };

  // 4. Return existing conversation
  const existingConversation = await Conversation.findOne(filter).lean();

  if (existingConversation) {
    return {
      conversation: existingConversation,
      created: false,
    };
  }

  // 5. Start database transaction
  const session = await mongoose.startSession();

  let result;

  try {
    await session.withTransaction(async () => {
      // Recheck existing conversation inside transaction
      const conversationExists = await Conversation.findOne(filter)
        .session(session)
        .lean();

      if (conversationExists) {
        result = {
          conversation: conversationExists,
          created: false,
        };

        return;
      }

      // 6. Create direct conversation
      const [conversation] = await Conversation.create(
        [
          {
            type: CONVERSATION_TYPE.DIRECT,
            conversationKey,
            createdBy: userId,
          },
        ],
        { session },
      );

      // 7. Create memberships
      await ConversationMember.insertMany(
        [
          {
            conversation: conversation._id,
            user: userId,
            role: CONVERSATION_MEMBER_ROLE.MEMBER,
          },
          {
            conversation: conversation._id,
            user: recipientId,
            role: CONVERSATION_MEMBER_ROLE.MEMBER,
            addedBy: userId,
          },
        ],
        { session },
      );

      result = {
        conversation: conversation.toObject(),
        created: true,
      };
    });

    return result;
  } catch (error) {
    // Handle concurrent duplicate conversation creation
    if (error.code === 11000) {
      const conversation = await Conversation.findOne(filter).lean();

      if (conversation) {
        return {
          conversation,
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
  createOrGetDirectConversation,
  validateDirectChatAccess,
};
