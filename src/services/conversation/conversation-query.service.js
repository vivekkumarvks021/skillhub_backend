const mongoose = require("mongoose");

const Conversation = require("../../models/conversation.model");
const ConversationMember = require("../../models/conversationMember.model");
const User = require("../../models/user.model");
const Message = require("../../models/message.model");
const MessageReceipt = require("../../models/messageReceipt.model");
const ProfessionalProfile = require("../../models/professionalProfile.model");

const {
  CONVERSATION_TYPE,
  CONVERSATION_MEMBER_ROLE,
} = require("../../constants/chat.constants");

const {
  createError,
  getChatPaginationOptions,
} = require("./conversation.helpers");

const {
  validateConversationAccess,
  validateDirectChatAccess,
} = require("./conversation-access.service");

const getMyConversations = async (userId, options = {}) => {
  // 1. Validate user ID
  if (!mongoose.isObjectIdOrHexString(userId)) {
    throw createError("Invalid user ID", 400);
  }

  userId = new mongoose.Types.ObjectId(userId);

  const { page, limit, skip } = getChatPaginationOptions(options);

  // 2. Validate archive filter
  const { archived = false } = options;

  if (![true, false, "true", "false"].includes(archived)) {
    throw createError("Invalid archived filter", 400);
  }

  const isArchived = archived === true || archived === "true";

  // 3. Fetch conversations
  const [result] = await ConversationMember.aggregate([
    // Active memberships
    {
      $match: {
        user: userId,
        leftAt: null,
        isArchived,
      },
    },

    // Fetch conversation details
    {
      $lookup: {
        from: Conversation.collection.name,
        localField: "conversation",
        foreignField: "_id",
        as: "conversation",
      },
    },

    {
      $unwind: "$conversation",
    },

    {
      $match: {
        "conversation.deletedAt": null,
      },
    },

    // Calculate latest activity
    {
      $set: {
        activityAt: {
          $max: ["$joinedAt", "$conversation.lastMessageAt"],
        },
      },
    },

    // Pagination and total count
    {
      $facet: {
        data: [
          {
            $sort: {
              activityAt: -1,
              _id: -1,
            },
          },

          { $skip: skip },
          { $limit: limit },

          // Fetch active members
          {
            $lookup: {
              from: ConversationMember.collection.name,
              localField: "conversation._id",
              foreignField: "conversation",

              pipeline: [
                {
                  $match: {
                    leftAt: null,
                  },
                },
                {
                  $project: {
                    _id: 0,
                    user: 1,
                  },
                },
              ],

              as: "activeMembers",
            },
          },

          // Identify direct chat participant
          {
            $set: {
              directMember: {
                $cond: [
                  {
                    $eq: ["$conversation.type", CONVERSATION_TYPE.DIRECT],
                  },
                  {
                    $arrayElemAt: [
                      {
                        $filter: {
                          input: "$activeMembers",
                          as: "member",
                          cond: {
                            $ne: ["$$member.user", userId],
                          },
                        },
                      },
                      0,
                    ],
                  },
                  null,
                ],
              },
            },
          },

          // Fetch direct participant information
          {
            $lookup: {
              from: User.collection.name,
              localField: "directMember.user",
              foreignField: "_id",

              pipeline: [
                {
                  $project: {
                    _id: 1,
                    name: 1,
                    role: 1,
                  },
                },
              ],

              as: "participant",
            },
          },

          // Fetch last visible message
          {
            $lookup: {
              from: Message.collection.name,
              localField: "conversation.lastMessage",
              foreignField: "_id",

              let: {
                conversationId: "$conversation._id",
                joinedAt: "$joinedAt",
              },

              pipeline: [
                {
                  $match: {
                    $expr: {
                      $and: [
                        {
                          $eq: ["$conversation", "$$conversationId"],
                        },
                        {
                          $gte: ["$createdAt", "$$joinedAt"],
                        },
                      ],
                    },
                  },
                },

                {
                  $project: {
                    _id: 1,
                    sender: 1,
                    createdAt: 1,
                    deletedAt: 1,

                    // Hide deleted message content
                    content: {
                      $cond: [
                        {
                          $ne: [{ $ifNull: ["$deletedAt", null] }, null],
                        },
                        null,
                        "$content",
                      ],
                    },

                    // NEW: Count message attachments
                    attachmentCount: {
                      $cond: [
                        {
                          $ne: [{ $ifNull: ["$deletedAt", null] }, null],
                        },
                        0,
                        {
                          $size: {
                            $ifNull: ["$attachments", []],
                          },
                        },
                      ],
                    },
                  },
                },
              ],

              as: "lastMessage",
            },
          },

          // Fetch last message sender
          {
            $lookup: {
              from: User.collection.name,
              localField: "lastMessage.sender",
              foreignField: "_id",

              pipeline: [
                {
                  $project: {
                    _id: 1,
                    name: 1,
                  },
                },
              ],

              as: "lastMessageSender",
            },
          },

          // Count unread messages
          {
            $lookup: {
              from: MessageReceipt.collection.name,

              let: {
                conversationId: "$conversation._id",
                joinedAt: "$joinedAt",
              },

              pipeline: [
                {
                  $match: {
                    user: userId,
                    readAt: null,

                    $expr: {
                      $eq: ["$conversation", "$$conversationId"],
                    },
                  },
                },

                // Verify message visibility
                {
                  $lookup: {
                    from: Message.collection.name,
                    localField: "message",
                    foreignField: "_id",
                    as: "messageData",
                  },
                },

                {
                  $unwind: "$messageData",
                },

                {
                  $match: {
                    "messageData.deletedAt": null,

                    "messageData.sender": {
                      $ne: userId,
                    },

                    $expr: {
                      $and: [
                        {
                          $eq: [
                            "$messageData.conversation",
                            "$$conversationId",
                          ],
                        },
                        {
                          $gte: ["$messageData.createdAt", "$$joinedAt"],
                        },
                      ],
                    },
                  },
                },

                {
                  $count: "total",
                },
              ],

              as: "unreadMessages",
            },
          },

          // Return only required fields
          {
            $project: {
              conversation: 1,
              role: 1,
              joinedAt: 1,
              isMuted: 1,
              isArchived: 1,
              activityAt: 1,

              membersCount: {
                $size: "$activeMembers",
              },

              participant: {
                $arrayElemAt: ["$participant", 0],
              },

              lastMessage: {
                $arrayElemAt: ["$lastMessage", 0],
              },

              lastMessageSender: {
                $arrayElemAt: ["$lastMessageSender", 0],
              },

              unreadCount: {
                $ifNull: [
                  {
                    $arrayElemAt: ["$unreadMessages.total", 0],
                  },
                  0,
                ],
              },
            },
          },
        ],

        metadata: [
          {
            $count: "total",
          },
        ],
      },
    },
  ]);

  const total = result?.metadata?.[0]?.total || 0;

  // 4. Format API response
  const conversations = (result?.data || []).map((item) => {
    const conversation = item.conversation;

    const isDirect = conversation.type === CONVERSATION_TYPE.DIRECT;

    return {
      _id: conversation._id,

      type: conversation.type,

      name: isDirect
        ? item.participant?.name || "Unavailable user"
        : conversation.name,

      description: isDirect ? "" : conversation.description || "",

      imageUrl: isDirect ? "" : conversation.imageUrl || "",

      participant: isDirect ? item.participant || null : null,

      membersCount: item.membersCount,

      myRole: item.role,

      isMuted: item.isMuted,

      isArchived: item.isArchived,

      joinedAt: item.joinedAt,

      lastMessage: item.lastMessage
        ? {
            _id: item.lastMessage._id,

            content: item.lastMessage.content,

            // NEW: Attachment count for preview
            attachmentCount: item.lastMessage.attachmentCount || 0,

            sender: item.lastMessageSender || null,

            isDeleted: Boolean(item.lastMessage.deletedAt),

            createdAt: item.lastMessage.createdAt,
          }
        : null,

      lastMessageAt: item.lastMessage?.createdAt || null,

      unreadCount: item.unreadCount,

      activityAt: item.activityAt,

      createdAt: conversation.createdAt,
    };
  });

  // 5. Return paginated response
  return {
    conversations,

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPreviousPage: page > 1,
    },
  };
};

