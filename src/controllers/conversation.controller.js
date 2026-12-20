const {
  createOrGetDirectConversation,
} = require("../services/conversation.service");

const createDirectConversationController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { recipientId } = req.body || {};

    const result = await createOrGetDirectConversation(userId, recipientId);

    return res.status(result.created ? 201 : 200).json({
      success: true,

      message: result.created
        ? "Conversation created successfully"
        : "Conversation fetched successfully",

      data: result.conversation,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createDirectConversationController,
};
