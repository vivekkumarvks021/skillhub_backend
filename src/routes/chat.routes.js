const express = require("express");

const {
  createDirectConversationController,
} = require("../controllers/conversation.controller");

const requireAuth = require("../middlewares/auth.middleware");

const allowRoles = require("../middlewares/role.middleware");

const router = express.Router();

router.use(requireAuth, allowRoles("developer", "employer"));

router.post("/conversations/direct", createDirectConversationController);

module.exports = router;
