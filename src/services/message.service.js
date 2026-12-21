const mongoose = require("mongoose");

const Conversation = require("../models/conversation.model");
const ConversationMember = require("../models/conversationMember.model");
const Message = require("../models/message.model");
const MessageReceipt = require("../models/messageReceipt.model");
const User = require("../models/user.model");
const MessageAttachment = require("../models/messageAttachment.model");
const {
  CONVERSATION_TYPE,
  CHAT_LIMITS,
  CHAT_ATTACHMENT_LIMITS,
  MESSAGE_ATTACHMENT_STATUS,
} = require("../constants/chat.constants");

const {
  validateConversationAccess,
  validateDirectChatAccess,
} = require("./conversation.service");
const { formatReceiptSummary } = require("./messageReceipt.service");

// ==================== Helpers ====================

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;

  return error;
};

const formatMessage = (message) => {
  return {
    _id: message._id,

    conversation: message.conversation,
    sender: message.sender,
    clientMessageId: message.clientMessageId,
    content: message.deletedAt ? null : message.content,
    replyTo: message.deletedAt ? null : message.replyTo || null,
    editedAt: message.editedAt || null,
    deletedAt: message.deletedAt || null,
    isDeleted: Boolean(message.deletedAt),
    createdAt: message.createdAt,
    updatedAt: message.updatedAt,
    attachmentIds: message.deletedAt ? [] : message.attachments || [],
    attachments: [],
  };
};

const getMessageReceiptSummaryMap = async (conversationId, messageIds) => {
  if (!messageIds.length) {
    return new Map();
  }

  const summaries = await MessageReceipt.aggregate([
    // 1. Find receipts for selected messages
    {
      $match: {
        conversation: conversationId,
        message: {
          $in: messageIds,
        },
      },
    },

    // 2. Group receipts by message
    {
      $group: {
        _id: "$message",

        totalRecipients: {
          $sum: 1,
        },

        deliveredCount: {
          $sum: {
            $cond: [
              {
                $or: [
                  { $ne: [{ $ifNull: ["$deliveredAt", null] }, null] },
                  { $ne: [{ $ifNull: ["$readAt", null] }, null] },
                ],
              },
              1,
              0,
            ],
          },
        },

        readCount: {
          $sum: {
            $cond: [
              {
                $ne: [{ $ifNull: ["$readAt", null] }, null],
              },
              1,
              0,
            ],
          },
        },
      },
    },
  ]);

  // 3. Create lookup map
  return new Map(
    summaries.map((summary) => [
      String(summary._id),
      formatReceiptSummary(summary),
    ]),
  );
};

// Only pass messages that have already passed conversation visibility checks.
const getMessageAttachmentMap = async (
  conversationId,
  messages = [],
  session = null,
) => {
  // 1. Exclude deleted messages
  const visibleMessages = messages.filter((message) => !message.deletedAt);

  // 2. Collect attachment IDs
  const attachmentIds = [
    ...new Set(
      visibleMessages
        .flatMap((message) => message.attachments || [])
        .map(String),
    ),
  ];

  if (!attachmentIds.length) {
    return new Map();
  }

  // 3. Fetch all attachments in a single query
  const query = MessageAttachment.find({
    _id: {
      $in: attachmentIds,
    },

    conversation: conversationId,

    message: {
      $in: visibleMessages.map((message) => message._id),
    },

    status: MESSAGE_ATTACHMENT_STATUS.ATTACHED,
  }).select("_id message originalName mimeType size uploadedAt");

  if (session) {
    query.session(session);
  }

  const attachments = await query.lean();

  // 4. Create lookup map
  return new Map(
    attachments.map((attachment) => [String(attachment._id), attachment]),
  );
};

// ==================== Attachment Response Formatting ====================

const formatMessageAttachments = (message, attachmentMap) => {
  if (message.deletedAt) {
    return [];
  }

  return (message.attachments || [])
    .map((attachmentId) => attachmentMap.get(String(attachmentId)))
    .filter(
      (attachment) =>
        attachment && String(attachment.message) === String(message._id),
    )
    .map((attachment) => ({
      _id: attachment._id,
      originalName: attachment.originalName,
      mimeType: attachment.mimeType,
      size: attachment.size,
      uploadedAt: attachment.uploadedAt,
      downloadUrl:
        `/api/connect/chat/conversations/${message.conversation}/attachments/` +
        `${attachment._id}/download`,
    }));
};

