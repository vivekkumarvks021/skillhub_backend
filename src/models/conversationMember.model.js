const mongoose = require("mongoose");

const { CONVERSATION_MEMBER_ROLE } = require("../constants/chat.constants");

const conversationMemberSchema = new mongoose.Schema(
  {
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      immutable: true,
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    role: {
      type: String,
      enum: Object.values(CONVERSATION_MEMBER_ROLE),
      default: CONVERSATION_MEMBER_ROLE.MEMBER,
      required: true,
    },

    joinedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },

    leftAt: {
      type: Date,
      default: null,
    },

    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    isMuted: {
      type: Boolean,
      default: false,
    },

    isArchived: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  },
);

// Prevent duplicate memberships
conversationMemberSchema.index(
  {
    conversation: 1,
    user: 1,
  },
  {
    unique: true,
  },
);

// Fetch user's active conversations
conversationMemberSchema.index({
  user: 1,
  leftAt: 1,
});

// Fetch active conversation members
conversationMemberSchema.index({
  conversation: 1,
  leftAt: 1,
});

module.exports = mongoose.model("ConversationMember", conversationMemberSchema);
