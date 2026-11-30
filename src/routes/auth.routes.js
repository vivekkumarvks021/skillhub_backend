const express = require("express");
const authController = require("../controllers/auth.controller");
const validate = require("../middlewares/validate.middleware");
const { signupSchema, loginSchema } = require("../validators/auth.validator");
const requireAuth = require("../middlewares/auth.middleware");

const router = express.Router();

router.post("/signup", validate(signupSchema), authController.signup);
router.post("/login", validate(loginSchema), authController.login);
router.get("/me", requireAuth, authController.getMe);
router.post("/logout", authController.logout);

module.exports = router;
