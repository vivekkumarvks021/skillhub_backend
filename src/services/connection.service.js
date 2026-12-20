// Public entry point for the connection module.
// Keep existing controller and chat-service imports working.
const {
  sendConnectionRequest,
  getReceivedConnectionRequests,
  getSentConnectionRequests,
  updateConnectionRequestStatus,
} = require("./connection/connection-request.service");

const {
  getMyConnections,
  removeConnection,
} = require("./connection/connection-management.service");

const { discoverPeople } = require("./connection/people-discovery.service");
const {
  getMutualConnections,
} = require("./connection/mutual-connection.service");

const {
  blockUser,
  unblockUser,
  getBlockedUsers,
  isBlockedBetweenUsers,
  getBlockedUserIds,
} = require("./connection/blocked-user.service");

module.exports = {
  sendConnectionRequest,
  getReceivedConnectionRequests,
  getSentConnectionRequests,
  updateConnectionRequestStatus,
  getMyConnections,
  removeConnection,
  discoverPeople,
  getMutualConnections,
  blockUser,
  unblockUser,
  getBlockedUsers,
  isBlockedBetweenUsers,
  getBlockedUserIds,
};
