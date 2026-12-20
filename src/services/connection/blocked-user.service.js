const mongoose = require("mongoose");
const Connection = require("../../models/connection.model");
const User = require("../../models/user.model");
const BlockedUser = require("../../models/blockedUser.model");

const { CONNECTION_STATUS } = require("../../constants/connection.constants");
const { generateConnectionKey } = require("../../utils/connection.utils");

const {
  createError,
  getPaginationOptions,
  getPaginationMeta,
} = require("./connection.helpers");

const isBlockedBetweenUsers = async (userId1, userId2) => {
  const blocked = await BlockedUser.exists({
    $or: [
      {
        blockedBy: userId1,
        blockedUser: userId2,
      },
      {
        blockedBy: userId2,
        blockedUser: userId1,
      },
    ],
  });

  return Boolean(blocked);
};

const getBlockedUserIds = async (userId) => {
  const blockedUsers = await BlockedUser.find({
    $or: [{ blockedBy: userId }, { blockedUser: userId }],
  })
    .select("blockedBy blockedUser")
    .lean();

  const userIds = blockedUsers.map((item) => {
    const isBlockedByMe = String(item.blockedBy) === String(userId);

    return String(isBlockedByMe ? item.blockedUser : item.blockedBy);
  });

  return [...new Set(userIds)].map((id) => new mongoose.Types.ObjectId(id));
};

const clearConnectionForBlockedPair = async (userId, targetUserId) => {
  const connectionKey = generateConnectionKey(userId, targetUserId);

  await Connection.updateOne(
    {
      connectionKey,
      status: {
        $in: [CONNECTION_STATUS.PENDING, CONNECTION_STATUS.ACCEPTED],
      },
    },
    {
      $set: {
        status: CONNECTION_STATUS.REMOVED,
      },
    },
    {
      runValidators: true,
    },
  );
};

const blockUser = async (userId, targetUserId) => {
  if (
    !mongoose.isObjectIdOrHexString(userId) ||
    !mongoose.isObjectIdOrHexString(targetUserId)
  ) {
    throw createError("Invalid user ID", 400);
  }

  userId = new mongoose.Types.ObjectId(userId);
  targetUserId = new mongoose.Types.ObjectId(targetUserId);

  if (userId.equals(targetUserId)) {
    throw createError("You cannot block yourself", 400);
  }

  const targetUser = await User.exists({
    _id: targetUserId,
    role: { $in: ["developer", "employer"] },
  });

  if (!targetUser) {
    throw createError("User not found", 404);
  }

  try {
    await BlockedUser.updateOne(
      {
        blockedBy: userId,
        blockedUser: targetUserId,
      },
      {
        $setOnInsert: {
          blockedBy: userId,
          blockedUser: targetUserId,
        },
      },
      {
        upsert: true,
        runValidators: true,
      },
    );
  } catch (error) {
    if (error.code !== 11000) {
      throw error;
    }
  }

  await clearConnectionForBlockedPair(userId, targetUserId);

  return {
    blockedUser: targetUserId,
  };
};

const unblockUser = async (userId, targetUserId) => {
  if (
    !mongoose.isObjectIdOrHexString(userId) ||
    !mongoose.isObjectIdOrHexString(targetUserId)
  ) {
    throw createError("Invalid user ID", 400);
  }

  userId = new mongoose.Types.ObjectId(userId);
  targetUserId = new mongoose.Types.ObjectId(targetUserId);

  const filter = {
    blockedBy: userId,
    blockedUser: targetUserId,
  };

  const existingBlock = await BlockedUser.exists(filter);

  if (!existingBlock) {
    return {
      blockedUser: targetUserId,
    };
  }

  await clearConnectionForBlockedPair(userId, targetUserId);

  await BlockedUser.deleteOne(filter);

  return {
    blockedUser: targetUserId,
  };
};

const getBlockedUsers = async (userId, options = {}) => {
  const { page, limit, skip } = getPaginationOptions(options);

  const filter = {
    blockedBy: userId,
  };

  const [blockedUsers, total] = await Promise.all([
    BlockedUser.find(filter)
      .populate("blockedUser", "name role")
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    BlockedUser.countDocuments(filter),
  ]);

  return {
    blockedUsers,
    pagination: getPaginationMeta(page, limit, total),
  };
};

module.exports = {
  isBlockedBetweenUsers,
  getBlockedUserIds,
  blockUser,
  unblockUser,
  getBlockedUsers,
};
