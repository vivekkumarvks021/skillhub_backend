const express = require("express");
const requireAuth = require("../middlewares/auth.middleware");
const allowRoles = require("../middlewares/role.middleware");

const router = express.Router();

router.use(requireAuth);
router.use(allowRoles("admin"));

router.get("/access-check", (req, res) => {
  return res.status(200).json({
    success: true,
    message: "Admin access granted",
  });
});

module.exports = router;
