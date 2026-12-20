const mongoose = require("mongoose");

const Conversation = require("../../models/conversation.model");
const ConversationMember = require("../../models/conversationMember.model");
const Connection = require("../../models/connection.model");
const User = require("../../models/user.model");

const { CONVERSATION_TYPE } = require("../../constants/chat.constants");

const { CONNECTION_STATUS } = require("../../constants/connection.constants");

const { generateConnectionKey } = require("../../utils/connection.utils");

const {
  isBlockedBetweenUsers,
  getBlockedUserIds,
} = require("../connection.service");

const { createError } = require("./conversation.helpers");

const validateDirectChatAccess = async (userId, recipientId) => {
  if (
    !mongoose.isObjectIdOrHexString(userId) ||
    !mongoose.isObjectIdOrHexString(recipientId)
  ) {
    throw createError("Invalid user ID", 400);
  }

  userId = new mongoose.Types.ObjectId(userId);
  recipientId = new mongoose.Types.ObjectId(recipientId);

  if (userId.equals(recipientId)) {
    throw createError("You cannot message yourself", 400);
  }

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

const validateGroupInvitees = async (userId, memberIds) => {
  // 1. Verify all users exist
  const usersCount = await User.countDocuments({
    _id: { $in: memberIds },
    role: { $in: ["developer", "employer"] },
  });

  if (usersCount !== memberIds.length) {
    throw createError("One or more users were not found", 404);
  }

  // 2. Check blocked users
  const blockedUserIds = await getBlockedUserIds(userId);

  const blockedUserSet = new Set(blockedUserIds.map(String));

  const hasBlockedUser = memberIds.some((memberId) =>
    blockedUserSet.has(String(memberId)),
  );

  if (hasBlockedUser) {
    throw createError("One or more users cannot be added", 403);
  }

  // 3. Find accepted connections
  const connections = await Connection.find({
    status: CONNECTION_STATUS.ACCEPTED,

    $or: [
      {
        requester: userId,
        recipient: { $in: memberIds },
      },
      {
        recipient: userId,
        requester: { $in: memberIds },
      },
    ],
  })
    .select("requester recipient")
    .lean();

  // 4. Prepare connected user IDs
  const connectedUserIds = new Set(
    connections.map((connection) =>
      String(
        String(connection.requester) === String(userId)
          ? connection.recipient
          : connection.requester,
      ),
    ),
  );

  // 5. Verify every invitee is an accepted connection
  const allConnected = memberIds.every((memberId) =>
    connectedUserIds.has(String(memberId)),
  );

  if (!allConnected) {
    throw createError("You can only add your connections to a group", 403);
  }
};

const validateGroupAccess = async (
  userId,
  conversationId,
  allowedRoles = [],
) => {
  // Validate IDs
  if (
    !mongoose.isObjectIdOrHexString(userId) ||
    !mongoose.isObjectIdOrHexString(conversationId)
  ) {
    throw createError("Invalid user or conversation ID", 400);
  }

  const [conversation, membership] = await Promise.all([
    Conversation.findOne({
      _id: conversationId,
      type: CONVERSATION_TYPE.GROUP,
      deletedAt: null,
    }).lean(),

    ConversationMember.findOne({
      conversation: conversationId,
      user: userId,
      leftAt: null,
    }).lean(),
  ]);

  // Check group existence and active membership
  if (!conversation || !membership) {
    throw createError("Group conversation not found", 404);
  }

  // Check role permissions
  if (allowedRoles.length > 0 && !allowedRoles.includes(membership.role)) {
    throw createError("You are not authorized to perform this action", 403);
  }

  return {
    conversation,
    membership,
  };
};

const validateConversationAccess = async (
  userId,
  conversationId,
  { session = null } = {},
) => {
  // 1. Validate IDs
  if (
    !mongoose.isObjectIdOrHexString(userId) ||
    !mongoose.isObjectIdOrHexString(conversationId)
  ) {
    throw createError("Invalid user or conversation ID", 400);
  }

  // 2. Verify active membership
  const membershipQuery = ConversationMember.findOne({
    conversation: conversationId,
    user: userId,
    leftAt: null,
  });

  if (session) {
    membershipQuery.session(session);
  }

  const membership = await membershipQuery.lean();

  if (!membership) {
    throw createError("Conversation not found", 404);
  }

  // 3. Fetch conversation
  const conversationQuery = Conversation.findOne({
    _id: conversationId,
    deletedAt: null,
  });

  if (session) {
    conversationQuery.session(session);
  }

  const conversation = await conversationQuery.lean();

  if (!conversation) {
    throw createError("Conversation not found", 404);
  }

  return {
    conversation,
    membership,
  };
};

const withGroupMembershipTransaction = async (
  userId,
  conversationId,
  allowedRoles,
  operation,
) => {
  if (
    !mongoose.isObjectIdOrHexString(userId) ||
    !mongoose.isObjectIdOrHexString(conversationId)
  ) {
    throw createError("Invalid user or conversation ID", 400);
  }

  userId = new mongoose.Types.ObjectId(userId);

  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(async () => {
      // 1. Serialize group membership changes
      const conversation = await Conversation.findOneAndUpdate(
        {
          _id: conversationId,
          type: CONVERSATION_TYPE.GROUP,
          deletedAt: null,
        },
        {
          $inc: {
            membershipVersion: 1,
          },
        },
        {
          session,
          returnDocument: "after",
        },
      ).lean();

      if (!conversation) {
        throw createError("Group conversation not found", 404);
      }

      // 2. Verify active membership
      const membership = await ConversationMember.findOne({
        conversation: conversationId,
        user: userId,
        leftAt: null,
      })
        .session(session)
        .lean();

      if (!membership) {
        throw createError("Group conversation not found", 404);
      }

      // 3. Verify role permissions
      if (allowedRoles.length && !allowedRoles.includes(membership.role)) {
        throw createError("You are not authorized to perform this action", 403);
      }

      // 4. Execute membership operation
      return await operation({
        userId,
        conversation,
        membership,
        session,
      });
    });
  } finally {
    await session.endSession();
  }
};

module.exports = {
  validateDirectChatAccess,
  validateGroupInvitees,
  validateGroupAccess,
  validateConversationAccess,
  withGroupMembershipTransaction,
};
