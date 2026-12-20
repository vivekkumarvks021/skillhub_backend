const mongoose = require("mongoose");

const Conversation = require("../models/conversation.model");
const ConversationMember = require("../models/conversationMember.model");
const Connection = require("../models/connection.model");
const User = require("../models/user.model");
const {
  isBlockedBetweenUsers,
  getBlockedUserIds,
} = require("./connection.service");

const {
  CONVERSATION_TYPE,
  CONVERSATION_MEMBER_ROLE,
  CHAT_LIMITS,
} = require("../constants/chat.constants");

const { CONNECTION_STATUS } = require("../constants/connection.constants");

const { generateConnectionKey } = require("../utils/connection.utils");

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

// ==================== Validate Group Invitees ====================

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

// ==================== Create Group Conversation ====================

const createGroupConversation = async (
  userId,
  { name, description = "", memberIds } = {},
) => {
  // 1. Validate creator ID
  if (!mongoose.isObjectIdOrHexString(userId)) {
    throw createError("Invalid user ID", 400);
  }

  userId = new mongoose.Types.ObjectId(userId);

  // 2. Validate group name
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > CHAT_LIMITS.MAX_GROUP_NAME_LENGTH
  ) {
    throw createError("Invalid group name", 400);
  }

  // 3. Validate group description
  if (
    typeof description !== "string" ||
    description.trim().length > CHAT_LIMITS.MAX_GROUP_DESCRIPTION_LENGTH
  ) {
    throw createError("Invalid group description", 400);
  }

  // 4. Validate member IDs array
  if (!Array.isArray(memberIds)) {
    throw createError("Member IDs must be an array", 400);
  }

  // Creator is included in total members
  const totalMembers = memberIds.length + 1;

  if (
    totalMembers < CHAT_LIMITS.MIN_GROUP_MEMBERS ||
    totalMembers > CHAT_LIMITS.MAX_GROUP_MEMBERS
  ) {
    throw createError(
      `Group must have between ${CHAT_LIMITS.MIN_GROUP_MEMBERS} and ${CHAT_LIMITS.MAX_GROUP_MEMBERS} members`,
      400,
    );
  }

  // 5. Validate individual member IDs
  if (memberIds.some((memberId) => !mongoose.isObjectIdOrHexString(memberId))) {
    throw createError("Invalid member ID", 400);
  }

  memberIds = memberIds.map(
    (memberId) => new mongoose.Types.ObjectId(memberId),
  );

  // 6. Prevent adding creator again
  if (memberIds.some((memberId) => memberId.equals(userId))) {
    throw createError("Creator cannot be included in member IDs", 400);
  }

  // 7. Prevent duplicate members
  const uniqueMemberIds = new Set(memberIds.map(String));

  if (uniqueMemberIds.size !== memberIds.length) {
    throw createError("Duplicate group members are not allowed", 400);
  }

  // 8. Validate connections and block status
  await validateGroupInvitees(userId, memberIds);

  // 9. Start transaction
  const session = await mongoose.startSession();

  let result;

  try {
    await session.withTransaction(async () => {
      // Create group conversation
      const [conversation] = await Conversation.create(
        [
          {
            type: CONVERSATION_TYPE.GROUP,
            name: name.trim(),
            description: description.trim(),
            createdBy: userId,
          },
        ],
        { session },
      );

      // Prepare memberships
      const memberships = [
        {
          conversation: conversation._id,
          user: userId,
          role: CONVERSATION_MEMBER_ROLE.OWNER,
        },

        ...memberIds.map((memberId) => ({
          conversation: conversation._id,
          user: memberId,
          role: CONVERSATION_MEMBER_ROLE.MEMBER,
          addedBy: userId,
        })),
      ];

      // Create memberships
      await ConversationMember.insertMany(memberships, {
        session,
      });

      result = {
        ...conversation.toObject(),
        membersCount: totalMembers,
      };
    });

    return result;
  } finally {
    await session.endSession();
  }
};

// ==================== Group Access Validation ====================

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

// ==================== Update Group Information ====================

const updateGroupInformation = async (
  userId,
  conversationId,
  { name, description } = {},
) => {
  // 1. Validate permissions
  await validateGroupAccess(userId, conversationId, [
    CONVERSATION_MEMBER_ROLE.OWNER,
    CONVERSATION_MEMBER_ROLE.ADMIN,
  ]);

  const updateFields = {};

  // 2. Validate group name
  if (name !== undefined) {
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > CHAT_LIMITS.MAX_GROUP_NAME_LENGTH
    ) {
      throw createError("Invalid group name", 400);
    }

    updateFields.name = name.trim();
  }

  // 3. Validate group description
  if (description !== undefined) {
    if (
      typeof description !== "string" ||
      description.trim().length > CHAT_LIMITS.MAX_GROUP_DESCRIPTION_LENGTH
    ) {
      throw createError("Invalid group description", 400);
    }

    updateFields.description = description.trim();
  }

  // 4. Prevent empty updates
  if (!Object.keys(updateFields).length) {
    throw createError("No valid fields provided for update", 400);
  }

  // 5. Update group
  const conversation = await Conversation.findOneAndUpdate(
    {
      _id: conversationId,
      type: CONVERSATION_TYPE.GROUP,
    },
    {
      $set: updateFields,
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  ).lean();

  if (!conversation) {
    throw createError("Group conversation not found", 404);
  }

  return conversation;
};

// ==================== Get Group Members ====================

const getGroupMembers = async (userId, conversationId) => {
  // 1. Validate active membership
  const { membership } = await validateGroupAccess(userId, conversationId);

  // 2. Fetch active members
  const members = await ConversationMember.find({
    conversation: conversationId,
    leftAt: null,
  })
    .select("_id user role joinedAt")
    .populate("user", "_id name role")
    .sort({ joinedAt: 1, _id: 1 })
    .lean();

  // 3. Define role priority
  const rolePriority = {
    [CONVERSATION_MEMBER_ROLE.OWNER]: 1,
    [CONVERSATION_MEMBER_ROLE.ADMIN]: 2,
    [CONVERSATION_MEMBER_ROLE.MEMBER]: 3,
  };

  // 4. Remove missing users and sort members
  const sortedMembers = members
    .filter((member) => member.user)
    .sort((a, b) => rolePriority[a.role] - rolePriority[b.role]);

  return {
    members: sortedMembers,
    total: sortedMembers.length,
    myRole: membership.role,
  };
};

module.exports = {
  createOrGetDirectConversation,
  validateDirectChatAccess,
  validateGroupInvitees,
  createGroupConversation,
  validateGroupAccess,
  updateGroupInformation,
  getGroupMembers,
};
