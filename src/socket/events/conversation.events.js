const Conversation = require("../../models/conversation.model");

const ConversationMember = require("../../models/conversationMember.model");

const { CONVERSATION_TYPE } = require("../../constants/chat.constants");

const {
  validateDirectChatAccess,
} = require("../../services/conversation.service");

const {
  getUserRoom,
  getConversationRoom,
} = require("../utils/socketRooms.utils");

// ==================== Conversation Events ====================

const CONVERSATION_EVENTS = Object.freeze({
  CREATED: "conversation:created",
  UPDATED: "conversation:updated",

  MEMBER_ADDED: "conversation:member-added",
  MEMBER_REMOVED: "conversation:member-removed",
  MEMBER_LEFT: "conversation:member-left",

  ROLE_UPDATED: "conversation:role-updated",
  OWNERSHIP_TRANSFERRED: "conversation:ownership-transferred",

  DELETED: "conversation:deleted",
  ACCESS_REVOKED: "conversation:access-revoked",
});

// ==================== Get Active Member IDs ====================

const getActiveMemberIds = async (conversationId) => {
  const members = await ConversationMember.find({
    conversation: conversationId,
    leftAt: null,
  })
    .select("user")
    .lean();

  return [...new Set(members.map((member) => String(member.user)))];
};

// ==================== Emit to User Rooms ====================

const emitToUsers = (io, userIds, event, payload) => {
  const rooms = [...new Set(userIds.map(String))].map(getUserRoom);

  if (!rooms.length) {
    return;
  }

  io.to(rooms).emit(event, payload);
};

// ==================== Publish Conversation Change ====================

const publishConversationChange = async (io, conversationId, event) => {
  try {
    const allowedEvents = [
      CONVERSATION_EVENTS.CREATED,
      CONVERSATION_EVENTS.UPDATED,
      CONVERSATION_EVENTS.MEMBER_ADDED,
      CONVERSATION_EVENTS.MEMBER_REMOVED,
      CONVERSATION_EVENTS.MEMBER_LEFT,
      CONVERSATION_EVENTS.ROLE_UPDATED,
      CONVERSATION_EVENTS.OWNERSHIP_TRANSFERRED,
    ];

    if (!allowedEvents.includes(event)) {
      throw new Error("Invalid conversation event");
    }

    // 1. Verify conversation exists
    const conversation = await Conversation.findOne({
      _id: conversationId,
      deletedAt: null,
    })
      .select("_id type")
      .lean();

    if (!conversation) {
      return;
    }

    // 2. Fetch active members
    const memberIds = await getActiveMemberIds(conversationId);

    if (!memberIds.length) {
      return;
    }

    // 3. Verify direct conversation access
    if (conversation.type === CONVERSATION_TYPE.DIRECT) {
      if (memberIds.length !== 2) {
        return;
      }

      await validateDirectChatAccess(memberIds[0], memberIds[1]);
    }

    // 4. Notify active members
    emitToUsers(io, memberIds, event, {
      conversationId: String(conversationId),
    });
  } catch (error) {
    console.error("Failed to publish conversation event:", error.message);
  }
};

// ==================== Revoke Member Room Access ====================

const revokeMemberRoomAccess = async (io, conversationId, userId) => {
  // 1. Verify user is no longer an active member
  const activeMembership = await ConversationMember.exists({
    conversation: conversationId,
    user: userId,
    leftAt: null,
  });

  // User may have been added back to the group
  if (activeMembership) {
    return false;
  }

  // 2. Generate room names
  const userRoom = getUserRoom(userId);

  const conversationRoom = getConversationRoom(conversationId);

  // 3. Remove all user's sockets from conversation room
  await io.in(userRoom).socketsLeave(conversationRoom);

  // 4. Recheck membership before notifying the user
  const currentMembership = await ConversationMember.exists({
    conversation: conversationId,
    user: userId,
    leftAt: null,
  });

  if (currentMembership) {
    return false;
  }

  // 5. Notify affected user
  io.to(userRoom).emit(CONVERSATION_EVENTS.ACCESS_REVOKED, {
    conversationId: String(conversationId),
  });

  return true;
};

// ==================== Publish Member Departure ====================

const publishMemberDeparture = async (io, result, event) => {
  try {
    const { conversationId } = result;

    let userId;

    if (event === CONVERSATION_EVENTS.MEMBER_REMOVED) {
      userId = result.removedUserId;
    } else if (event === CONVERSATION_EVENTS.MEMBER_LEFT) {
      userId = result.leftUserId;
    } else {
      throw new Error("Invalid member departure event");
    }

    if (!userId) {
      throw new Error("Affected user ID is required");
    }

    // 1. Revoke affected user's room access
    await revokeMemberRoomAccess(io, conversationId, userId);

    // 2. Notify remaining group members
    await publishConversationChange(io, conversationId, event);
  } catch (error) {
    console.error("Failed to publish member departure:", error.message);
  }
};

// ==================== Publish Conversation Deletion ====================

const publishConversationDeleted = async (io, result) => {
  try {
    const { conversationId, deletedAt, affectedUserIds } = result;

    // 1. Verify conversation has been deleted
    const conversation = await Conversation.exists({
      _id: conversationId,
      deletedAt,
    });

    if (!conversation) {
      return;
    }

    // 2. Generate conversation room
    const conversationRoom = getConversationRoom(conversationId);

    // 3. Remove all sockets from deleted conversation room
    await io.in(conversationRoom).socketsLeave(conversationRoom);

    // 4. Validate affected members
    if (!Array.isArray(affectedUserIds)) {
      throw new Error("Affected user IDs are required");
    }

    // 5. Notify all previously active members
    emitToUsers(io, affectedUserIds, CONVERSATION_EVENTS.DELETED, {
      conversationId: String(conversationId),
    });
  } catch (error) {
    console.error("Failed to publish conversation deletion:", error.message);
  }
};

// ==================== Exports ====================

module.exports = {
  CONVERSATION_EVENTS,
  publishConversationChange,
  publishMemberDeparture,
  publishConversationDeleted,
  revokeMemberRoomAccess,
};
