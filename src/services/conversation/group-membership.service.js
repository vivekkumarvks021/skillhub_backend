const mongoose = require("mongoose");

const ConversationMember = require("../../models/conversationMember.model");

const {
  CONVERSATION_MEMBER_ROLE,
  CHAT_LIMITS,
} = require("../../constants/chat.constants");

const { createError } = require("./conversation.helpers");

const {
  validateGroupAccess,
  validateGroupInvitees,
  withGroupMembershipTransaction,
} = require("./conversation-access.service");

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

const addGroupMembers = async (userId, conversationId, memberIds) => {
  // 1. Validate member IDs
  if (
    !Array.isArray(memberIds) ||
    !memberIds.length ||
    memberIds.length >= CHAT_LIMITS.MAX_GROUP_MEMBERS
  ) {
    throw createError("Invalid member IDs", 400);
  }

  if (memberIds.some((memberId) => !mongoose.isObjectIdOrHexString(memberId))) {
    throw createError("Invalid member ID", 400);
  }

  memberIds = memberIds.map(
    (memberId) => new mongoose.Types.ObjectId(memberId),
  );

  // 2. Prevent duplicate IDs
  if (new Set(memberIds.map(String)).size !== memberIds.length) {
    throw createError("Duplicate member IDs are not allowed", 400);
  }

  return withGroupMembershipTransaction(
    userId,
    conversationId,

    [CONVERSATION_MEMBER_ROLE.OWNER, CONVERSATION_MEMBER_ROLE.ADMIN],

    async ({ userId, conversation, session }) => {
      // 3. Prevent adding yourself
      if (memberIds.some((memberId) => memberId.equals(userId))) {
        throw createError("You are already a group member", 400);
      }

      // 4. Fetch existing memberships
      const existingMembers = await ConversationMember.find({
        conversation: conversation._id,
        user: { $in: memberIds },
      })
        .session(session)
        .lean();

      // 5. Prevent adding active members
      const hasActiveMembers = existingMembers.some(
        (member) => member.leftAt === null || member.leftAt === undefined,
      );

      if (hasActiveMembers) {
        throw createError("One or more users are already group members", 409);
      }

      // 6. Check group capacity
      const activeMembersCount = await ConversationMember.countDocuments({
        conversation: conversation._id,
        leftAt: null,
      }).session(session);

      if (
        activeMembersCount + memberIds.length >
        CHAT_LIMITS.MAX_GROUP_MEMBERS
      ) {
        throw createError("Maximum group member limit exceeded", 400);
      }

      // 7. Validate connections and blocked users
      await validateGroupInvitees(userId, memberIds);

      const now = new Date();

      const existingMemberMap = new Map(
        existingMembers.map((member) => [String(member.user), member]),
      );

      // 8. Identify previously removed members
      const formerMemberIds = memberIds.filter((memberId) =>
        existingMemberMap.has(String(memberId)),
      );

      // 9. Identify new members
      const newMemberIds = memberIds.filter(
        (memberId) => !existingMemberMap.has(String(memberId)),
      );

      // 10. Reactivate previous memberships
      if (formerMemberIds.length) {
        await ConversationMember.updateMany(
          {
            conversation: conversation._id,
            user: { $in: formerMemberIds },
            leftAt: { $ne: null },
          },
          {
            $set: {
              leftAt: null,
              joinedAt: now,
              role: CONVERSATION_MEMBER_ROLE.MEMBER,
              addedBy: userId,
              isMuted: false,
              isArchived: false,
            },
          },
          {
            session,
            runValidators: true,
          },
        );
      }

      // 11. Create new memberships
      if (newMemberIds.length) {
        await ConversationMember.insertMany(
          newMemberIds.map((memberId) => ({
            conversation: conversation._id,
            user: memberId,
            role: CONVERSATION_MEMBER_ROLE.MEMBER,
            joinedAt: now,
            addedBy: userId,
          })),
          { session },
        );
      }

      return {
        conversationId: conversation._id,
        addedUserIds: memberIds,
        membersCount: activeMembersCount + memberIds.length,
      };
    },
  );
};

const removeGroupMember = async (userId, conversationId, memberId) => {
  // 1. Validate target user ID
  if (!mongoose.isObjectIdOrHexString(memberId)) {
    throw createError("Invalid member ID", 400);
  }

  memberId = new mongoose.Types.ObjectId(memberId);

  return withGroupMembershipTransaction(
    userId,
    conversationId,

    [CONVERSATION_MEMBER_ROLE.OWNER, CONVERSATION_MEMBER_ROLE.ADMIN],

    async ({ userId, conversation, membership, session }) => {
      // 2. Prevent self-removal
      if (userId.equals(memberId)) {
        throw createError("Use leave group to remove yourself", 400);
      }

      // 3. Find target membership
      const targetMember = await ConversationMember.findOne({
        conversation: conversation._id,
        user: memberId,
        leftAt: null,
      })
        .session(session)
        .lean();

      if (!targetMember) {
        throw createError("Group member not found", 404);
      }

      // 4. Prevent owner removal
      if (targetMember.role === CONVERSATION_MEMBER_ROLE.OWNER) {
        throw createError("Group owner cannot be removed", 403);
      }

      // 5. Admin can only remove regular members
      if (
        membership.role === CONVERSATION_MEMBER_ROLE.ADMIN &&
        targetMember.role !== CONVERSATION_MEMBER_ROLE.MEMBER
      ) {
        throw createError("Admin can only remove regular members", 403);
      }

      // 6. Deactivate membership
      await ConversationMember.updateOne(
        {
          _id: targetMember._id,
          leftAt: null,
        },
        {
          $set: {
            leftAt: new Date(),
          },
        },
        {
          session,
          runValidators: true,
        },
      );

      // 7. Count remaining active members
      const membersCount = await ConversationMember.countDocuments({
        conversation: conversation._id,
        leftAt: null,
      }).session(session);

      return {
        conversationId: conversation._id,
        removedUserId: memberId,
        membersCount,
      };
    },
  );
};

const leaveGroup = async (userId, conversationId) => {
  return withGroupMembershipTransaction(
    userId,
    conversationId,
    [],

    async ({ userId, conversation, membership, session }) => {
      // 1. Owner must transfer ownership before leaving
      if (membership.role === CONVERSATION_MEMBER_ROLE.OWNER) {
        throw createError("Transfer ownership before leaving the group", 409);
      }

      // 2. Deactivate membership
      const result = await ConversationMember.updateOne(
        {
          _id: membership._id,
          leftAt: null,
        },
        {
          $set: {
            leftAt: new Date(),
          },
        },
        {
          session,
          runValidators: true,
        },
      );

      if (result.matchedCount !== 1) {
        throw createError("Unable to leave group", 409);
      }

      // 3. Count remaining active members
      const membersCount = await ConversationMember.countDocuments({
        conversation: conversation._id,
        leftAt: null,
      }).session(session);

      return {
        conversationId: conversation._id,
        leftUserId: userId,
        membersCount,
      };
    },
  );
};

module.exports = {
  getGroupMembers,
  addGroupMembers,
  removeGroupMember,
  leaveGroup,
};
