const express = require("express");
const profileController = require("../controllers/profile.controller");
const requireAuth = require("../middlewares/auth.middleware");

const router = express.Router();

router.patch("/me", requireAuth, profileController.updateMyProfile);

module.exports = router;
