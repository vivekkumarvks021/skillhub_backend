const express = require("express");

const {
  sendConnectionRequestController,
} = require("../controllers/connection.controller");

const {
  validateConnectionRequest,
} = require("../validators/connection.validator");

const { requireAuth } = require("../middlewares/auth.middleware");
const allowRoles = require("../middlewares/role.middleware");

const router = express.Router();

router.use(requireAuth, allowRoles("developer", "employer"));

router.post(
  "/requests",
  validateConnectionRequest,
  sendConnectionRequestController,
);

module.exports = router;