const getConversationDetails = async (userId, conversationId) => {
  // 1. Validate conversation access
  const { conversation, membership } = await validateConversationAccess(
    userId,
    conversationId,
  );

  const isDirect = conversation.type === CONVERSATION_TYPE.DIRECT;

  const isGroup = conversation.type === CONVERSATION_TYPE.GROUP;

  const isOwner = membership.role === CONVERSATION_MEMBER_ROLE.OWNER;

  const isAdmin = membership.role === CONVERSATION_MEMBER_ROLE.ADMIN;

  // 2. Count active members
  const membersCount = await ConversationMember.countDocuments({
    conversation: conversation._id,
    leftAt: null,
  });

  let participant = null;
  let canSendMessages = false;

  // 3. Handle direct conversation
  if (isDirect) {
    const otherMembership = await ConversationMember.findOne({
      conversation: conversation._id,
      user: { $ne: userId },
      leftAt: null,
    })
      .populate("user", "_id name role")
      .lean();

    if (otherMembership?.user) {
      participant = {
        ...otherMembership.user,
        profile: null,
      };

      // Check current messaging permissions
      try {
        await validateDirectChatAccess(userId, otherMembership.user._id);

        canSendMessages = true;
      } catch (error) {
        if (![403, 404].includes(error.statusCode)) {
          throw error;
        }

        canSendMessages = false;
      }

      // Fetch public professional profile
      if (canSendMessages) {
        const profile = await ProfessionalProfile.findOne({
          user: otherMembership.user._id,
          isPublic: true,
        })
          .select("headline profileImageUrl -_id")
          .lean();

        participant.profile = profile || null;
      }
    }
  }

  // 4. Active group members can send messages
  if (isGroup) {
    canSendMessages = true;
  }

  // 5. Prepare permissions
  const permissions = {
    canSendMessages,

    canUpdateGroup: isGroup && (isOwner || isAdmin),

    canAddMembers: isGroup && (isOwner || isAdmin),

    canRemoveMembers: isGroup && (isOwner || isAdmin),

    canManageRoles: isGroup && isOwner,
    canDeleteGroup: isGroup && isOwner,
    canTransferOwnership: isGroup && isOwner,

    canLeaveGroup: isGroup && !isOwner,

    canMute: true,

    canArchive: true,
  };

  // 6. Format response
  return {
    _id: conversation._id,

    type: conversation.type,

    name: isDirect
      ? participant?.name || "Unavailable user"
      : conversation.name,

    description: isGroup ? conversation.description || "" : "",

    imageUrl: isDirect
      ? participant?.profile?.profileImageUrl || ""
      : conversation.imageUrl || "",

    participant,

    membersCount,

    myRole: membership.role,

    isMuted: membership.isMuted,

    isArchived: membership.isArchived,

    joinedAt: membership.joinedAt,

    createdAt: conversation.createdAt,

    permissions,
  };
};

module.exports = {
  getMyConversations,
  getConversationDetails,
};
