const { sendMessage } = require("../services/message.service");

// ==================== Send Message Controller ====================

const sendMessageController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    const result = await sendMessage(userId, id, req.body);

    return res.status(result.created ? 201 : 200).json({
      success: true,

      message: result.created
        ? "Message sent successfully"
        : "Message already exists",

      data: result.message,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  sendMessageController,
};
