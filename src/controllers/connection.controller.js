const { CONNECTION_STATUS } = require("../constants/connection.constants");

const {
  sendConnectionRequest,
  getReceivedConnectionRequests,
  getSentConnectionRequests,
  getMutualConnections,
  blockUser,
  unblockUser,
  getBlockedUsers,
  discoverPeople,
  updateConnectionRequestStatus,
  getMyConnections,
  removeConnection,
} = require("../services/connection.service");

const { getIO } = require("../socket/socket.server");

const {
  publishConnectionRelationshipUpdate,
} = require("../socket/events/connection.events");

// ==================== Helpers ====================

const getOtherConnectionUserId = (userId, connection) => {
  const isRequester = String(connection.requester) === String(userId);

  return isRequester ? connection.recipient : connection.requester;
};

const publishRelationshipUpdateSafely = async (userId, targetUserId) => {
  try {
    const io = getIO();

    await publishConnectionRelationshipUpdate(io, userId, targetUserId);
  } catch (error) {
    console.error("Failed to publish relationship update:", error.message);
  }
};

// ==================== Send Connection Request ====================

const sendConnectionRequestController = async (req, res, next) => {
  try {
    const requesterId = req.user._id;

    const { recipientId } = req.body;

    const connection = await sendConnectionRequest(requesterId, recipientId);

    // Notify both users
    await publishRelationshipUpdateSafely(requesterId, connection.recipient);

    return res.status(200).json({
      success: true,
      message: "Connection request sent successfully",
      data: connection,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Get Received Requests ====================

const getReceivedConnectionRequestsController = async (req, res, next) => {
  try {
    const { page, limit } = req.query;

    const result = await getReceivedConnectionRequests(req.user._id, {
      page,
      limit,
    });

    return res.status(200).json({
      success: true,
      message: "Received connection requests fetched successfully",
      data: result.requests,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Get Sent Requests ====================

const getSentConnectionRequestsController = async (req, res, next) => {
  try {
    const { page, limit } = req.query;

    const result = await getSentConnectionRequests(req.user._id, {
      page,
      limit,
    });

    return res.status(200).json({
      success: true,
      message: "Sent connection requests fetched successfully",
      data: result.requests,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Connection Action Controller ====================

const createConnectionActionController = (status, message) => {
  return async (req, res, next) => {
    try {
      const userId = req.user._id;

      const { id } = req.params;

      const { expectedUpdatedAt } = req.body || {};

      const connection = await updateConnectionRequestStatus(
        userId,
        id,
        status,
        expectedUpdatedAt,
      );

      // Identify other participant
      const targetUserId = getOtherConnectionUserId(userId, connection);

      // Notify both users about relationship change
      await publishRelationshipUpdateSafely(userId, targetUserId);

      return res.status(200).json({
        success: true,
        message,
        data: connection,
      });
    } catch (error) {
      next(error);
    }
  };
};

// ==================== Accept Connection Request ====================

const acceptConnectionRequestController = createConnectionActionController(
  CONNECTION_STATUS.ACCEPTED,
  "Connection request accepted successfully",
);

// ==================== Reject Connection Request ====================

const rejectConnectionRequestController = createConnectionActionController(
  CONNECTION_STATUS.REJECTED,
  "Connection request rejected successfully",
);

// ==================== Withdraw Connection Request ====================

const withdrawConnectionRequestController = createConnectionActionController(
  CONNECTION_STATUS.WITHDRAWN,
  "Connection request withdrawn successfully",
);

// ==================== Discover People ====================

const discoverPeopleController = async (req, res, next) => {
  try {
    const { page, limit, search, role } = req.query;

    const result = await discoverPeople(req.user._id, {
      page,
      limit,
      search,
      role,
    });

    return res.status(200).json({
      success: true,
      message: "People fetched successfully",
      data: result.people,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Get Mutual Connections ====================

const getMutualConnectionsController = async (req, res, next) => {
  try {
    const { userId } = req.params;

    const { page, limit } = req.query;

    const result = await getMutualConnections(req.user._id, userId, {
      page,
      limit,
    });

    return res.status(200).json({
      success: true,
      message: "Mutual connections fetched successfully",
      data: result.mutualConnections,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Block User ====================

const blockUserController = async (req, res, next) => {
  try {
    const currentUserId = req.user._id;

    const { userId: targetUserId } = req.body || {};

    const result = await blockUser(currentUserId, targetUserId);

    // Revoke direct chat room access
    // and notify affected users
    await publishRelationshipUpdateSafely(currentUserId, result.blockedUser);

    return res.status(200).json({
      success: true,
      message: "User blocked successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Unblock User ====================

const unblockUserController = async (req, res, next) => {
  try {
    const currentUserId = req.user._id;

    const { userId: targetUserId } = req.params;

    const result = await unblockUser(currentUserId, targetUserId);

    // Refresh relationship status on affected devices
    await publishRelationshipUpdateSafely(currentUserId, result.blockedUser);

    return res.status(200).json({
      success: true,
      message: "User unblocked successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Get Blocked Users ====================

const getBlockedUsersController = async (req, res, next) => {
  try {
    const { page, limit } = req.query;

    const result = await getBlockedUsers(req.user._id, {
      page,
      limit,
    });

    return res.status(200).json({
      success: true,
      message: "Blocked users fetched successfully",
      data: result.blockedUsers,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Get My Connections ====================

const getMyConnectionsController = async (req, res, next) => {
  try {
    const { page, limit } = req.query;

    const result = await getMyConnections(req.user._id, {
      page,
      limit,
    });

    return res.status(200).json({
      success: true,
      message: "Connections fetched successfully",
      data: result.connections,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Remove Connection ====================

const removeConnectionController = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const { id } = req.params;

    const { expectedUpdatedAt } = req.query;

    const connection = await removeConnection(userId, id, expectedUpdatedAt);

    // Identify other participant
    const targetUserId = getOtherConnectionUserId(userId, connection);

    // Revoke direct chat room access
    // and notify both users
    await publishRelationshipUpdateSafely(userId, targetUserId);

    return res.status(200).json({
      success: true,
      message: "Connection removed successfully",
      data: connection,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Exports ====================

module.exports = {
  sendConnectionRequestController,
  getReceivedConnectionRequestsController,
  getSentConnectionRequestsController,
  acceptConnectionRequestController,
  rejectConnectionRequestController,
  withdrawConnectionRequestController,
  discoverPeopleController,
  getMutualConnectionsController,
  blockUserController,
  unblockUserController,
  getBlockedUsersController,
  getMyConnectionsController,
  removeConnectionController,
};
