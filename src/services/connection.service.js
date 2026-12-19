const mongoose = require("mongoose");
const Connection = require("../models/connection.model");
const User = require("../models/user.model");
const BlockedUser = require("../models/blockedUser.model");
const ProfessionalProfile = require("../models/professionalProfile.model");

const {
  CONNECTION_STATUS,
  CONNECTION_RELATIONSHIP_STATUS,
} = require("../constants/connection.constants");

const { generateConnectionKey } = require("../utils/connection.utils");

// ==================== Helpers ====================

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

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

const getPaginationOptions = ({ page = 1, limit = 10 } = {}) => {
  page = Number(page);
  limit = Number(limit);

  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isSafeInteger((page - 1) * limit)
  ) {
    throw createError("Invalid pagination parameters", 400);
  }

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
};

const getPaginationMeta = (page, limit, total) => {
  const totalPages = Math.ceil(total / limit);

  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };
};

const validateConnectionId = (connectionId) => {
  if (!mongoose.isObjectIdOrHexString(connectionId)) {
    throw createError("Invalid connection ID", 400);
  }
};

const parseExpectedUpdatedAt = (expectedUpdatedAt) => {
  if (
    typeof expectedUpdatedAt !== "string" ||
    Number.isNaN(Date.parse(expectedUpdatedAt))
  ) {
    throw createError("Valid expectedUpdatedAt is required", 400);
  }

  return new Date(expectedUpdatedAt);
};

const getConnectionUserFilter = (userId) => ({
  $or: [{ requester: userId }, { recipient: userId }],
});

// ==================== Professional Profile Helpers ====================

const NETWORK_PROFILE_FIELDS = {
  _id: 0,
  user: 1,
  headline: 1,
  profileImageUrl: 1,
  location: 1,
  skills: 1,
  openToWork: 1,
  "experience.designation": 1,
  "experience.companyName": 1,
  "experience.isCurrentlyWorking": 1,
  "experience.startDate": 1,
};

const formatNetworkProfile = (profile) => {
  if (!profile) {
    return null;
  }

  const currentExperience = (profile.experience || [])
    .filter((item) => item.isCurrentlyWorking)
    .sort((a, b) => new Date(b.startDate) - new Date(a.startDate))[0];

  return {
    headline: profile.headline,
    profileImageUrl: profile.profileImageUrl || "",
    location: profile.location,
    skills: profile.skills || [],
    openToWork: profile.openToWork || false,
    currentExperience: currentExperience
      ? {
          designation: currentExperience.designation,
          companyName: currentExperience.companyName,
        }
      : null,
  };
};

const getNetworkProfiles = async (userIds = []) => {
  const validUserIds = [...new Set(userIds.filter(Boolean).map(String))];

  if (!validUserIds.length) {
    return new Map();
  }

  const profiles = await ProfessionalProfile.find({
    user: { $in: validUserIds },
    isPublic: true,
  })
    .select(NETWORK_PROFILE_FIELDS)
    .lean();

  return new Map(
    profiles.map((profile) => [
      String(profile.user),
      formatNetworkProfile(profile),
    ]),
  );
};

const attachNetworkProfile = (user, profileMap) => {
  if (!user) {
    return null;
  }

  return {
    ...user,
    profile: profileMap.get(String(user._id)) || null,
  };
};

// ==================== Send Connection Request ====================

