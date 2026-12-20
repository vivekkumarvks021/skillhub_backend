const mongoose = require("mongoose");

const {
  MESSAGE_ATTACHMENT_STATUS,
  CHAT_ATTACHMENT_LIMITS,
} = require("../constants/chat.constants");

const messageAttachmentSchema = new mongoose.Schema(
  {
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      immutable: true,
    },

    message: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },

    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    originalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },

    storageKey: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
    },

    mimeType: {
      type: String,
      enum: CHAT_ATTACHMENT_LIMITS.ALLOWED_MIME_TYPES,
      required: true,
    },

    size: {
      type: Number,
      required: true,
      min: 1,
      max: CHAT_ATTACHMENT_LIMITS.MAX_FILE_SIZE_BYTES,
      validate: {
        validator: Number.isSafeInteger,
        message: "Invalid file size",
      },
    },

    status: {
      type: String,
      enum: Object.values(MESSAGE_ATTACHMENT_STATUS),
      default: MESSAGE_ATTACHMENT_STATUS.PENDING,
      required: true,
    },

    uploadedAt: {
      type: Date,
      default: null,
    },

    attachedAt: {
      type: Date,
      default: null,
    },

    expiresAt: {
      type: Date,
      default: () =>
        new Date(Date.now() + CHAT_ATTACHMENT_LIMITS.UPLOAD_EXPIRY_MS),
    },
  },
  {
    timestamps: true,
  },
);

// Find attachments belonging to a message
messageAttachmentSchema.index({
  message: 1,
});

// Find attachments uploaded by a user
messageAttachmentSchema.index({
  conversation: 1,
  uploadedBy: 1,
  status: 1,
});

// Find expired and unused uploads
messageAttachmentSchema.index({
  status: 1,
  expiresAt: 1,
});

module.exports = mongoose.model("MessageAttachment", messageAttachmentSchema);
