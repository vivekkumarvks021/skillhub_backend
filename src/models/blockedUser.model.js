const mongoose = require("mongoose");

const blockedUserSchema = new mongoose.Schema(
  {
    blockedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    blockedUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

blockedUserSchema.index({ blockedBy: 1, blockedUser: 1 }, { unique: true });

blockedUserSchema.index({
  blockedUser: 1,
  blockedBy: 1,
});

const BlockedUser = mongoose.model("BlockedUser", blockedUserSchema);

module.exports = BlockedUser;
