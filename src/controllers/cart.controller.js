const cartService = require("../services/cart.service");

async function addCartItem(req, res, next) {
  try {
    const { productId, quantity } = req.body ?? {};

    const item = await cartService.addCartItem({
      userId: req.user._id,
      productId,
      quantity,
    });

    return res.status(200).json({
      success: true,
      data: { item },
    });
  } catch (error) {
    return next(error);
  }
}

async function getCart(req, res, next) {
  try {
    const cart = await cartService.getCart(req.user._id);

    return res.status(200).json({
      success: true,
      data: cart,
    });
  } catch (error) {
    return next(error);
  }
}

async function removeCartItem(req, res, next) {
  try {
    await cartService.removeCartItem({
      userId: req.user._id,
      itemId: req.params.itemId,
    });

    return res.sendStatus(204);
  } catch (error) {
    return next(error);
  }
}

async function updateCartItemQuantity(req, res, next) {
  try {
    const item = await cartService.updateCartItemQuantity({
      userId: req.user._id,
      itemId: req.params.itemId,
      quantity: req.body?.quantity,
    });

    return res.status(200).json({
      success: true,
      data: { item },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  addCartItem,
  getCart,
  removeCartItem,
  updateCartItemQuantity,
};
