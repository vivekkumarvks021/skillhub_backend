const mongoose = require("mongoose");
const Connection = require("../../models/connection.model");
const User = require("../../models/user.model");
const ProfessionalProfile = require("../../models/professionalProfile.model");

const {
  CONNECTION_STATUS,
  CONNECTION_RELATIONSHIP_STATUS,
} = require("../../constants/connection.constants");

const {
  createError,
  getPaginationOptions,
  getPaginationMeta,
} = require("./connection.helpers");

const { getBlockedUserIds } = require("./blocked-user.service");

const {
  NETWORK_PROFILE_FIELDS,
  formatNetworkProfile,
} = require("./network-profile.service");

const discoverPeople = async (userId, options = {}) => {
  const { page, limit, skip } = getPaginationOptions(options);

  const { search = "", role = "" } = options;

  // 1. Validate parameters
  if (!mongoose.isObjectIdOrHexString(userId)) {
    throw createError("Invalid user ID", 400);
  }

  if (typeof search !== "string" || search.length > 100) {
    throw createError("Invalid search parameter", 400);
  }

  const allowedRoles = ["developer", "employer"];

  if (role !== "" && !allowedRoles.includes(role)) {
    throw createError("Invalid role filter", 400);
  }

  userId = new mongoose.Types.ObjectId(userId);

  // 2. Prepare user filter
  const blockedUserIds = await getBlockedUserIds(userId);

  const filter = {
    _id: {
      $nin: [userId, ...blockedUserIds],
    },
    role: role || { $in: allowedRoles },
  };

  // 3. Prepare aggregation
  const pipeline = [
    {
      $match: filter,
    },
    {
      $project: {
        _id: 1,
        name: 1,
        role: 1,
      },
    },
    {
      $lookup: {
        from: ProfessionalProfile.collection.name,
        localField: "_id",
        foreignField: "user",
        pipeline: [
          {
            $match: {
              isPublic: true,
            },
          },
          {
            $project: NETWORK_PROFILE_FIELDS,
          },
        ],
        as: "profile",
      },
    },
    {
      $set: {
        profile: {
          $ifNull: [{ $arrayElemAt: ["$profile", 0] }, null],
        },
      },
    },
  ];

  // 4. Search across user and professional profile
  if (search.trim()) {
    const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const searchRegex = new RegExp(escapedSearch, "i");

    pipeline.push({
      $match: {
        $or: [
          { name: searchRegex },
          { "profile.headline": searchRegex },
          { "profile.skills": searchRegex },
          { "profile.location": searchRegex },
        ],
      },
    });
  }

  // 5. Apply pagination and total count
  pipeline.push({
    $facet: {
      data: [
        { $sort: { name: 1, _id: 1 } },
        { $skip: skip },
        { $limit: limit },
      ],
      metadata: [{ $count: "total" }],
    },
  });

  const [result] = await User.aggregate(pipeline);

  const users = result?.data || [];
  const total = result?.metadata?.[0]?.total || 0;

  const userIds = users.map((user) => user._id);

  // 6. Get active connections
  const connections = await Connection.find({
    status: {
      $in: [CONNECTION_STATUS.PENDING, CONNECTION_STATUS.ACCEPTED],
    },
    $or: [
      {
        requester: userId,
        recipient: { $in: userIds },
      },
      {
        recipient: userId,
        requester: { $in: userIds },
      },
    ],
  })
    .select("_id requester recipient status updatedAt")
    .lean();

  // 7. Create connection lookup map
  const connectionMap = new Map();

  connections.forEach((connection) => {
    const isRequester = String(connection.requester) === String(userId);

    const otherUserId = isRequester
      ? connection.recipient
      : connection.requester;

    connectionMap.set(String(otherUserId), connection);
  });

  // 8. Prepare final response
  const people = users.map((user) => {
    const connection = connectionMap.get(String(user._id));

    let relationshipStatus = CONNECTION_RELATIONSHIP_STATUS.NOT_CONNECTED;

    if (connection) {
      if (connection.status === CONNECTION_STATUS.ACCEPTED) {
        relationshipStatus = CONNECTION_RELATIONSHIP_STATUS.CONNECTED;
      } else {
        const isRequester = String(connection.requester) === String(userId);

        relationshipStatus = isRequester
          ? CONNECTION_RELATIONSHIP_STATUS.REQUEST_SENT
          : CONNECTION_RELATIONSHIP_STATUS.REQUEST_RECEIVED;
      }
    }

    return {
      ...user,
      profile: formatNetworkProfile(user.profile),
      connection: {
        _id: connection?._id || null,
        status: relationshipStatus,
        updatedAt: connection?.updatedAt || null,
      },
    };
  });

  return {
    people,
    pagination: getPaginationMeta(page, limit, total),
  };
};

module.exports = {
  discoverPeople,
};
