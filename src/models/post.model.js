const mongoose = require("mongoose");

const {
  POST_TYPE,
  POST_ATTACHMENT_TYPE,
  POST_ATTACHMENT_LIMITS,
} = require("../constants/post.constants");

const attachmentSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: Object.values(POST_ATTACHMENT_TYPE),
    required: true,
  },

  originalName: {
    type: String,
    required: true,
    trim: true,
  },

  storageKey: {
    type: String,
    required: true,
  },

  mimeType: {
    type: String,
    enum: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
    required: true,
  },

  size: {
    type: Number,
    required: true,
    min: 1,
    max: POST_ATTACHMENT_LIMITS.MAX_DOCUMENT_SIZE,
  },
});

const postSchema = new mongoose.Schema(
  {
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    type: {
      type: String,
      enum: Object.values(POST_TYPE),
      default: POST_TYPE.STANDARD,
      immutable: true,
    },

    content: {
      type: String,
      trim: true,
      maxlength: 3000,
      required: function () {
        return this.type === POST_TYPE.STANDARD && !this.attachments?.length;
      },
      default: "",
    },

    attachments: {
      type: [attachmentSchema],
      default: [],
      validate: {
        validator: (attachments) => {
          if (!attachments.length) return true;

          const images = attachments.filter(
            (item) => item.type === POST_ATTACHMENT_TYPE.IMAGE,
          );

          const documents = attachments.filter(
            (item) => item.type === POST_ATTACHMENT_TYPE.DOCUMENT,
          );

          return (
            (images.length === attachments.length &&
              images.length <= POST_ATTACHMENT_LIMITS.MAX_IMAGES) ||
            (documents.length === 1 && attachments.length === 1)
          );
        },
        message: "A post can contain up to 4 images or one PDF document",
      },
    },

    job: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Job",
      required: function () {
        return this.type === POST_TYPE.JOB;
      },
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

postSchema.index({
  deletedAt: 1,
  createdAt: -1,
  _id: -1,
});

postSchema.index({
  author: 1,
  createdAt: -1,
});

postSchema.index(
  { job: 1 },
  {
    unique: true,
    partialFilterExpression: {
      type: POST_TYPE.JOB,
    },
  },
);

module.exports = mongoose.model("Post", postSchema);
