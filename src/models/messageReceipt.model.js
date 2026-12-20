const mongoose = require("mongoose");

const messageReceiptSchema = new mongoose.Schema(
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
      required: true,
      immutable: true,
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    deliveredAt: {
      type: Date,
      default: null,
    },

    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// One receipt per recipient per message
messageReceiptSchema.index(
  {
    message: 1,
    user: 1,
  },
  {
    unique: true,
  },
);

// Unread messages lookup
messageReceiptSchema.index({
  conversation: 1,
  user: 1,
  readAt: 1,
});

module.exports = mongoose.model("MessageReceipt", messageReceiptSchema);