const formatMessageWithAttachments = async (message, session = null) => {
  const attachmentMap = await getMessageAttachmentMap(
    message.conversation,
    [message],
    session,
  );

  return {
    ...formatMessage(message),
    attachments: formatMessageAttachments(message, attachmentMap),
  };
};

// ==================== Message Send Authorization ====================

const validateMessageSendAccess = async (
  userId,
  conversationId,
  { session = null } = {},
) => {
  // 1. Validate active conversation membership
  const { conversation, membership } = await validateConversationAccess(
    userId,
    conversationId,
    { session },
  );

  // 2. Fetch active recipients
  const recipientsQuery = ConversationMember.find({
    conversation: conversation._id,
    user: { $ne: userId },
    leftAt: null,
  }).select("user");

  if (session) {
    recipientsQuery.session(session);
  }

  const recipients = await recipientsQuery.lean();

  // 3. Verify direct chat access
  if (conversation.type === CONVERSATION_TYPE.DIRECT) {
    if (recipients.length !== 1) {
      throw createError("Direct chat recipient not found", 404);
    }

    const connectionKey = await validateDirectChatAccess(
      userId,
      recipients[0].user,
    );

    if (connectionKey !== conversation.conversationKey) {
      throw createError("Invalid direct conversation", 409);
    }
  }

  return {
    conversation,
    membership,
    recipientIds: recipients.map((recipient) => recipient.user),
  };
};

// ==================== Duplicate Message Validation ====================

const getExistingMessage = async (filter, membership, session = null) => {
  const query = Message.findOne(filter);

  if (session) {
    query.session(session);
  }

  const message = await query.lean();

  if (!message) {
    return null;
  }

  // Prevent access to messages from previous membership periods
  if (
    new Date(message.createdAt).getTime() <
    new Date(membership.joinedAt).getTime()
  ) {
    throw createError(
      "Message ID belongs to a previous membership period",
      409,
    );
  }

  return message;
};

const attachFilesToMessage = async ({
  userId,
  conversationId,
  messageId,
  attachmentIds,
  joinedAt,
  session,
}) => {
  if (!attachmentIds.length) {
    return;
  }

  const now = new Date();

  const result = await MessageAttachment.updateMany(
    {
      _id: {
        $in: attachmentIds,
      },

      conversation: conversationId,

      uploadedBy: userId,

      message: null,

      status: MESSAGE_ATTACHMENT_STATUS.READY,

      expiresAt: {
        $gt: now,
      },

      createdAt: {
        $gte: joinedAt,
      },
    },
    {
      $set: {
        message: messageId,
        status: MESSAGE_ATTACHMENT_STATUS.ATTACHED,
        attachedAt: now,
        expiresAt: null,
      },
    },
    {
      session,
      runValidators: true,
    },
  );

  if (result.matchedCount !== attachmentIds.length) {
    throw createError(
      "One or more attachments are invalid, expired or already used",
      409,
    );
  }
};

// ==================== Send Message ====================

