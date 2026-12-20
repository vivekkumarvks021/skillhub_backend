const mongoose = require("mongoose");

const Connection = require("../../models/connection.model");
const Conversation = require("../../models/conversation.model");

const { CONNECTION_STATUS } = require("../../constants/connection.constants");

const { CONVERSATION_TYPE } = require("../../constants/chat.constants");

const { generateConnectionKey } = require("../../utils/connection.utils");

const { isBlockedBetweenUsers } = require("../../services/connection.service");

const {
  getUserRoom,
  getConversationRoom,
} = require("../utils/socketRooms.utils");

const { stopTyping } = require("../utils/typingState.utils");

// ==================== Connection Events ====================

const CONNECTION_EVENTS = Object.freeze({
  RELATIONSHIP_UPDATED: "connection:relationship-updated",
});

// ==================== Revoke Direct Conversation Room ====================

const revokeDirectConversationRoom = async (io, conversationId) => {
  try {
    const conversationRoom = getConversationRoom(conversationId);

    // 1. Fetch sockets currently joined to the room
    const sockets = await io.in(conversationRoom).fetchSockets();

    // 2. Clear typing state
    sockets.forEach((socket) => {
      stopTyping(socket.id, String(conversationId));
    });

    // 3. Remove all sockets from the direct conversation room
    await io.in(conversationRoom).socketsLeave(conversationRoom);
  } catch (error) {
    console.error("Failed to revoke direct conversation room:", error.message);
  }
};

// ==================== Publish Relationship Update ====================

const publishConnectionRelationshipUpdate = async (
  io,
  userId,
  targetUserId,
) => {
  try {
    // 1. Validate IDs
    if (
      !mongoose.isObjectIdOrHexString(userId) ||
      !mongoose.isObjectIdOrHexString(targetUserId)
    ) {
      throw new Error("Invalid user IDs");
    }

    userId = String(userId).toLowerCase();
    targetUserId = String(targetUserId).toLowerCase();

    if (userId === targetUserId) {
      return;
    }

    // 2. Generate unique relationship key
    const connectionKey = generateConnectionKey(userId, targetUserId);

    // 3. Fetch current connection and conversation
    const [connection, conversation] = await Promise.all([
      Connection.findOne({
        connectionKey,
      })
        .select("_id status")
        .lean(),

      Conversation.findOne({
        conversationKey: connectionKey,
        type: CONVERSATION_TYPE.DIRECT,
        deletedAt: null,
      })
        .select("_id")
        .lean(),
    ]);

    // 4. Check block status in both directions
    const isBlocked = await isBlockedBetweenUsers(userId, targetUserId);

    // 5. Determine direct messaging permission
    const canMessage =
      connection?.status === CONNECTION_STATUS.ACCEPTED && !isBlocked;

    const conversationId = conversation ? String(conversation._id) : null;

    // 6. Revoke direct room access if messaging is disabled
    if (!canMessage && conversationId) {
      await revokeDirectConversationRoom(io, conversationId);
    }

    // 7. Notify logged-in user's devices
    io.to(getUserRoom(userId)).emit(CONNECTION_EVENTS.RELATIONSHIP_UPDATED, {
      userId: targetUserId,
      conversationId,
    });

    // 8. Notify other user only if a relationship
    // or direct conversation exists
    if (connection || conversation) {
      io.to(getUserRoom(targetUserId)).emit(
        CONNECTION_EVENTS.RELATIONSHIP_UPDATED,
        {
          userId,
          conversationId,
        },
      );
    }
  } catch (error) {
    console.error(
      "Failed to publish connection relationship update:",
      error.message,
    );
  }
};

// ==================== Exports ====================

module.exports = {
  CONNECTION_EVENTS,
  publishConnectionRelationshipUpdate,
};
