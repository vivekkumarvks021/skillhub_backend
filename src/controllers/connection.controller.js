const { sendConnectionRequest } = require("../services/connection.service");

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

module.exports = {
  sendConnectionRequestController,
};
