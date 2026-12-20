const mongoose = require("mongoose");

const {
  CONVERSATION_TYPE,
  CHAT_LIMITS,
} = require("../constants/chat.constants");

const conversationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: Object.values(CONVERSATION_TYPE),
      required: true,
      immutable: true,
    },

    conversationKey: {
      type: String,
      required: function () {
        return this.type === CONVERSATION_TYPE.DIRECT;
      },
      immutable: true,
    },

    name: {
      type: String,
      trim: true,
      maxlength: CHAT_LIMITS.MAX_GROUP_NAME_LENGTH,
      required: function () {
        return this.type === CONVERSATION_TYPE.GROUP;
      },
    },

    description: {
      type: String,
      trim: true,
      maxlength: CHAT_LIMITS.MAX_GROUP_DESCRIPTION_LENGTH,
      default: "",
    },

    imageUrl: {
      type: String,
      trim: true,
      default: "",
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    lastMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },

    lastMessageAt: {
      type: Date,
      default: null,
    },

    membershipVersion: {
      type: Number,
      default: 0,
      min: 0,
    },
    deletedAt: {
      type: Date,
      default: null,
    },

    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// Unique index only for direct conversations
conversationSchema.index(
  { conversationKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      type: CONVERSATION_TYPE.DIRECT,
    },
    name: "unique_direct_conversation",
  },
);

module.exports = mongoose.model("Conversation", conversationSchema);
