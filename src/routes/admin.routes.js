const express = require("express");
const requireAuth = require("../middlewares/auth.middleware");
const {
  validateCreateProduct,
} = require("../middlewares/validateCreateProduct");
const productController = require("../controllers/product.controller");
const allowRoles = require("../middlewares/role.middleware");
const adminController = require("../controllers/admin.controller");
const categoryController = require("../controllers/category.controller");
const {
  validateUpdateProduct,
} = require("../middlewares/validateUpdateProduct");
const {
  validateEmployerListQuery,
  validateEmployerVerification,
} = require("../validators/employer.validator");
const {
  listEmployers,
  updateEmployerVerification,
} = require("../controllers/admin.controller");

const router = express.Router();

router.use(requireAuth);
router.use(allowRoles("admin"));

router.post("/categories", categoryController.createCategory);
router.get("/categories", categoryController.listCategories);

router.get("/users", adminController.listUsers);

router.post(
  "/products",
  validateCreateProduct,
  productController.createProduct,
);

router.get("/products", productController.listProducts);

// Router-level requireAuth aur allowRoles("admin") ke neeche:
router.patch(
  "/products/:id",
  validateUpdateProduct,
  productController.updateProduct,
);

router.get("/access-check", (req, res) => {
  return res.status(200).json({
    success: true,
    message: "Admin access granted",
  });
});

router.get("/analytics/summary", adminController.getAnalyticsSummary);
router.get("/analytics/order-trend", adminController.getOrderTrend);
router.get("/analytics/top-products", adminController.getTopProducts);

router.get(
  "/employers",
  validateEmployerListQuery,
  adminController.listEmployers,
);

router.patch(
  "/employers/:employerId/verification",
  validateEmployerVerification,
  updateEmployerVerification,
);

module.exports = router;
