const mongoose = require("mongoose");

const ConversationMember = require("../../models/conversationMember.model");
const User = require("../../models/user.model");

const { CONVERSATION_MEMBER_ROLE } = require("../../constants/chat.constants");

const { createError } = require("./conversation.helpers");

const {
  withGroupMembershipTransaction,
} = require("./conversation-access.service");

const updateGroupMemberRole = async (
  userId,
  conversationId,
  memberId,
  role,
) => {
  // 1. Validate target user ID
  if (!mongoose.isObjectIdOrHexString(memberId)) {
    throw createError("Invalid member ID", 400);
  }

  // 2. Validate allowed roles
  const allowedRoles = [
    CONVERSATION_MEMBER_ROLE.ADMIN,
    CONVERSATION_MEMBER_ROLE.MEMBER,
  ];

  if (!allowedRoles.includes(role)) {
    throw createError("Invalid group member role", 400);
  }

  return withGroupMembershipTransaction(
    userId,
    conversationId,
    [CONVERSATION_MEMBER_ROLE.OWNER],

    async ({ conversation, session }) => {
      // 3. Find active member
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

      // 4. Prevent owner role modification
      if (targetMember.role === CONVERSATION_MEMBER_ROLE.OWNER) {
        throw createError("Owner role cannot be modified", 403);
      }

      // 5. Update role
      const updatedMember = await ConversationMember.findOneAndUpdate(
        {
          _id: targetMember._id,
          leftAt: null,
        },
        {
          $set: {
            role,
          },
        },
        {
          session,
          returnDocument: "after",
          runValidators: true,
        },
      ).lean();

      return updatedMember;
    },
  );
};

const transferGroupOwnership = async (userId, conversationId, memberId) => {
  if (!mongoose.isObjectIdOrHexString(memberId)) {
    throw createError("Invalid member ID", 400);
  }

  memberId = new mongoose.Types.ObjectId(memberId);

  return withGroupMembershipTransaction(
    userId,
    conversationId,
    [CONVERSATION_MEMBER_ROLE.OWNER],

    async ({ userId, conversation, membership, session }) => {
      // 1. Prevent transferring ownership to yourself
      if (userId.equals(memberId)) {
        throw createError("You are already the group owner", 400);
      }

      // 2. Find new owner
      const targetMember = await ConversationMember.findOne({
        conversation: conversation._id,
        user: memberId,
        leftAt: null,
        role: {
          $in: [
            CONVERSATION_MEMBER_ROLE.ADMIN,
            CONVERSATION_MEMBER_ROLE.MEMBER,
          ],
        },
      })
        .session(session)
        .lean();

      if (!targetMember) {
        throw createError("Eligible group member not found", 404);
      }

      const targetUser = await User.exists({
        _id: memberId,
        role: { $in: ["developer", "employer"] },
      }).session(session);

      if (!targetUser) {
        throw createError("User not found", 404);
      }

      // 3. Convert existing owner to admin
      const previousOwner = await ConversationMember.updateOne(
        {
          _id: membership._id,
          role: CONVERSATION_MEMBER_ROLE.OWNER,
          leftAt: null,
        },
        {
          $set: {
            role: CONVERSATION_MEMBER_ROLE.ADMIN,
          },
        },
        {
          session,
          runValidators: true,
        },
      );

      // 4. Assign new owner
      const newOwner = await ConversationMember.updateOne(
        {
          _id: targetMember._id,
          leftAt: null,
        },
        {
          $set: {
            role: CONVERSATION_MEMBER_ROLE.OWNER,
          },
        },
        {
          session,
          runValidators: true,
        },
      );

      if (previousOwner.matchedCount !== 1 || newOwner.matchedCount !== 1) {
        throw createError("Ownership transfer failed", 409);
      }

      return {
        conversationId: conversation._id,
        previousOwnerId: userId,
        newOwnerId: memberId,
      };
    },
  );
};

module.exports = {
  updateGroupMemberRole,
  transferGroupOwnership,
};
