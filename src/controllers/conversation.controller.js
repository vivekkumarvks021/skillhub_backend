const {
  createOrGetDirectConversation,
  createGroupConversation,
  updateGroupInformation,
  getGroupMembers,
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

const createGroupConversationController = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const { name, description, memberIds } = req.body || {};

    const conversation = await createGroupConversation(userId, {
      name,
      description,
      memberIds,
    });

    return res.status(201).json({
      success: true,
      message: "Group conversation created successfully",
      data: conversation,
    });
  } catch (error) {
    next(error);
  }
};

const updateGroupInformationController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;
    const { name, description } = req.body || {};

    const conversation = await updateGroupInformation(userId, id, {
      name,
      description,
    });

    return res.status(200).json({
      success: true,
      message: "Group information updated successfully",
      data: conversation,
    });
  } catch (error) {
    next(error);
  }
};

const getGroupMembersController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    const result = await getGroupMembers(userId, id);

    return res.status(200).json({
      success: true,
      message: "Group members fetched successfully",
      data: result.members,
      total: result.total,
      myRole: result.myRole,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createDirectConversationController,
  createGroupConversationController,
  updateGroupInformationController,
  getGroupMembersController,
};
