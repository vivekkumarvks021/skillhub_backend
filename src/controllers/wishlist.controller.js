const wishlistService = require("../services/wishlist.service");

async function saveWishlistItem(req, res, next) {
  try {
    const item = await wishlistService.saveWishlistItem({
      userId: req.user._id,
      productId: req.params.productId,
    });

    return res.status(200).json({
      success: true,
      data: { item },
    });
  } catch (error) {
    return next(error);
  }
}

async function getWishlist(req, res, next) {
  try {
    const data = await wishlistService.getWishlist(req.user._id);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

async function removeWishlistItem(req, res, next) {
  try {
    await wishlistService.removeWishlistItem({
      userId: req.user._id,
      itemId: req.params.itemId,
    });

    return res.sendStatus(204);
  } catch (error) {
    return next(error);
  }
}

module.exports = { saveWishlistItem, getWishlist, removeWishlistItem };
