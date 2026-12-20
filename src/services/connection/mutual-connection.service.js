const mongoose = require("mongoose");
const Connection = require("../../models/connection.model");
const User = require("../../models/user.model");
const { CONNECTION_STATUS } = require("../../constants/connection.constants");

const {
  createError,
  getPaginationOptions,
  getPaginationMeta,
} = require("./connection.helpers");

const {
  isBlockedBetweenUsers,
  getBlockedUserIds,
} = require("./blocked-user.service");

const {
  getNetworkProfiles,
  attachNetworkProfile,
} = require("./network-profile.service");

const getMutualConnections = async (userId, targetUserId, options = {}) => {
  const { page, limit, skip } = getPaginationOptions(options);

  // 1. Validate IDs
  if (
    !mongoose.isObjectIdOrHexString(userId) ||
    !mongoose.isObjectIdOrHexString(targetUserId)
  ) {
    throw createError("Invalid user ID", 400);
  }

  userId = new mongoose.Types.ObjectId(userId);
  targetUserId = new mongoose.Types.ObjectId(targetUserId);

  if (userId.equals(targetUserId)) {
    throw createError("Cannot find mutual connections with yourself", 400);
  }

  // 2. Verify target user
  const targetUser = await User.exists({
    _id: targetUserId,
    role: { $in: ["developer", "employer"] },
  });

  if (!targetUser) {
    throw createError("User not found", 404);
  }

  // 3. Check block status between users
  if (await isBlockedBetweenUsers(userId, targetUserId)) {
    throw createError("Mutual connections are unavailable", 403);
  }

  // 4. Get blocked user IDs for both users
  const [myBlockedIds, targetBlockedIds] = await Promise.all([
    getBlockedUserIds(userId),
    getBlockedUserIds(targetUserId),
  ]);

  const userIds = [userId, targetUserId];

  const excludedUserIds = [...userIds, ...myBlockedIds, ...targetBlockedIds];

  // 5. Find mutual connections
  const [result] = await Connection.aggregate([
    {
      $match: {
        status: CONNECTION_STATUS.ACCEPTED,
        $or: [{ requester: { $in: userIds } }, { recipient: { $in: userIds } }],
      },
    },

    // Identify connection owner and connected user
    {
      $project: {
        owner: {
          $cond: [{ $in: ["$requester", userIds] }, "$requester", "$recipient"],
        },
        connectedUser: {
          $cond: [{ $in: ["$requester", userIds] }, "$recipient", "$requester"],
        },
      },
    },

    // Exclude selected users and blocked users
    {
      $match: {
        connectedUser: {
          $nin: excludedUserIds,
        },
      },
    },

    // Group connections by connected user
    {
      $group: {
        _id: "$connectedUser",
        owners: { $addToSet: "$owner" },
      },
    },

    // Keep users connected to both
    {
      $match: {
        owners: { $all: userIds },
      },
    },

    // Fetch user details
    {
      $lookup: {
        from: User.collection.name,
        localField: "_id",
        foreignField: "_id",
        as: "user",
      },
    },

    {
      $unwind: "$user",
    },

    {
      $match: {
        "user.role": {
          $in: ["developer", "employer"],
        },
      },
    },

    // Pagination and total count
    {
      $facet: {
        data: [
          { $sort: { "user.name": 1, _id: 1 } },
          { $skip: skip },
          { $limit: limit },
          {
            $project: {
              _id: 1,
              name: "$user.name",
              role: "$user.role",
            },
          },
        ],
        metadata: [{ $count: "total" }],
      },
    },
  ]);

  const total = result?.metadata?.[0]?.total || 0;

  const users = result?.data || [];

  const profileMap = await getNetworkProfiles(users.map((user) => user._id));

  return {
    mutualConnections: users.map((user) =>
      attachNetworkProfile(user, profileMap),
    ),
    pagination: getPaginationMeta(page, limit, total),
  };
};

module.exports = {
  getMutualConnections,
};
