const express = require("express");

const {
  registerEmployer,
  getEmployerProfile,
  updateEmployerProfile,
  resubmitEmployerProfile,
} = require("../controllers/employer.controller");
const {
  requireVerifiedEmployer,
} = require("../middlewares/employer.middleware");

const {
  validateEmployerRegistration,
  validateEmployerProfileUpdate,
} = require("../validators/employer.validator");

const requireAuth = require("../middlewares/auth.middleware");
const allowRoles = require("../middlewares/role.middleware");

const router = express.Router();

// Public route
router.post("/register", validateEmployerRegistration, registerEmployer);

router.use(requireAuth, allowRoles("employer"));

// Protected route
router.get("/profile", getEmployerProfile);

// Update employer profile
router.patch("/profile", validateEmployerProfileUpdate, updateEmployerProfile);

// Resubmit rejected employer profile
router.post("/resubmit", resubmitEmployerProfile);

router.get("/verify-access", requireVerifiedEmployer, (req, res) => {
  return res.status(200).json({
    success: true,
    message: "Employer recruitment access granted",
    data: req.employer,
  });
});

module.exports = router;
