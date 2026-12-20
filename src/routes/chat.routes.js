const express = require("express");

const {
  createDirectConversationController,
  createGroupConversationController,
  updateGroupInformationController,
  getGroupMembersController,
} = require("../controllers/conversation.controller");

const requireAuth = require("../middlewares/auth.middleware");
const allowRoles = require("../middlewares/role.middleware");

const router = express.Router();

router.use(requireAuth, allowRoles("developer", "employer"));

router.post("/conversations/direct", createDirectConversationController);

router.post("/conversations/group", createGroupConversationController);

router.patch("/conversations/:id", updateGroupInformationController);

router.get("/conversations/:id/members", getGroupMembersController);

module.exports = router;
