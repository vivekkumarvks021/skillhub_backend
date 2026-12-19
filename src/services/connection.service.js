const mongoose = require("mongoose");
const Connection = require("../models/connection.model");
const User = require("../models/user.model");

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

  const filter = {
    [isReceived ? "recipient" : "requester"]: userId,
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

  return {
    requests,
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

  // Allowed status transitions
  const allowedStatuses = [
    CONNECTION_STATUS.ACCEPTED,
    CONNECTION_STATUS.REJECTED,
    CONNECTION_STATUS.WITHDRAWN,
  ];

  if (!allowedStatuses.includes(status)) {
    throw createError("Invalid connection status", 400);
  }

  // Determine authorized user
  const authorizedField =
    status === CONNECTION_STATUS.WITHDRAWN ? "requester" : "recipient";

  // Atomically update connection request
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

  // Identify update failure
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

  const filter = {
    status: CONNECTION_STATUS.ACCEPTED,
    ...getConnectionUserFilter(userId),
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

  const data = connections.map((connection) => {
    const isRequester = String(connection.requester?._id) === String(userId);

    return {
      _id: connection._id,

      user: isRequester ? connection.recipient : connection.requester,

      status: connection.status,
      connectedAt: connection.respondedAt,
      updatedAt: connection.updatedAt,
    };
  });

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

  // 1. Validate search
  if (typeof search !== "string" || search.length > 100) {
    throw createError("Invalid search parameter", 400);
  }

  // 2. Validate role
  const allowedRoles = ["developer", "employer"];

  if (role !== "" && !allowedRoles.includes(role)) {
    throw createError("Invalid role filter", 400);
  }

  // 3. Prepare user filter
  const filter = {
    _id: { $ne: userId },
    role: role || { $in: allowedRoles },
  };

  if (search.trim()) {
    const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    filter.name = {
      $regex: escapedSearch,
      $options: "i",
    };
  }

  // 4. Get paginated users
  const [users, total] = await Promise.all([
    User.find(filter)
      .select("_id name role")
      .sort({ name: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    User.countDocuments(filter),
  ]);

  const userIds = users.map((user) => user._id);

  // 5. Get active connections for current page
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

  // 6. Create connection lookup map
  const connectionMap = new Map();

  connections.forEach((connection) => {
    const isRequester = String(connection.requester) === String(userId);

    const otherUserId = isRequester
      ? connection.recipient
      : connection.requester;

    connectionMap.set(String(otherUserId), connection);
  });

  // 7. Attach relationship status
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

  const userIds = [userId, targetUserId];

  // 3. Find mutual connections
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

    // Exclude both selected users
    {
      $match: {
        connectedUser: { $nin: userIds },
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

  return {
    mutualConnections: result?.data || [],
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
};
