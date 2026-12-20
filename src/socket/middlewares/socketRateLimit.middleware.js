const { consumeSocketRateLimit } = require("../utils/socketRateLimiter.utils");

const {
  validateSocketSession,
  validateSocketSessionRevocation,
} = require("../utils/socketSession.utils");

// ==================== Get Acknowledgement Callback ====================

const getAcknowledgement = (args) => {
  const lastArgument = args[args.length - 1];

  return typeof lastArgument === "function" ? lastArgument : null;
};

// ==================== Register Socket Rate Limit Middleware ====================

const registerSocketRateLimitMiddleware = (socket) => {
  socket.use(async (packet, next) => {
    const [eventName, ...args] = packet;

    const acknowledge = getAcknowledgement(args);

    try {
      // 1. Validate authenticated socket session
      validateSocketSession(socket);

      const userId = socket.data.user._id;

      // 2. Check global and event-specific rate limits
      const result = consumeSocketRateLimit(userId, eventName);

      // 3. Reject event if rate limit exceeded
      if (!result.allowed) {
        if (acknowledge) {
          acknowledge({
            success: false,
            statusCode: 429,
            message: "Too many requests. Please try again later.",

            data: {
              event: eventName,
              scope: result.scope,
              retryAfterMs: result.retryAfterMs,
            },
          });
        }

        return;
      }

      // 4. Verify persistent session revocation
      await validateSocketSessionRevocation(socket);

      // 5. Verify session after async operation
      validateSocketSession(socket);
    } catch (error) {
      const statusCode = error.statusCode || 500;

      if (statusCode >= 500) {
        console.error("Socket event middleware error:", error.message);
      }

      if (acknowledge && socket.connected) {
        acknowledge({
          success: false,
          statusCode,

          message: statusCode < 500 ? error.message : "Something went wrong",
        });
      }

      // Reject event
      return;
    }

    // 6. Allow event handler execution
    next();
  });
};

// ==================== Exports ====================

module.exports = {
  registerSocketRateLimitMiddleware,
};
