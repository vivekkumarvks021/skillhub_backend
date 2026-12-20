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

module.exports = {
  CONVERSATION_TYPE,
  CONVERSATION_MEMBER_ROLE,
  CHAT_LIMITS,
};
