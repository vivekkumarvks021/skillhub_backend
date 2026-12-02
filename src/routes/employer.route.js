const express = require("express");

const {
  registerEmployer,
  getEmployerProfile,
} = require("../controllers/employer.controller");

const {
  validateEmployerRegistration,
} = require("../validators/employer.validator");

const requireAuth = require("../middlewares/auth.middleware");
const allowRoles = require("../middlewares/role.middleware");

const router = express.Router();

// Public route
router.post("/register", validateEmployerRegistration, registerEmployer);

// Protected route
router.get("/profile", requireAuth, allowRoles("employer"), getEmployerProfile);

module.exports = router;
