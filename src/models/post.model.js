const mongoose = require("mongoose");

const { POST_TYPE } = require("../constants/post.constants");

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
        return this.type === POST_TYPE.STANDARD;
      },
      default: "",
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

postSchema.index({ author: 1, createdAt: -1 });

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
