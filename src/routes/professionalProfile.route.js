const express = require("express");

const requireAuth = require("../middlewares/auth.middleware");

const controller = require("../controllers/professionalProfile.controller");

const validator = require("../validators/professionalProfile.validator");
const allowRoles = require("../middlewares/role.middleware");

const router = express.Router();

// Authentication and role-based authorization
router.use(requireAuth, allowRoles("developer", "employer"));

// Create professional profile
router.post("/", validator.validateCreateProfile, controller.createProfile);

// Get own professional profile
router.get("/me", controller.getMyProfile);

// Update own professional profile
router.patch("/me", validator.validateUpdateProfile, controller.updateProfile);

// =============================
// Experience Routes
// =============================

router.post(
  "/experience",
  validator.validateCreateExperience,
  controller.addExperience,
);

router.patch(
  "/experience/:id",
  validator.validateSubdocumentId,
  validator.validateUpdateExperience,
  controller.updateExperience,
);

router.delete(
  "/experience/:id",
  validator.validateSubdocumentId,
  controller.deleteExperience,
);

// =============================
// Education Routes
// =============================

router.post(
  "/education",
  validator.validateCreateEducation,
  controller.addEducation,
);

router.patch(
  "/education/:id",
  validator.validateSubdocumentId,
  validator.validateUpdateEducation,
  controller.updateEducation,
);

router.delete(
  "/education/:id",
  validator.validateSubdocumentId,
  controller.deleteEducation,
);

// =============================
// Skills Routes
// =============================

router.put("/skills", validator.validateUpdateSkills, controller.updateSkills);

// =============================
// Public Profile Route
// =============================

router.get("/:userId", validator.validateUserId, controller.getPublicProfile);

module.exports = router;