const sendMessage = async (userId, conversationId, payload = {}) => {
  // 1. Validate IDs
  if (
    !mongoose.isObjectIdOrHexString(userId) ||
    !mongoose.isObjectIdOrHexString(conversationId)
  ) {
    throw createError("Invalid user or conversation ID", 400);
  }

  userId = new mongoose.Types.ObjectId(userId);
  conversationId = new mongoose.Types.ObjectId(conversationId);

  // 2. Validate payload
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw createError("Invalid message payload", 400);
  }

  const {
    clientMessageId,
    content = "",
    replyTo = null,
    attachmentIds = [],
  } = payload;

  // 3. Validate client message ID
  if (
    typeof clientMessageId !== "string" ||
    !clientMessageId.trim() ||
    clientMessageId.trim().length > 128
  ) {
    throw createError("Invalid client message ID", 400);
  }

  // 4. Validate message content
  if (
    typeof content !== "string" ||
    content.trim().length > CHAT_LIMITS.MAX_MESSAGE_LENGTH
  ) {
    throw createError("Invalid message content", 400);
  }

  const normalizedContent = content.trim();

  // 5. Validate attachments
  if (
    !Array.isArray(attachmentIds) ||
    attachmentIds.length > CHAT_ATTACHMENT_LIMITS.MAX_FILES_PER_MESSAGE
  ) {
    throw createError("Invalid attachments", 400);
  }

  if (attachmentIds.some((id) => !mongoose.isObjectIdOrHexString(id))) {
    throw createError("Invalid attachment ID", 400);
  }

  const normalizedAttachmentIds = attachmentIds.map(
    (id) => new mongoose.Types.ObjectId(id),
  );

  // 6. Prevent duplicate attachments
  if (
    new Set(normalizedAttachmentIds.map(String)).size !==
    normalizedAttachmentIds.length
  ) {
    throw createError("Duplicate attachments are not allowed", 400);
  }

  // 7. Prevent empty messages
  if (!normalizedContent && !normalizedAttachmentIds.length) {
    throw createError("Message content or attachment is required", 400);
  }

  // 8. Validate reply message ID
  if (replyTo !== null && !mongoose.isObjectIdOrHexString(replyTo)) {
    throw createError("Invalid reply message ID", 400);
  }

  // 9. Unique message identifier
  const filter = {
    conversation: conversationId,
    sender: userId,
    clientMessageId: clientMessageId.trim(),
  };

  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(async () => {
      // 10. Validate conversation permissions
      const { conversation, membership, recipientIds } =
        await validateMessageSendAccess(userId, conversationId, { session });

      // 11. Handle duplicate requests
      const existingMessage = await getExistingMessage(
        filter,
        membership,
        session,
      );

      if (existingMessage) {
        return {
          message: await formatMessageWithAttachments(existingMessage, session),
          created: false,
        };
      }

      // 12. Validate reply message
      if (replyTo) {
        const repliedMessage = await Message.exists({
          _id: replyTo,
          conversation: conversationId,
          deletedAt: null,
          createdAt: {
            $gte: membership.joinedAt,
          },
        }).session(session);

        if (!repliedMessage) {
          throw createError("Reply message not found or unavailable", 404);
        }
      }

      // 13. Create message
      const [message] = await Message.create(
        [
          {
            ...filter,
            content: normalizedContent,
            replyTo,
            attachments: normalizedAttachmentIds,
          },
        ],
        { session },
      );

      // 14. Atomically link attachments
      await attachFilesToMessage({
        userId,
        conversationId,
        messageId: message._id,
        attachmentIds: normalizedAttachmentIds,
        joinedAt: membership.joinedAt,
        session,
      });

      // 15. Create message receipts
      if (recipientIds.length) {
        await MessageReceipt.insertMany(
          recipientIds.map((recipientId) => ({
            conversation: conversationId,
            message: message._id,
            user: recipientId,
            deliveredAt: null,
            readAt: null,
          })),
          { session },
        );
      }

      // 16. Update conversation last message
      const updateResult = await Conversation.updateOne(
        {
          _id: conversation._id,
          deletedAt: null,
        },
        {
          $set: {
            lastMessage: message._id,
            lastMessageAt: message.createdAt,
          },
        },
        {
          session,
          runValidators: true,
        },
      );

      if (updateResult.matchedCount !== 1) {
        throw createError("Conversation not found", 404);
      }

      return {
        message: await formatMessageWithAttachments(
          message.toObject(),
          session,
        ),
        created: true,
        recipientIds: recipientIds.map(String),
      };
    });
  } catch (error) {
    // Handle concurrent duplicate message requests
    if (error.code === 11000) {
      const { membership } = await validateMessageSendAccess(
        userId,
        conversationId,
      );

      const existingMessage = await getExistingMessage(filter, membership);

      if (existingMessage) {
        return {
          message: await formatMessageWithAttachments(existingMessage),
          created: false,
        };
      }
    }

    throw error;
  } finally {
    await session.endSession();
  }
};

// ==================== Message Pagination ====================

const getMessagePaginationOptions = ({ limit = 20, cursor = null } = {}) => {
  limit = Number(limit);

  // Validate limit
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
    throw createError("Invalid pagination limit", 400);
  }

  // Validate cursor
  if (
    cursor !== null &&
    (typeof cursor !== "string" || !mongoose.isObjectIdOrHexString(cursor))
  ) {
    throw createError("Invalid message cursor", 400);
  }

  return {
    limit,
    cursor: cursor ? new mongoose.Types.ObjectId(cursor) : null,
  };
};

// ==================== Get Message History ====================

