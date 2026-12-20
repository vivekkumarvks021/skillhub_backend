const express = require("express");

const {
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
} = require("../controllers/conversation.controller");

const requireAuth = require("../middlewares/auth.middleware");
const allowRoles = require("../middlewares/role.middleware");
const { sendMessageController } = require("../controllers/message.controller");

const router = express.Router();

router.use(requireAuth, allowRoles("developer", "employer"));

// Conversation creation
router.post("/conversations/direct", createDirectConversationController);

router.post("/conversations/group", createGroupConversationController);

// Group information
router.patch("/conversations/:id", updateGroupInformationController);

// Group member management
router.get("/conversations/:id/members", getGroupMembersController);

router.post("/conversations/:id/members", addGroupMembersController);

router.delete(
  "/conversations/:id/members/:memberId",
  removeGroupMemberController,
);

// Group role management
router.patch(
  "/conversations/:id/members/:memberId/role",
  updateGroupMemberRoleController,
);

// Ownership transfer
router.patch("/conversations/:id/owner", transferGroupOwnershipController);

// Leave group
router.post("/conversations/:id/leave", leaveGroupController);

router.get("/conversations/:id", getConversationDetailsController);

router.patch(
  "/conversations/:id/settings",
  updateConversationSettingsController,
);
router.delete("/conversations/:id", deleteGroupConversationController);

router.get("/conversations", getMyConversationsController);

router.post("/conversations/:id/messages", sendMessageController);

module.exports = router;