const sendConnectionRequest = async (requesterId, recipientId) => {
  // 1. Validate IDs
  if (
    !mongoose.isObjectIdOrHexString(requesterId) ||
    !mongoose.isObjectIdOrHexString(recipientId)
  ) {
    throw createError("Invalid user ID", 400);
  }

  requesterId = new mongoose.Types.ObjectId(requesterId);
  recipientId = new mongoose.Types.ObjectId(recipientId);

  // 2. Prevent self-connection
  if (requesterId.equals(recipientId)) {
    throw createError("You cannot send a connection request to yourself", 400);
  }

  // 3. Verify recipient
  const recipient = await User.findOne({
    _id: recipientId,
    role: { $in: ["developer", "employer"] },
  })
    .select("_id")
    .lean();

  if (!recipient) {
    throw createError("Recipient not found", 404);
  }

  const isBlocked = await isBlockedBetweenUsers(requesterId, recipientId);

  if (isBlocked) {
    throw createError("Connection request is not allowed", 403);
  }

  // 4. Generate unique connection key
  const connectionKey = generateConnectionKey(requesterId, recipientId);

  // 5. Check existing connection
  const existingConnection = await Connection.findOne({
    connectionKey,
  }).lean();

  if (existingConnection) {
    if (existingConnection.status === CONNECTION_STATUS.ACCEPTED) {
      throw createError("You are already connected with this user", 409);
    }

    if (existingConnection.status === CONNECTION_STATUS.PENDING) {
      const isRequester = requesterId.equals(existingConnection.requester);

      throw createError(
        isRequester
          ? "Connection request already sent"
          : "You already have a pending request from this user",
        409,
      );
    }

    // 6. Reactivate existing connection
    const updatedConnection = await Connection.findOneAndUpdate(
      {
        _id: existingConnection._id,
        updatedAt: existingConnection.updatedAt,
        status: {
          $in: [
            CONNECTION_STATUS.REJECTED,
            CONNECTION_STATUS.WITHDRAWN,
            CONNECTION_STATUS.REMOVED,
          ],
        },
      },
      {
        $set: {
          requester: requesterId,
          recipient: recipientId,
          status: CONNECTION_STATUS.PENDING,
          requestedAt: new Date(),
          respondedAt: null,
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    );

    if (!updatedConnection) {
      throw createError("Connection status has changed. Please try again", 409);
    }

    return updatedConnection;
  }

  // 7. Create new connection request
  try {
    return await Connection.create({
      requester: requesterId,
      recipient: recipientId,
      connectionKey,
      status: CONNECTION_STATUS.PENDING,
      requestedAt: new Date(),
    });
  } catch (error) {
    // Handle concurrent duplicate requests
    if (error.code === 11000) {
      throw createError("A connection request already exists", 409);
    }

    throw error;
  }
};

// ==================== Get Connection Requests ====================

const getConnectionRequests = async (userId, direction, options = {}) => {
  const { page, limit, skip } = getPaginationOptions(options);

  const isReceived = direction === "received";

  const blockedUserIds = await getBlockedUserIds(userId);

  const filter = {
    [isReceived ? "recipient" : "requester"]: userId,

    [isReceived ? "requester" : "recipient"]: {
      $nin: blockedUserIds,
    },

    status: CONNECTION_STATUS.PENDING,
  };

  const [requests, total] = await Promise.all([
    Connection.find(filter)
      .populate({
        path: isReceived ? "requester" : "recipient",
        select: "name role",
      })
      .sort({ updatedAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    Connection.countDocuments(filter),
  ]);

  const userField = isReceived ? "requester" : "recipient";

  const profileMap = await getNetworkProfiles(
    requests.map((request) => request[userField]?._id),
  );

  const data = requests.map((request) => ({
    ...request,

    [userField]: attachNetworkProfile(request[userField], profileMap),
  }));

  return {
    requests: data,
    pagination: getPaginationMeta(page, limit, total),
  };
};

// ==================== Received Requests ====================

const getReceivedConnectionRequests = (userId, options) => {
  return getConnectionRequests(userId, "received", options);
};

// ==================== Sent Requests ====================

const getSentConnectionRequests = (userId, options) => {
  return getConnectionRequests(userId, "sent", options);
};

// ==================== Update Request Status ====================

const updateConnectionRequestStatus = async (
  userId,
  connectionId,
  status,
  expectedUpdatedAt,
) => {
  validateConnectionId(connectionId);

  const updatedAt = parseExpectedUpdatedAt(expectedUpdatedAt);

  // 1. Allowed status transitions
  const allowedStatuses = [
    CONNECTION_STATUS.ACCEPTED,
    CONNECTION_STATUS.REJECTED,
    CONNECTION_STATUS.WITHDRAWN,
  ];

  if (!allowedStatuses.includes(status)) {
    throw createError("Invalid connection status", 400);
  }

  // 2. Determine authorized user
  const authorizedField =
    status === CONNECTION_STATUS.WITHDRAWN ? "requester" : "recipient";

  // 3. Check block status before accepting request
  if (status === CONNECTION_STATUS.ACCEPTED) {
    const pendingConnection = await Connection.findOne({
      _id: connectionId,
      recipient: userId,
      status: CONNECTION_STATUS.PENDING,
      updatedAt,
    })
      .select("requester")
      .lean();

    if (
      pendingConnection &&
      (await isBlockedBetweenUsers(userId, pendingConnection.requester))
    ) {
      throw createError("Connection action is not allowed", 403);
    }
  }

  // 4. Atomically update connection request
  const connection = await Connection.findOneAndUpdate(
    {
      _id: connectionId,
      [authorizedField]: userId,
      status: CONNECTION_STATUS.PENDING,
      updatedAt,
    },
    {
      $set: {
        status,
        respondedAt: new Date(),
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  );

  if (connection) {
    return connection;
  }

  // 5. Identify update failure
  const existingConnection = await Connection.findOne({
    _id: connectionId,
    ...getConnectionUserFilter(userId),
  }).lean();

  if (!existingConnection) {
    throw createError("Connection request not found", 404);
  }

  if (String(existingConnection[authorizedField]) !== String(userId)) {
    throw createError("You are not authorized to perform this action", 403);
  }

  throw createError(
    "Connection request has changed. Please refresh and try again",
    409,
  );
};

// ==================== Get My Connections ====================

const getMyConnections = async (userId, options = {}) => {
  const { page, limit, skip } = getPaginationOptions(options);

  const blockedUserIds = await getBlockedUserIds(userId);

  const filter = {
    status: CONNECTION_STATUS.ACCEPTED,
    ...getConnectionUserFilter(userId),

    requester: { $nin: blockedUserIds },
    recipient: { $nin: blockedUserIds },
  };

  const [connections, total] = await Promise.all([
    Connection.find(filter)
      .populate("requester", "name role")
      .populate("recipient", "name role")
      .sort({ updatedAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    Connection.countDocuments(filter),
  ]);

  const getOtherUser = (connection) => {
    const isRequester = String(connection.requester?._id) === String(userId);

    return isRequester ? connection.recipient : connection.requester;
  };

  const profileMap = await getNetworkProfiles(
    connections.map((connection) => getOtherUser(connection)?._id),
  );

  const data = connections.map((connection) => ({
    _id: connection._id,

    user: attachNetworkProfile(getOtherUser(connection), profileMap),

    status: connection.status,
    connectedAt: connection.respondedAt,
    updatedAt: connection.updatedAt,
  }));

  return {
    connections: data,
    pagination: getPaginationMeta(page, limit, total),
  };
};

// ==================== Remove Connection ====================

const removeConnection = async (userId, connectionId, expectedUpdatedAt) => {
  validateConnectionId(connectionId);

  const updatedAt = parseExpectedUpdatedAt(expectedUpdatedAt);

  const userFilter = {
    _id: connectionId,
    ...getConnectionUserFilter(userId),
  };

  const connection = await Connection.findOneAndUpdate(
    {
      ...userFilter,
      status: CONNECTION_STATUS.ACCEPTED,
      updatedAt,
    },
    {
      $set: {
        status: CONNECTION_STATUS.REMOVED,
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  );

  if (connection) {
    return connection;
  }

  const existingConnection = await Connection.findOne(userFilter).lean();

  if (!existingConnection) {
    throw createError("Connection not found", 404);
  }

  throw createError(
    "Connection status has changed. Please refresh and try again",
    409,
  );
};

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

// ==================== Exports ====================

module.exports = {
  sendConnectionRequest,
  getReceivedConnectionRequests,
  getSentConnectionRequests,
  updateConnectionRequestStatus,
  getMyConnections,
  removeConnection,
  discoverPeople,
  getMutualConnections,
  blockUser,
  unblockUser,
  getBlockedUsers,
  isBlockedBetweenUsers,
  getBlockedUserIds,
};
