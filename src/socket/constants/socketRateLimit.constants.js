const SECOND = 1000;
const MINUTE = 60 * SECOND;

// ==================== Global Rate Limit ====================

const SOCKET_GLOBAL_RATE_LIMIT = Object.freeze({
  maxRequests: 120,
  windowMs: 10 * SECOND,
});

// ==================== Default Rate Limit ====================

const SOCKET_DEFAULT_RATE_LIMIT = Object.freeze({
  maxRequests: 30,
  windowMs: MINUTE,
});

// ==================== Event Specific Rate Limits ====================

const SOCKET_EVENT_RATE_LIMITS = Object.freeze({
  // Conversation events
  "conversation:join": Object.freeze({
    maxRequests: 60,
    windowMs: MINUTE,
  }),

  "conversation:leave": Object.freeze({
    maxRequests: 60,
    windowMs: MINUTE,
  }),

  // Message events
  "message:send": Object.freeze({
    maxRequests: 60,
    windowMs: MINUTE,
  }),

  "message:edit": Object.freeze({
    maxRequests: 30,
    windowMs: MINUTE,
  }),

  "message:delete": Object.freeze({
    maxRequests: 30,
    windowMs: MINUTE,
  }),

  // Receipt events
  "receipt:update": Object.freeze({
    maxRequests: 120,
    windowMs: MINUTE,
  }),

  "conversation:read": Object.freeze({
    maxRequests: 60,
    windowMs: MINUTE,
  }),

  // Typing events
  "typing:start": Object.freeze({
    maxRequests: 120,
    windowMs: MINUTE,
  }),

  "typing:stop": Object.freeze({
    maxRequests: 120,
    windowMs: MINUTE,
  }),

  // Presence events
  "presence:get": Object.freeze({
    maxRequests: 30,
    windowMs: MINUTE,
  }),
});

// ==================== Cleanup Configuration ====================

const SOCKET_RATE_LIMIT_CLEANUP_INTERVAL = MINUTE;

// ==================== Exports ====================

module.exports = {
  SOCKET_GLOBAL_RATE_LIMIT,
  SOCKET_DEFAULT_RATE_LIMIT,
  SOCKET_EVENT_RATE_LIMITS,
  SOCKET_RATE_LIMIT_CLEANUP_INTERVAL,
};
