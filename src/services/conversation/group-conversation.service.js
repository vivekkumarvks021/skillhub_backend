const mongoose = require("mongoose");

const Conversation = require("../../models/conversation.model");
const ConversationMember = require("../../models/conversationMember.model");

const {
  CONVERSATION_TYPE,
  CONVERSATION_MEMBER_ROLE,
  CHAT_LIMITS,
} = require("../../constants/chat.constants");

const { createError } = require("./conversation.helpers");

const {
  validateGroupInvitees,
  withGroupMembershipTransaction,
} = require("./conversation-access.service");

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

const updateGroupInformation = async (
  userId,
  conversationId,
  { name, description } = {},
) => {
  return withGroupMembershipTransaction(
    userId,
    conversationId,

    [CONVERSATION_MEMBER_ROLE.OWNER, CONVERSATION_MEMBER_ROLE.ADMIN],

    async ({ conversation, session }) => {
      const updateFields = {};

      // Validate group name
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

      // Validate description
      if (description !== undefined) {
        if (
          typeof description !== "string" ||
          description.trim().length > CHAT_LIMITS.MAX_GROUP_DESCRIPTION_LENGTH
        ) {
          throw createError("Invalid group description", 400);
        }

        updateFields.description = description.trim();
      }

      // Prevent empty updates
      if (!Object.keys(updateFields).length) {
        throw createError("No valid fields provided for update", 400);
      }

      const updatedConversation = await Conversation.findOneAndUpdate(
        {
          _id: conversation._id,
          deletedAt: null,
        },
        {
          $set: updateFields,
        },
        {
          session,
          returnDocument: "after",
          runValidators: true,
        },
      ).lean();

      if (!updatedConversation) {
        throw createError("Group conversation not found", 404);
      }

      return updatedConversation;
    },
  );
};

const deleteGroupConversation = async (userId, conversationId) => {
  return withGroupMembershipTransaction(
    userId,
    conversationId,

    [CONVERSATION_MEMBER_ROLE.OWNER],

    async ({ userId, conversation, session }) => {
      const deletedAt = new Date();

      // 1. Soft delete conversation
      const result = await Conversation.updateOne(
        {
          _id: conversation._id,
          type: CONVERSATION_TYPE.GROUP,
          deletedAt: null,
        },
        {
          $set: {
            deletedAt,
            deletedBy: userId,
          },
        },
        {
          session,
          runValidators: true,
        },
      );

      if (result.matchedCount !== 1) {
        throw createError("Group conversation not found", 404);
      }

      // 2. Fetch active members before deactivation
      const activeMembers = await ConversationMember.find({
        conversation: conversation._id,
        leftAt: null,
      })
        .select("user")
        .session(session)
        .lean();

      // 3. Prepare affected user IDs
      const affectedUserIds = [
        ...new Set(activeMembers.map((member) => String(member.user))),
      ];

      // 4. Deactivate all active memberships
      const membershipsResult = await ConversationMember.updateMany(
        {
          conversation: conversation._id,
          leftAt: null,
        },
        {
          $set: {
            leftAt: deletedAt,
          },
        },
        {
          session,
          runValidators: true,
        },
      );

      // 5. Return result
      return {
        conversationId: conversation._id,
        deletedAt,
        deletedBy: userId,
        deactivatedMembersCount: membershipsResult.modifiedCount,

        // Required for real-time event publishing
        affectedUserIds,
      };
    },
  );
};

module.exports = {
  createGroupConversation,
  updateGroupInformation,
  deleteGroupConversation,
};
