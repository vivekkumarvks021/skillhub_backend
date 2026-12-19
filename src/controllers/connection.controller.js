const { CONNECTION_STATUS } = require("../constants/connection.constants");
const {
  sendConnectionRequest,
  getReceivedConnectionRequests,
  getSentConnectionRequests,
  getMutualConnections,
  blockUser,
  unblockUser,
  getBlockedUsers,
} = require("../services/connection.service");

const sendConnectionRequestController = async (req, res, next) => {
  try {
    const requesterId = req.user._id;
    const { recipientId } = req.body;

    const connection = await sendConnectionRequest(requesterId, recipientId);

    return res.status(200).json({
      success: true,
      message: "Connection request sent successfully",
      data: connection,
    });
  } catch (error) {
    next(error);
  }
};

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

const acceptConnectionRequestController = createConnectionActionController(
  CONNECTION_STATUS.ACCEPTED,
  "Connection request accepted successfully",
);

const rejectConnectionRequestController = createConnectionActionController(
  CONNECTION_STATUS.REJECTED,
  "Connection request rejected successfully",
);

const withdrawConnectionRequestController = createConnectionActionController(
  CONNECTION_STATUS.WITHDRAWN,
  "Connection request withdrawn successfully",
);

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

const blockUserController = async (req, res, next) => {
  try {
    const { userId } = req.body || {};

    const result = await blockUser(req.user._id, userId);

    return res.status(200).json({
      success: true,
      message: "User blocked successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const unblockUserController = async (req, res, next) => {
  try {
    const { userId } = req.params;

    const result = await unblockUser(req.user._id, userId);

    return res.status(200).json({
      success: true,
      message: "User unblocked successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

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
};