const getMessages = async (userId, conversationId, options = {}) => {
  // 1. Validate conversation access
  const { conversation, membership } = await validateConversationAccess(
    userId,
    conversationId,
  );

  userId = new mongoose.Types.ObjectId(userId);

  // 2. Validate pagination
  const { limit, cursor } = getMessagePaginationOptions(options);

  // 3. Prepare message filter
  const filter = await getMessageCursorFilter(
    conversation._id,
    membership.joinedAt,
    cursor,
  );

  // 4. Fetch messages
  const messages = await Message.find(filter)
    .sort({
      createdAt: -1,
      _id: -1,
    })
    .limit(limit + 1)
    .lean();

  // 5. Check whether older messages exist
  const hasMore = messages.length > limit;

  const paginatedMessages = hasMore ? messages.slice(0, limit) : messages;

  const attachmentMap = await getMessageAttachmentMap(
    conversation._id,
    paginatedMessages,
  );

  // Oldest message ID becomes next cursor
  const nextCursor =
    hasMore && paginatedMessages.length
      ? String(paginatedMessages.at(-1)._id)
      : null;

  // 6. Prepare reply message IDs
  const replyIds = [
    ...new Set(
      paginatedMessages
        .filter((message) => !message.deletedAt && message.replyTo)
        .map((message) => String(message.replyTo)),
    ),
  ];

  // 7. Fetch visible reply messages
  const repliedMessages = replyIds.length
    ? await Message.find({
        _id: {
          $in: replyIds,
        },

        conversation: conversation._id,

        createdAt: {
          $gte: membership.joinedAt,
        },
      })
        .select("_id sender content deletedAt attachments")
        .lean()
    : [];

  // 8. Prepare reply lookup map
  const replyMap = new Map(
    repliedMessages.map((message) => [String(message._id), message]),
  );

  // 9. Prepare sender IDs
  const senderIds = [
    ...new Set(
      [
        ...paginatedMessages.map((message) => message.sender),

        ...repliedMessages.map((message) => message.sender),
      ]
        .filter(Boolean)
        .map(String),
    ),
  ];

  // 10. Fetch sender information
  const users = senderIds.length
    ? await User.find({
        _id: {
          $in: senderIds,
        },
      })
        .select("_id name role")
        .lean()
    : [];

  // Prepare user lookup map
  const userMap = new Map(users.map((user) => [String(user._id), user]));

  // Fetch receipts only for own, non-deleted messages
  const outgoingMessageIds = paginatedMessages
    .filter(
      (message) =>
        String(message.sender) === String(userId) && !message.deletedAt,
    )
    .map((message) => message._id);

  const receiptSummaryMap = await getMessageReceiptSummaryMap(
    conversation._id,
    outgoingMessageIds,
  );

  // 11. Format messages
  const data = paginatedMessages.map((message) => {
    const baseMessage = formatMessage(message);

    const isMine = String(message.sender) === String(userId);

    const reply =
      !message.deletedAt && message.replyTo
        ? replyMap.get(String(message.replyTo))
        : null;

    return {
      ...baseMessage,

      attachments: formatMessageAttachments(message, attachmentMap),

      senderDetails: userMap.get(String(message.sender)) || null,

      isMine,

      // Receipt summary is available only to the sender
      receiptSummary:
        isMine && !message.deletedAt
          ? receiptSummaryMap.get(String(message._id)) || formatReceiptSummary()
          : null,

      replyTo: reply?._id || null,

      replyPreview: reply
        ? {
            _id: reply._id,

            content: reply.deletedAt ? null : reply.content,

            sender: userMap.get(String(reply.sender)) || null,

            isDeleted: Boolean(reply.deletedAt),

            attachmentCount: reply.deletedAt
              ? 0
              : (reply.attachments || []).length,
          }
        : !message.deletedAt && message.replyTo
          ? { unavailable: true }
          : null,
    };
  });

  // 12. Return oldest-to-newest messages
  return {
    messages: data.reverse(),

    pagination: {
      limit,
      hasMore,
      nextCursor,
    },
  };
};

// ==================== Validate Message Timestamp ====================

const parseExpectedMessageUpdatedAt = (expectedUpdatedAt) => {
  if (
    typeof expectedUpdatedAt !== "string" ||
    Number.isNaN(Date.parse(expectedUpdatedAt))
  ) {
    throw createError("Valid expectedUpdatedAt is required", 400);
  }

  return new Date(expectedUpdatedAt);
};

