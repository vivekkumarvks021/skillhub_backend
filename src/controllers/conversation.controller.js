const {
  createOrGetDirectConversation,
  createGroupConversation,
  updateGroupInformation,
  getGroupMembers,
  addGroupMembers,
  removeGroupMember,
  updateGroupMemberRole,
  transferGroupOwnership,
  leaveGroup,
  getConversationDetails,
  updateConversationSettings,
  deleteGroupConversation,
  getMyConversations,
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

const addGroupMembersController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;
    const { memberIds } = req.body || {};

    const result = await addGroupMembers(userId, id, memberIds);

    return res.status(200).json({
      success: true,
      message: "Group members added successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const removeGroupMemberController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id, memberId } = req.params;

    const result = await removeGroupMember(userId, id, memberId);

    return res.status(200).json({
      success: true,
      message: "Group member removed successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const updateGroupMemberRoleController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id, memberId } = req.params;
    const { role } = req.body || {};

    const result = await updateGroupMemberRole(userId, id, memberId, role);

    return res.status(200).json({
      success: true,
      message: "Group member role updated successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const transferGroupOwnershipController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;
    const { memberId } = req.body || {};

    const result = await transferGroupOwnership(userId, id, memberId);

    return res.status(200).json({
      success: true,
      message: "Group ownership transferred successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const leaveGroupController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    const result = await leaveGroup(userId, id);

    return res.status(200).json({
      success: true,
      message: "Group left successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Get Conversation Details ====================

const getConversationDetailsController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    const conversation = await getConversationDetails(userId, id);

    return res.status(200).json({
      success: true,
      message: "Conversation details fetched successfully",
      data: conversation,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Update Conversation Settings ====================

const updateConversationSettingsController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    const result = await updateConversationSettings(userId, id, req.body);

    return res.status(200).json({
      success: true,
      message: "Conversation settings updated successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Delete Group Conversation ====================

const deleteGroupConversationController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    const result = await deleteGroupConversation(userId, id);

    return res.status(200).json({
      success: true,
      message: "Group conversation deleted successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Get My Conversations ====================

const getMyConversationsController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { page, limit, archived } = req.query;

    const result = await getMyConversations(userId, {
      page,
      limit,
      archived,
    });

    return res.status(200).json({
      success: true,
      message: "Conversations fetched successfully",
      data: result.conversations,
      pagination: result.pagination,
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
  addGroupMembersController,
  removeGroupMemberController,
  updateGroupMemberRoleController,
  transferGroupOwnershipController,
  leaveGroupController,
  getConversationDetailsController,
  updateConversationSettingsController,
  deleteGroupConversationController,
  getMyConversationsController,
};
