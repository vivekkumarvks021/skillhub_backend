const mongoose = require("mongoose");
const Connection = require("../../models/connection.model");
const User = require("../../models/user.model");

const { CONNECTION_STATUS } = require("../../constants/connection.constants");
const { generateConnectionKey } = require("../../utils/connection.utils");

const {
  createError,
  getPaginationOptions,
  getPaginationMeta,
  validateConnectionId,
  parseExpectedUpdatedAt,
  getConnectionUserFilter,
} = require("./connection.helpers");

const {
  isBlockedBetweenUsers,
  getBlockedUserIds,
} = require("./blocked-user.service");

const {
  getNetworkProfiles,
  attachNetworkProfile,
} = require("./network-profile.service");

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

const getReceivedConnectionRequests = (userId, options) => {
  return getConnectionRequests(userId, "received", options);
};

const getSentConnectionRequests = (userId, options) => {
  return getConnectionRequests(userId, "sent", options);
};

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

module.exports = {
  sendConnectionRequest,
  getReceivedConnectionRequests,
  getSentConnectionRequests,
  updateConnectionRequestStatus,
};
