// Public entry point: keep existing controller and future message service imports.
const {
  createOrGetDirectConversation,
} = require("./conversation/direct-conversation.service");

const {
  validateDirectChatAccess,
  validateGroupInvitees,
  validateGroupAccess,
  withGroupMembershipTransaction,
  validateConversationAccess,
} = require("./conversation/conversation-access.service");

const {
  createGroupConversation,
  updateGroupInformation,
  deleteGroupConversation,
} = require("./conversation/group-conversation.service");

const {
  getGroupMembers,
  addGroupMembers,
  removeGroupMember,
  leaveGroup,
} = require("./conversation/group-membership.service");

const {
  updateGroupMemberRole,
  transferGroupOwnership,
} = require("./conversation/group-roles.service");

const {
  getMyConversations,
  getConversationDetails,
} = require("./conversation/conversation-query.service");

const {
  updateConversationSettings,
} = require("./conversation/conversation-settings.service");

module.exports = {
  createOrGetDirectConversation,
  validateDirectChatAccess,
  validateGroupInvitees,
  createGroupConversation,
  validateGroupAccess,
  updateGroupInformation,
  getGroupMembers,
  withGroupMembershipTransaction,
  addGroupMembers,
  removeGroupMember,
  updateGroupMemberRole,
  transferGroupOwnership,
  leaveGroup,
  getMyConversations,
  validateConversationAccess,
  getConversationDetails,
  updateConversationSettings,
  deleteGroupConversation,
};
