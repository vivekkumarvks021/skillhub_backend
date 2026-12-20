const mongoose = require("mongoose");

const {
  markUserOnline,
  markUserOffline,
} = require("../utils/presenceState.utils");

const {
  publishPresenceUpdate,
  getPresenceSnapshot,
} = require("../events/presence.events");

const { validateSocketSession } = require("../utils/socketSession.utils");

const MAX_PRESENCE_USERS = 100;

// ==================== Helpers ====================

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;

  return error;
};

// ==================== Validate Payload ====================

const validatePresencePayload = (payload) => {
  const { userIds } = payload || {};

  if (!Array.isArray(userIds)) {
    throw createError("userIds must be an array", 400);
  }

  if (userIds.length > MAX_PRESENCE_USERS) {
    throw createError(`Maximum ${MAX_PRESENCE_USERS} users are allowed`, 400);
  }

  const hasInvalidId = userIds.some(
    (userId) =>
      typeof userId !== "string" || !mongoose.isObjectIdOrHexString(userId),
  );

  if (hasInvalidId) {
    throw createError("Invalid user ID", 400);
  }

  // Normalize IDs and remove duplicates
  return [...new Set(userIds.map((id) => id.toLowerCase()))];
};

// ==================== Register Presence Handlers ====================

const registerPresenceHandlers = (io, socket) => {
  // 1. Validate authenticated socket session
  validateSocketSession(socket);

  const userId = String(socket.data.user._id);

  // ==================== Disconnect ====================

  socket.once("disconnect", () => {
    const presence = markUserOffline(socket.id);

    if (presence?.changed) {
      void publishPresenceUpdate(io, presence);
    }
  });

  // ==================== Get Presence ====================

  socket.on("presence:get", async (payload, acknowledge) => {
    if (typeof acknowledge !== "function") {
      return;
    }

    try {
      // 1. Validate session
      validateSocketSession(socket);

      // 2. Validate requested user IDs
      const userIds = validatePresencePayload(payload);

      // 3. Fetch authorized presence status
      const presence = await getPresenceSnapshot(userId, userIds);

      // 4. Revalidate session
      validateSocketSession(socket);

      // 5. Return acknowledgement
      acknowledge({
        success: true,
        statusCode: 200,
        message: "Presence fetched successfully",
        data: presence,
      });
    } catch (error) {
      if (!error.statusCode || error.statusCode >= 500) {
        console.error("Failed to fetch presence:", error.message);
      }

      acknowledge({
        success: false,
        statusCode: error.statusCode || 500,
        message:
          error.statusCode && error.statusCode < 500
            ? error.message
            : "Failed to fetch presence",
      });
    }
  });

  // ==================== Mark User Online ====================

  const presence = markUserOnline(userId, socket.id);

  if (presence.changed) {
    void publishPresenceUpdate(io, presence);
  }
};

module.exports = {
  registerPresenceHandlers,
};
