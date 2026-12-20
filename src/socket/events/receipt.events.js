const ConversationMember = require("../../models/conversationMember.model");

const Message = require("../../models/message.model");

const { CONVERSATION_TYPE } = require("../../constants/chat.constants");

const {
  validateConversationAccess,
} = require("../../services/conversation.service");

const { isBlockedBetweenUsers } = require("../../services/connection.service");

const { getUserRoom } = require("../utils/socketRooms.utils");

// ==================== Extract Updated Message IDs ====================

const getReceiptMessageIds = (result) => {
  const messageIds =
    result.updatedMessageIds ||
    result.receipts?.map((receipt) => receipt.messageId) ||
    [];

  return [...new Set(messageIds.filter(Boolean).map(String))];
};

// ==================== Publish Receipt Changes ====================

const publishReceiptChanges = async (
  io,
  userId,
  result,
  { excludeSocketId = null } = {},
) => {
  try {
    const {
      conversationId,
      newlyDeliveredCount = 0,
      newlyReadCount = 0,
    } = result;

    // 1. Prevent unnecessary events
    if (newlyDeliveredCount === 0 && newlyReadCount === 0) {
      return;
    }

    // 2. Recheck conversation access
    const { conversation, membership } = await validateConversationAccess(
      userId,
      conversationId,
    );

    // 3. Synchronize recipient's unread count
    if (newlyReadCount > 0) {
      let broadcaster = io.to(getUserRoom(userId));

      if (excludeSocketId) {
        broadcaster = broadcaster.except(excludeSocketId);
      }

      broadcaster.emit("conversation:unread-changed", {
        conversationId: String(conversation._id),
      });
    }

    // 4. Extract eligible message IDs
    const messageIds = getReceiptMessageIds(result);

    if (!messageIds.length) {
      return;
    }

    // 5. Find visible messages
    const messages = await Message.find({
      _id: {
        $in: messageIds,
      },

      conversation: conversation._id,

      sender: {
        $ne: userId,
      },

      deletedAt: null,

      createdAt: {
        $gte: membership.joinedAt,
      },
    })
      .select("_id sender createdAt")
      .lean();

    if (!messages.length) {
      return;
    }

    // 6. Collect unique sender IDs
    const senderIds = [
      ...new Set(messages.map((message) => String(message.sender))),
    ];

    // 7. Fetch active sender memberships
    const senderMemberships = await ConversationMember.find({
      conversation: conversation._id,

      user: {
        $in: senderIds,
      },

      leftAt: null,
    })
      .select("user joinedAt")
      .lean();

    const membershipMap = new Map(
      senderMemberships.map((member) => [String(member.user), member]),
    );

    // 8. Group eligible messages by sender
    const senderMessageMap = new Map();

    for (const message of messages) {
      const senderId = String(message.sender);

      const senderMembership = membershipMap.get(senderId);

      if (!senderMembership) {
        continue;
      }

      // Prevent access to previous membership history
      if (new Date(message.createdAt) < new Date(senderMembership.joinedAt)) {
        continue;
      }

      if (!senderMessageMap.has(senderId)) {
        senderMessageMap.set(senderId, []);
      }

      senderMessageMap.get(senderId).push(String(message._id));
    }

    // 9. Publish receipt updates to message senders
    for (const [senderId, updatedMessageIds] of senderMessageMap) {
      // Prevent direct-chat receipt events between blocked users
      if (conversation.type === CONVERSATION_TYPE.DIRECT) {
        const isBlocked = await isBlockedBetweenUsers(userId, senderId);

        if (isBlocked) {
          continue;
        }
      }

      io.to(getUserRoom(senderId)).emit("receipt:updated", {
        conversationId: String(conversation._id),

        messageIds: updatedMessageIds,
      });
    }
  } catch (error) {
    console.error("Receipt event publishing failed:", error.message);
  }
};

module.exports = {
  publishReceiptChanges,
};
