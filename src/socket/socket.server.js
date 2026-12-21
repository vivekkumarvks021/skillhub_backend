const { Server } = require("socket.io");
const cookieParser = require("cookie-parser");

const socketAuthMiddleware = require("./middlewares/socketAuth.middleware");

const {
  registerSocketRateLimitMiddleware,
} = require("./middlewares/socketRateLimit.middleware");

const { getUserRoom, getSessionRoom } = require("./utils/socketRooms.utils");

const {
  validateSocketSession,
  validateSocketSessionRevocation,
  registerSocketSessionExpiry,
} = require("./utils/socketSession.utils");

const {
  registerConversationHandlers,
} = require("./handlers/conversation.handler");

const { registerMessageHandlers } = require("./handlers/message.handler");

const { registerReceiptHandlers } = require("./handlers/receipt.handler");

const { registerTypingHandlers } = require("./handlers/typing.handler");

const { registerPresenceHandlers } = require("./handlers/presence.handler");

let io = null;

// ==================== Initialize Socket Server ====================

const initializeSocketServer = (httpServer) => {
  // Prevent duplicate initialization
  if (io) {
    return io;
  }

  const frontendOrigin = process.env.FRONTEND_URL || "http://localhost:5173";

  // 1. Create Socket.IO server
  io = new Server(httpServer, {
    cors: {
      origin: frontendOrigin,
      methods: ["GET", "POST"],
      credentials: true,
    },

    allowRequest: (req, callback) => {
      const origin = req.headers.origin;

      callback(null, !origin || origin === frontendOrigin);
    },
  });

  // 2. Parse cookies
  io.engine.use(cookieParser());

  // 3. Authenticate socket connections
  io.use(socketAuthMiddleware);

  // ==================== Connection Handler ====================

  io.on("connection", async (socket) => {
    const user = socket.data.user;

    // Handle disconnection
    socket.on("disconnect", (reason) => {
      console.log("Socket disconnected:", {
        socketId: socket.id,
        userId: user._id,
        reason,
      });
    });

    try {
      // 4. Validate socket session
      validateSocketSession(socket);

      // 5. Register session expiry
      registerSocketSessionExpiry(socket);

      // 6. Generate personal user room
      const userRoom = getUserRoom(user._id);

      // 7. Generate session-specific room
      const sessionRoom = getSessionRoom(socket.data.sessionId);

      // 8. Join session-specific room
      await socket.join(sessionRoom);

      // 9. Verify persistent session revocation
      await validateSocketSessionRevocation(socket);

      // 10. Recheck session
      validateSocketSession(socket);

      // 11. Join personal user room
      await socket.join(userRoom);

      // 12. Recheck session
      validateSocketSession(socket);

      // 13. Register socket rate limit middleware
      registerSocketRateLimitMiddleware(socket);

      // 14. Register conversation handlers
      registerConversationHandlers(socket);

      // 15. Register message handlers
      registerMessageHandlers(io, socket);

      // 16. Register receipt handlers
      registerReceiptHandlers(io, socket);

      // 17. Register typing handlers
      registerTypingHandlers(io, socket);

      // 18. Register presence handlers
      registerPresenceHandlers(io, socket);

      // 19. Notify client that socket is ready
      socket.emit("session:ready", {
        userId: user._id,
      });

      //   console.log("Socket connected:", {
      //     socketId: socket.id,
      //     userId: user._id,
      //     role: user.role,
      //     room: userRoom,
      //   });
    } catch (error) {
      console.error("Unable to initialize socket:", error.message);

      socket.disconnect(true);
    }
  });

  console.log("Socket.IO initialized successfully");

  return io;
};

// ==================== Get Socket Instance ====================

const getIO = () => {
  if (!io) {
    throw new Error("Socket.IO has not been initialized");
  }

  return io;
};

module.exports = {
  initializeSocketServer,
  getIO,
};
