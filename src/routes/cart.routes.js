const express = require("express");
const cartController = require("../controllers/cart.controller");
const requireAuth = require("../middlewares/auth.middleware");
const allowRoles = require("../middlewares/role.middleware");

const router = express.Router();

router.use(requireAuth, allowRoles("developer"));
router.get("/", cartController.getCart);
router.post("/items", cartController.addCartItem);
router.delete("/items/:itemId", cartController.removeCartItem);
router.patch("/items/:itemId", cartController.updateCartItemQuantity);

module.exports = router;
