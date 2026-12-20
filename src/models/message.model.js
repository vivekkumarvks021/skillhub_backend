const mongoose = require("mongoose");

const { CHAT_LIMITS } = require("../constants/chat.constants");

const messageSchema = new mongoose.Schema(
  {
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      immutable: true,
    },

    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    clientMessageId: {
      type: String,
      trim: true,
      maxlength: 128,
      required: true,
      immutable: true,
    },

    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: CHAT_LIMITS.MAX_MESSAGE_LENGTH,
    },

    replyTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
      immutable: true,
    },

    editedAt: {
      type: Date,
      default: null,
    },

    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// Message history pagination
messageSchema.index({
  conversation: 1,
  createdAt: -1,
  _id: -1,
});

// Prevent duplicate messages on retry
messageSchema.index(
  {
    conversation: 1,
    sender: 1,
    clientMessageId: 1,
  },
  {
    unique: true,
  },
);

module.exports = mongoose.model("Message", messageSchema);
