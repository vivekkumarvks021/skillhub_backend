const mongoose = require("mongoose");

const {
  CHAT_LIMITS,
  CHAT_ATTACHMENT_LIMITS,
} = require("../constants/chat.constants");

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
      trim: true,
      maxlength: 4000,
      default: "",
      required: function () {
        return !this.attachments?.length;
      },
    },

    attachments: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "MessageAttachment",
        },
      ],

      default: [],

      immutable: true,

      validate: [
        {
          validator: (attachments) =>
            attachments.length <= CHAT_ATTACHMENT_LIMITS.MAX_FILES_PER_MESSAGE,

          message: "Maximum attachment limit exceeded",
        },
        {
          validator: (attachments) =>
            new Set(attachments.map(String)).size === attachments.length,

          message: "Duplicate attachments are not allowed",
        },
      ],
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
