const express = require("express");
const wishlistController = require("../controllers/wishlist.controller");
const requireAuth = require("../middlewares/auth.middleware");
const allowRoles = require("../middlewares/role.middleware");

const router = express.Router();

router.use(requireAuth, allowRoles("developer"));
router.get("/", wishlistController.getWishlist);
router.put("/items/:productId", wishlistController.saveWishlistItem);
router.delete("/items/:itemId", wishlistController.removeWishlistItem);

module.exports = router;