// ==================== Message Mutation Transaction ====================

const withMessageMutationTransaction = async (
  userId,
  conversationId,
  operation,
  { requireSendAccess = true } = {},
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
      const access = requireSendAccess
        ? await validateMessageSendAccess(userId, conversationId, { session })
        : await validateConversationAccess(userId, conversationId, { session });

      const { conversation, membership } = access;

      // Serialize group mutations with membership changes
      if (conversation.type === CONVERSATION_TYPE.GROUP) {
        const result = await Conversation.updateOne(
          {
            _id: conversation._id,
            deletedAt: null,
          },
          {
            $inc: {
              membershipVersion: 1,
            },
          },
          { session },
        );

        if (result.matchedCount !== 1) {
          throw createError("Conversation not found", 404);
        }
      }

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

// ==================== Edit Message ====================

const editMessage = async (
  userId,
  conversationId,
  messageId,
  { content, expectedUpdatedAt } = {},
) => {
  // 1. Validate message ID
  if (!mongoose.isObjectIdOrHexString(messageId)) {
    throw createError("Invalid message ID", 400);
  }

  // 2. Validate message content
  if (
    typeof content !== "string" ||
    !content.trim() ||
    content.trim().length > CHAT_LIMITS.MAX_MESSAGE_LENGTH
  ) {
    throw createError("Invalid message content", 400);
  }

  // 3. Validate expected timestamp
  const updatedAt = parseExpectedMessageUpdatedAt(expectedUpdatedAt);

  // 4. Execute transaction
  return withMessageMutationTransaction(
    userId,
    conversationId,

    async ({ userId, conversation, membership, session }) => {
      // 5. Prepare message access filter
      const messageFilter = {
        _id: messageId,

        conversation: conversation._id,

        createdAt: {
          $gte: membership.joinedAt,
        },
      };

      // 6. Atomically update message
      const updatedMessage = await Message.findOneAndUpdate(
        {
          ...messageFilter,
          sender: userId,
          deletedAt: null,
          updatedAt,
        },
        {
          $set: {
            content: content.trim(),
            editedAt: new Date(),
          },
        },
        {
          session,
          returnDocument: "after",
          runValidators: true,
        },
      ).lean();

      if (updatedMessage) {
        return formatMessageWithAttachments(updatedMessage, session);
      }

      // 7. Identify update failure
      const existingMessage = await Message.findOne(messageFilter)
        .session(session)
        .lean();

      if (!existingMessage) {
        throw createError("Message not found", 404);
      }

      // 8. Verify message ownership
      if (String(existingMessage.sender) !== String(userId)) {
        throw createError("You can only edit your own messages", 403);
      }

      // 9. Check deleted status
      if (existingMessage.deletedAt) {
        throw createError("Deleted message cannot be edited", 409);
      }

      // 10. Handle concurrent updates
      throw createError(
        "Message has changed. Please refresh and try again",
        409,
      );
    },
  );
};

// ==================== Delete Message ====================

const deleteMessage = async (
  userId,
  conversationId,
  messageId,
  expectedUpdatedAt,
) => {
  // 1. Validate message ID
  if (!mongoose.isObjectIdOrHexString(messageId)) {
    throw createError("Invalid message ID", 400);
  }

  // 2. Validate expected timestamp
  const updatedAt = parseExpectedMessageUpdatedAt(expectedUpdatedAt);

  // 3. Execute transaction
  return withMessageMutationTransaction(
    userId,
    conversationId,

    async ({ userId, conversation, membership, session }) => {
      // 4. Prepare message visibility filter
      const messageFilter = {
        _id: messageId,

        conversation: conversation._id,

        createdAt: {
          $gte: membership.joinedAt,
        },
      };

      // 5. Atomically soft delete message
      const deletedMessage = await Message.findOneAndUpdate(
        {
          ...messageFilter,
          sender: userId,
          deletedAt: null,
          updatedAt,
        },
        {
          $set: {
            deletedAt: new Date(),
          },
        },
        {
          session,
          returnDocument: "after",
          runValidators: true,
        },
      ).lean();

      if (deletedMessage) {
        return formatMessage(deletedMessage);
      }

      // 6. Identify deletion failure
      const existingMessage = await Message.findOne(messageFilter)
        .session(session)
        .lean();

      if (!existingMessage) {
        throw createError("Message not found", 404);
      }

      // 7. Verify message ownership
      if (String(existingMessage.sender) !== String(userId)) {
        throw createError("You can only delete your own messages", 403);
      }

      // 8. Handle already deleted message
      if (existingMessage.deletedAt) {
        return formatMessage(existingMessage);
      }

      // 9. Handle concurrent modifications
      throw createError(
        "Message has changed. Please refresh and try again",
        409,
      );
    },

    {
      requireSendAccess: false,
    },
  );
};

// ==================== Message Cursor Filter ====================

const getMessageCursorFilter = async (
  conversationId,
  joinedAt,
  cursor = null,
) => {
  const filter = {
    conversation: conversationId,

    createdAt: {
      $gte: joinedAt,
    },
  };

  if (!cursor) {
    return filter;
  }

  const cursorMessage = await Message.findOne({
    _id: cursor,
    conversation: conversationId,

    createdAt: {
      $gte: joinedAt,
    },
  })
    .select("_id createdAt")
    .lean();

  if (!cursorMessage) {
    throw createError("Invalid message cursor", 400);
  }

  filter.$or = [
    {
      createdAt: {
        $lt: cursorMessage.createdAt,
      },
    },
    {
      createdAt: cursorMessage.createdAt,

      _id: {
        $lt: cursorMessage._id,
      },
    },
  ];

  return filter;
};

// ==================== Search Messages ====================

const searchMessages = async (userId, conversationId, options = {}) => {
  // 1. Validate conversation access
  const { conversation, membership } = await validateConversationAccess(
    userId,
    conversationId,
  );

  userId = new mongoose.Types.ObjectId(userId);

  // 2. Validate pagination
  const { limit, cursor } = getMessagePaginationOptions(options);

  // 3. Validate search parameter
  const { search = "" } = options;

  if (
    typeof search !== "string" ||
    !search.trim() ||
    search.trim().length > 100
  ) {
    throw createError("Invalid search parameter", 400);
  }

  // 4. Escape regex special characters
  const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  // 5. Prepare cursor filter
  const cursorFilter = await getMessageCursorFilter(
    conversation._id,
    membership.joinedAt,
    cursor,
  );

  // 6. Prepare search query
  const filter = {
    ...cursorFilter,

    deletedAt: null,

    content: {
      $regex: escapedSearch,
      $options: "i",
    },
  };

  // 7. Fetch matching messages
  const messages = await Message.find(filter)
    .sort({
      createdAt: -1,
      _id: -1,
    })
    .limit(limit + 1)
    .select(
      "_id conversation sender content attachments editedAt createdAt updatedAt",
    )
    .lean();

  // 8. Prepare pagination
  const hasMore = messages.length > limit;

  const paginatedMessages = hasMore ? messages.slice(0, limit) : messages;

  const nextCursor =
    hasMore && paginatedMessages.length
      ? String(paginatedMessages.at(-1)._id)
      : null;

  const attachmentMap = await getMessageAttachmentMap(
    conversation._id,
    paginatedMessages,
  );

  // 9. Prepare sender IDs
  const senderIds = [
    ...new Set(
      paginatedMessages
        .map((message) => message.sender)
        .filter(Boolean)
        .map(String),
    ),
  ];

  // 10. Fetch sender information
  const users = senderIds.length
    ? await User.find({
        _id: { $in: senderIds },
      })
        .select("_id name role")
        .lean()
    : [];

  // 11. Prepare user lookup map
  const userMap = new Map(users.map((user) => [String(user._id), user]));

  // 12. Format search results
  const data = paginatedMessages.map((message) => ({
    _id: message._id,

    conversation: message.conversation,

    content: message.content,

    attachmentIds: message.attachments || [],

    attachments: formatMessageAttachments(message, attachmentMap),

    sender: message.sender,

    senderDetails: userMap.get(String(message.sender)) || null,

    isMine: String(message.sender) === String(userId),

    editedAt: message.editedAt || null,

    createdAt: message.createdAt,

    updatedAt: message.updatedAt,
  }));

  // 13. Return search results
  return {
    messages: data,

    pagination: {
      limit,
      hasMore,
      nextCursor,
    },
  };
};

module.exports = {
  sendMessage,
  validateMessageSendAccess,
  getMessages,
  editMessage,
  deleteMessage,
  searchMessages,
};
