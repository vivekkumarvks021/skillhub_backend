const CONVERSATION_TYPE = Object.freeze({
  DIRECT: "direct",
  GROUP: "group",
});

const CONVERSATION_MEMBER_ROLE = Object.freeze({
  OWNER: "owner",
  ADMIN: "admin",
  MEMBER: "member",
});

const CHAT_LIMITS = Object.freeze({
  MIN_GROUP_MEMBERS: 3,
  MAX_GROUP_MEMBERS: 50,
  MAX_GROUP_NAME_LENGTH: 100,
  MAX_GROUP_DESCRIPTION_LENGTH: 500,
  MAX_MESSAGE_LENGTH: 4000,
});

const MESSAGE_RECEIPT_STATUS = Object.freeze({
  SENT: "sent",
  DELIVERED: "delivered",
  READ: "read",
});

const MESSAGE_ATTACHMENT_STATUS = Object.freeze({
  PENDING: "pending",
  READY: "ready",
  ATTACHED: "attached",
  FAILED: "failed",
});

const CHAT_ATTACHMENT_LIMITS = Object.freeze({
  MAX_FILES_PER_MESSAGE: 5,
  MAX_FILE_SIZE_BYTES: 10 * 1024 * 1024,
  UPLOAD_EXPIRY_MS: 60 * 60 * 1000,

  ALLOWED_MIME_TYPES: Object.freeze([
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
  ]),
});

module.exports = {
  CONVERSATION_TYPE,
  CONVERSATION_MEMBER_ROLE,
  CHAT_LIMITS,
  MESSAGE_RECEIPT_STATUS,
  MESSAGE_ATTACHMENT_STATUS,
  CHAT_ATTACHMENT_LIMITS,
};
