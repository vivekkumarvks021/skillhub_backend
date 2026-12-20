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

const { getIO } = require("../socket/socket.server");

const {
  CONVERSATION_EVENTS,
  publishConversationChange,
  publishMemberDeparture,
  publishConversationDeleted,
} = require("../socket/events/conversation.events");

const { getUserRoom } = require("../socket/utils/socketRooms.utils");

// ==================== Socket Event Helper ====================

const publishEventSafely = async (publisher, ...args) => {
  try {
    const io = getIO();

    await publisher(io, ...args);
  } catch (error) {
    console.error("Failed to publish conversation event:", error.message);
  }
};

// ==================== Create Direct Conversation ====================

const createDirectConversationController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { recipientId } = req.body || {};

    const result = await createOrGetDirectConversation(userId, recipientId);

    // Publish event only for newly created conversations
    if (result.created) {
      await publishEventSafely(
        publishConversationChange,
        result.conversation._id,
        CONVERSATION_EVENTS.CREATED,
      );
    }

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

// ==================== Create Group Conversation ====================

const createGroupConversationController = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const { name, description, memberIds } = req.body || {};

    const conversation = await createGroupConversation(userId, {
      name,
      description,
      memberIds,
    });

    // Notify all group members
    await publishEventSafely(
      publishConversationChange,
      conversation._id,
      CONVERSATION_EVENTS.CREATED,
    );

    return res.status(201).json({
      success: true,
      message: "Group conversation created successfully",
      data: conversation,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Update Group Information ====================

const updateGroupInformationController = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const { id } = req.params;
    const { name, description } = req.body || {};

    const conversation = await updateGroupInformation(userId, id, {
      name,
      description,
    });

    // Notify all active group members
    await publishEventSafely(
      publishConversationChange,
      conversation._id,
      CONVERSATION_EVENTS.UPDATED,
    );

    return res.status(200).json({
      success: true,
      message: "Group information updated successfully",
      data: conversation,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Get Group Members ====================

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

// ==================== Add Group Members ====================

const addGroupMembersController = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const { id } = req.params;
    const { memberIds } = req.body || {};

    const result = await addGroupMembers(userId, id, memberIds);

    // Notify existing and newly added members
    await publishEventSafely(
      publishConversationChange,
      result.conversationId,
      CONVERSATION_EVENTS.MEMBER_ADDED,
    );

    return res.status(200).json({
      success: true,
      message: "Group members added successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Remove Group Member ====================

const removeGroupMemberController = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const { id, memberId } = req.params;

    const result = await removeGroupMember(userId, id, memberId);

    // Revoke removed user's socket room access
    // and notify remaining group members
    await publishEventSafely(
      publishMemberDeparture,
      result,
      CONVERSATION_EVENTS.MEMBER_REMOVED,
    );

    return res.status(200).json({
      success: true,
      message: "Group member removed successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Update Group Member Role ====================

const updateGroupMemberRoleController = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const { id, memberId } = req.params;
    const { role } = req.body || {};

    const result = await updateGroupMemberRole(userId, id, memberId, role);

    // Notify group members about role change
    await publishEventSafely(
      publishConversationChange,
      result.conversation,
      CONVERSATION_EVENTS.ROLE_UPDATED,
    );

    return res.status(200).json({
      success: true,
      message: "Group member role updated successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Transfer Group Ownership ====================

const transferGroupOwnershipController = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const { id } = req.params;
    const { memberId } = req.body || {};

    const result = await transferGroupOwnership(userId, id, memberId);

    // Notify all active members
    await publishEventSafely(
      publishConversationChange,
      result.conversationId,
      CONVERSATION_EVENTS.OWNERSHIP_TRANSFERRED,
    );

    return res.status(200).json({
      success: true,
      message: "Group ownership transferred successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// ==================== Leave Group ====================

const leaveGroupController = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const { id } = req.params;

    const result = await leaveGroup(userId, id);

    // Revoke socket room access
    // and notify remaining members
    await publishEventSafely(
      publishMemberDeparture,
      result,
      CONVERSATION_EVENTS.MEMBER_LEFT,
    );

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

    // Notify only the logged-in user's devices
    await publishEventSafely((io) => {
      io.to(getUserRoom(userId)).emit(CONVERSATION_EVENTS.UPDATED, {
        conversationId: String(result.conversationId),
      });
    });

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
    // Separate internal event publishing data
    const { affectedUserIds, ...responseData } = result;

    // Revoke conversation room access
    // and notify previously active members
    await publishEventSafely(publishConversationDeleted, {
      ...responseData,
      affectedUserIds,
    });

    return res.status(200).json({
      success: true,
      message: "Group conversation deleted successfully",
      data: responseData,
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

// ==================== Exports ====================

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
