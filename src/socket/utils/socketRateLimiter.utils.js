const {
  SOCKET_GLOBAL_RATE_LIMIT,
  SOCKET_DEFAULT_RATE_LIMIT,
  SOCKET_EVENT_RATE_LIMITS,
  SOCKET_RATE_LIMIT_CLEANUP_INTERVAL,
} = require("../constants/socketRateLimit.constants");

// ==================== In-Memory Rate Limit Store ====================

// Map<userId, Map<bucketKey, { count, resetAt }>>
const rateLimitStore = new Map();

let cleanupTimer = null;

// ==================== Cleanup Expired Counters ====================

const cleanupExpiredRateLimits = () => {
  const now = Date.now();

  for (const [userId, buckets] of rateLimitStore) {
    for (const [bucketKey, bucket] of buckets) {
      if (bucket.resetAt <= now) {
        buckets.delete(bucketKey);
      }
    }

    // Remove user entry if all buckets have expired
    if (buckets.size === 0) {
      rateLimitStore.delete(userId);
    }
  }
};

// ==================== Start Cleanup Timer ====================

const startCleanupTimer = () => {
  if (cleanupTimer) {
    return;
  }

  cleanupTimer = setInterval(
    cleanupExpiredRateLimits,
    SOCKET_RATE_LIMIT_CLEANUP_INTERVAL,
  );

  // Timer should not prevent Node.js process from exiting
  cleanupTimer.unref();
};

// ==================== Get User Buckets ====================

const getUserBuckets = (userId) => {
  if (!rateLimitStore.has(userId)) {
    rateLimitStore.set(userId, new Map());
  }

  return rateLimitStore.get(userId);
};

// ==================== Get or Create Rate Limit Bucket ====================

const getRateLimitBucket = (buckets, bucketKey, config, now) => {
  let bucket = buckets.get(bucketKey);

  // Create new bucket if missing or expired
  if (!bucket || bucket.resetAt <= now) {
    bucket = {
      count: 0,
      resetAt: now + config.windowMs,
    };

    buckets.set(bucketKey, bucket);
  }

  return bucket;
};

// ==================== Get Event Rate Limit Config ====================

const getEventRateLimitConfig = (eventName) => {
  const hasSpecificLimit = Object.hasOwn(SOCKET_EVENT_RATE_LIMITS, eventName);

  if (hasSpecificLimit) {
    return {
      bucketKey: `event:${eventName}`,
      config: SOCKET_EVENT_RATE_LIMITS[eventName],
    };
  }

  // Unknown events share one default bucket
  return {
    bucketKey: "default",
    config: SOCKET_DEFAULT_RATE_LIMIT,
  };
};

// ==================== Consume Socket Rate Limit ====================

const consumeSocketRateLimit = (userId, eventName) => {
  if (!userId || typeof eventName !== "string") {
    throw new Error("Invalid rate limit parameters");
  }

  userId = String(userId).toLowerCase();

  const now = Date.now();

  // 1. Start cleanup job
  startCleanupTimer();

  // 2. Fetch user's shared buckets
  const buckets = getUserBuckets(userId);

  // 3. Fetch global bucket
  const globalBucket = getRateLimitBucket(
    buckets,
    "global",
    SOCKET_GLOBAL_RATE_LIMIT,
    now,
  );

  // 4. Check global rate limit
  if (globalBucket.count >= SOCKET_GLOBAL_RATE_LIMIT.maxRequests) {
    return {
      allowed: false,
      scope: "global",
      retryAfterMs: globalBucket.resetAt - now,
      remaining: 0,
    };
  }

  // Every incoming event consumes the global limit,
  // even if its specific event limit is exceeded
  globalBucket.count += 1;

  // 5. Fetch event configuration
  const { bucketKey, config } = getEventRateLimitConfig(eventName);

  // 6. Fetch event-specific bucket
  const eventBucket = getRateLimitBucket(buckets, bucketKey, config, now);

  // 7. Check event-specific rate limit
  if (eventBucket.count >= config.maxRequests) {
    const eventRetryAfterMs = eventBucket.resetAt - now;

    const globalRetryAfterMs =
      globalBucket.count >= SOCKET_GLOBAL_RATE_LIMIT.maxRequests
        ? globalBucket.resetAt - now
        : 0;

    return {
      allowed: false,
      scope: "event",
      retryAfterMs: Math.max(eventRetryAfterMs, globalRetryAfterMs),
      remaining: 0,
    };
  }

  // 8. Consume event-specific limit
  eventBucket.count += 1;

  // 9. Return successful result
  return {
    allowed: true,

    remaining: Math.min(
      SOCKET_GLOBAL_RATE_LIMIT.maxRequests - globalBucket.count,

      config.maxRequests - eventBucket.count,
    ),

    retryAfterMs: 0,
  };
};

// ==================== Exports ====================

module.exports = {
  consumeSocketRateLimit,
  cleanupExpiredRateLimits,
};
