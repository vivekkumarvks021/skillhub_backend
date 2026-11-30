const express = require("express");
const requireAuth = require("../middlewares/auth.middleware");
const allowRoles = require("../middlewares/role.middleware");
const adminController = require("../controllers/admin.controller");
const categoryController = require("../controllers/category.controller");

const router = express.Router();

router.use(requireAuth);
router.use(allowRoles("admin"));

router.post(
  "/categories",
  requireAuth,
  allowRoles("admin"),
  categoryController.createCategory,
);
router.get(
  "/categories",
  requireAuth,
  allowRoles("admin"),
  categoryController.listCategories,
);

router.get(
  "/users",
  requireAuth,
  allowRoles("admin"),
  adminController.listUsers,
);

router.get("/access-check", (req, res) => {
  return res.status(200).json({
    success: true,
    message: "Admin access granted",
  });
});

module.exports = router;
