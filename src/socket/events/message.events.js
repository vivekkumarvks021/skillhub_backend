const Conversation = require("../../models/conversation.model");

const ConversationMember = require("../../models/conversationMember.model");

const Message = require("../../models/message.model");

const { CONVERSATION_TYPE } = require("../../constants/chat.constants");

const { validateMessageSendAccess } = require("../../services/message.service");

const { isBlockedBetweenUsers } = require("../../services/connection.service");

const { getUserRoom } = require("../utils/socketRooms.utils");

// ==================== Broadcast Helper ====================

const broadcastMessageEvent = (
  io,
  rooms,
  eventName,
  message,
  excludeSocketId = null,
) => {
  const uniqueRooms = [...new Set(rooms)];

  if (!uniqueRooms.length) {
    return;
  }

  let broadcaster = io.to(uniqueRooms);

  // Current socket receives acknowledgement
  if (excludeSocketId) {
    broadcaster = broadcaster.except(excludeSocketId);
  }

  broadcaster.emit(eventName, {
    conversationId: String(message.conversation),

    messageId: String(message._id),

    message,
  });
};

// ==================== Get Eligible Members ====================

const getEligibleMessageMembers = async (message, userIds = null) => {
  const filter = {
    conversation: message.conversation,

    leftAt: null,

    joinedAt: {
      $lte: message.createdAt,
    },
  };

  if (userIds !== null) {
    filter.user = {
      $in: userIds,
    };
  }

  return ConversationMember.find(filter).select("user").lean();
};

// ==================== Publish Message Created ====================

const publishMessageCreated = async (
  io,
  result,
  { excludeSocketId = null } = {},
) => {
  // Prevent duplicate message events
  if (!result.created) {
    return;
  }

  try {
    const { message, recipientIds } = result;

    if (!Array.isArray(recipientIds)) {
      throw new Error("Message recipient IDs are missing");
    }

    // 1. Recheck conversation send access
    const { recipientIds: currentRecipientIds } =
      await validateMessageSendAccess(message.sender, message.conversation);

    const currentRecipientSet = new Set(currentRecipientIds.map(String));

    // 2. Keep only eligible original recipients
    const eligibleRecipientIds = recipientIds.filter((recipientId) =>
      currentRecipientSet.has(String(recipientId)),
    );

    // 3. Verify message is not deleted
    const messageExists = await Message.exists({
      _id: message._id,

      conversation: message.conversation,

      deletedAt: null,
    });

    if (!messageExists) {
      return;
    }

    // 4. Fetch eligible conversation members
    const members = await getEligibleMessageMembers(message, [
      message.sender,
      ...eligibleRecipientIds,
    ]);

    // 5. Generate personal user rooms
    const rooms = members.map((member) => getUserRoom(member.user));

    // 6. Broadcast new message
    broadcastMessageEvent(
      io,
      rooms,
      "message:created",
      message,
      excludeSocketId,
    );
  } catch (error) {
    console.error("Message creation event failed:", error.message);
  }
};

// ==================== Publish Message Mutation ====================

const publishMessageMutation = async (
  io,
  message,
  eventName,
  { excludeSocketId = null } = {},
) => {
  try {
    // 1. Validate event name
    const allowedEvents = ["message:updated", "message:deleted"];

    if (!allowedEvents.includes(eventName)) {
      throw new Error("Invalid message event");
    }

    // 2. Verify conversation exists
    const conversation = await Conversation.findOne({
      _id: message.conversation,

      deletedAt: null,
    })
      .select("_id type")
      .lean();

    if (!conversation) {
      return;
    }

    // 3. Prevent stale message events
    const currentMessage = await Message.exists({
      _id: message._id,

      conversation: conversation._id,

      updatedAt: new Date(message.updatedAt),

      deletedAt: eventName === "message:deleted" ? { $ne: null } : null,
    });

    if (!currentMessage) {
      return;
    }

    // 4. Fetch members who can access message
    const members = await getEligibleMessageMembers(message);

    const rooms = [];

    // 5. Prepare eligible recipient rooms
    for (const member of members) {
      const isSender = String(member.user) === String(message.sender);

      // Block check for direct conversations
      if (conversation.type === CONVERSATION_TYPE.DIRECT && !isSender) {
        const isBlocked = await isBlockedBetweenUsers(
          message.sender,
          member.user,
        );

        if (isBlocked) {
          continue;
        }
      }

      rooms.push(getUserRoom(member.user));
    }

    // 6. Broadcast message mutation
    broadcastMessageEvent(
      io,
      rooms,
      "message:created",
      message,
      excludeSocketId,
    );
  } catch (error) {
    console.error("Message mutation event failed:", error.message);
  }
};

module.exports = {
  publishMessageCreated,
  publishMessageMutation,
};
