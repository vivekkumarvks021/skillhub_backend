const express = require("express");
const marketplaceController = require("../controllers/marketplace.controller");
const categoryController = require("../controllers/category.controller");
const requireAuth = require("../middlewares/auth.middleware");
const allowRoles = require("../middlewares/role.middleware");

// Yahan existing admin.routes.js se requireAuth aur allowRoles imports add karo.

const router = express.Router();

router.use(requireAuth, allowRoles("developer"));

router.get("/products", marketplaceController.listProducts);
router.get("/categories", categoryController.listCategories);
router.get("/products/:productId", marketplaceController.getProduct);

module.exports = router;
