const mongoose = require("mongoose");

const { CONNECTION_STATUS } = require("../constants/connection.constants");

const connectionSchema = new mongoose.Schema(
  {
    requester: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    connectionKey: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
    },

    status: {
      type: String,
      enum: Object.values(CONNECTION_STATUS),
      default: CONNECTION_STATUS.PENDING,
      required: true,
    },

    requestedAt: {
      type: Date,
      default: Date.now,
    },

    respondedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

connectionSchema.index({
  requester: 1,
  status: 1,
  updatedAt: -1,
});

connectionSchema.index({
  recipient: 1,
  status: 1,
  updatedAt: -1,
});

const Connection = mongoose.model("Connection", connectionSchema);

module.exports = Connection;
