const express = require("express");

const {
  registerEmployer,
  getEmployerProfile,
} = require("../controllers/employer.controller");
const {
  requireVerifiedEmployer,
} = require("../middlewares/employer.middleware");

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

router.get(
  "/verify-access",
  requireAuth,
  allowRoles("employer"),
  requireVerifiedEmployer,
  (req, res) => {
    return res.status(200).json({
      success: true,
      message: "Employer recruitment access granted",
      data: req.employer,
    });
  },
);

module.exports = router;
