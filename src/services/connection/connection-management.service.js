const Connection = require("../../models/connection.model");
const { CONNECTION_STATUS } = require("../../constants/connection.constants");

const {
  createError,
  getPaginationOptions,
  getPaginationMeta,
  validateConnectionId,
  parseExpectedUpdatedAt,
  getConnectionUserFilter,
} = require("./connection.helpers");

const { getBlockedUserIds } = require("./blocked-user.service");

const {
  getNetworkProfiles,
  attachNetworkProfile,
} = require("./network-profile.service");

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

module.exports = {
  getMyConnections,
  removeConnection,
};
