const express = require("express");
const orderController = require("../controllers/order.controller");
const requireAuth = require("../middlewares/auth.middleware");
const allowRoles = require("../middlewares/role.middleware");

const router = express.Router();

router.get(
  "/",
  requireAuth,
  allowRoles("developer", "admin"),
  orderController.listOrders,
);
router.use(requireAuth, allowRoles("developer"));
router.post("/", orderController.placeOrder);
router.post("/buy-now", orderController.placeBuyNowOrder);

module.exports = router;
