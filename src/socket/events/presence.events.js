const Connection = require("../../models/connection.model");

const { CONNECTION_STATUS } = require("../../constants/connection.constants");

const { getBlockedUserIds } = require("../../services/connection.service");

const { getUserRoom } = require("../utils/socketRooms.utils");

const {
  isUserOnline,
  getUserPresence,
} = require("../utils/presenceState.utils");

// ==================== Event Version ====================

let lastVersion = 0;

const getNextVersion = () => {
  lastVersion = Math.max(Date.now(), lastVersion + 1);

  return lastVersion;
};

// ==================== Get Authorized Connections ====================

const getPresenceConnectionIds = async (userId, targetUserIds = null) => {
  userId = String(userId);

  if (targetUserIds !== null && targetUserIds.length === 0) {
    return [];
  }

  // 1. Prepare connection filter
  const requesterFilter = {
    requester: userId,
  };

  const recipientFilter = {
    recipient: userId,
  };

  // Restrict query to requested users when provided
  if (targetUserIds !== null) {
    requesterFilter.recipient = {
      $in: targetUserIds,
    };

    recipientFilter.requester = {
      $in: targetUserIds,
    };
  }

  // 2. Fetch accepted connections
  const connections = await Connection.find({
    status: CONNECTION_STATUS.ACCEPTED,

    $or: [requesterFilter, recipientFilter],
  })
    .select("requester recipient")
    .lean();

  // 3. Fetch blocked users in both directions
  const blockedUserIds = await getBlockedUserIds(userId);

  const blockedUserSet = new Set(blockedUserIds.map(String));

  // 4. Extract authorized connection IDs
  const connectionIds = connections.map((connection) => {
    const isRequester = String(connection.requester) === userId;

    return String(isRequester ? connection.recipient : connection.requester);
  });

  // 5. Exclude blocked users and duplicates
  return [...new Set(connectionIds)].filter(
    (id) => id !== userId && !blockedUserSet.has(id),
  );
};

// ==================== Publish Presence Update ====================

const publishPresenceUpdate = async (io, presence) => {
  if (!presence?.changed) {
    return;
  }

  const { userId, isOnline } = presence;

  const version = getNextVersion();

  try {
    // 1. Ignore outdated presence updates
    if (isUserOnline(userId) !== isOnline) {
      return;
    }

    // 2. Fetch authorized connections
    const connectionIds = await getPresenceConnectionIds(userId);

    if (!connectionIds.length) {
      return;
    }

    // 3. Recheck presence after async database operations
    if (isUserOnline(userId) !== isOnline) {
      return;
    }

    // 4. Generate personal rooms
    const rooms = connectionIds.map(getUserRoom);

    // 5. Broadcast presence update
    io.to(rooms).emit("presence:updated", {
      userId: String(userId),
      isOnline,
      version,
    });
  } catch (error) {
    console.error("Failed to publish presence update:", error.message);
  }
};

// ==================== Get Presence Snapshot ====================

const getPresenceSnapshot = async (userId, targetUserIds) => {
  const connectionIds = await getPresenceConnectionIds(userId, targetUserIds);

  const version = getNextVersion();

  return connectionIds.map((connectionId) => ({
    ...getUserPresence(connectionId),
    version,
  }));
};

module.exports = {
  publishPresenceUpdate,
  getPresenceSnapshot,
};
