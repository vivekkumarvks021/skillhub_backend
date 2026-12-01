const { isObjectIdOrHexString } = require("mongoose");
const CartItem = require("../models/cartItem.model");
const Product = require("../models/product.model");

async function addCartItem({ userId, productId, quantity = 1 }) {
  if (!isObjectIdOrHexString(productId)) {
    throw Object.assign(new Error("Invalid product ID."), {
      statusCode: 400,
    });
  }

  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    throw Object.assign(new Error("Quantity must be a positive integer."), {
      statusCode: 400,
    });
  }

  const availableProduct = await Product.exists({
    _id: productId,
    isAvailable: true,
  });

  if (!availableProduct) {
    throw Object.assign(new Error("Product is unavailable."), {
      statusCode: 404,
    });
  }

  const item = await CartItem.findOneAndUpdate(
    { userId, productId },
    { $inc: { quantity } },
    { upsert: true, returnDocument: "after" },
  )
    .select("_id productId quantity")
    .lean();

  return {
    id: item._id.toString(),
    productId: item.productId.toString(),
    quantity: item.quantity,
  };
}

async function getCart(userId) {
  const cartItems = await CartItem.find({ userId })
    .select("productId quantity")
    .populate("productId", "name imageUrl priceInPaise isAvailable")
    .sort({ createdAt: -1, _id: -1 })
    .lean();

  const items = cartItems.map((cartItem) => {
    const product = cartItem.productId;
    const isAvailable = product?.isAvailable === true;

    return {
      id: cartItem._id.toString(),
      productId: product?._id.toString() ?? null,
      name: product?.name ?? "Deleted product",
      imageUrl: product?.imageUrl ?? null,
      priceInPaise: product?.priceInPaise ?? null,
      quantity: cartItem.quantity,
      isAvailable,
      lineTotalInPaise: isAvailable
        ? product.priceInPaise * cartItem.quantity
        : 0,
    };
  });

  const subtotalInPaise = items.reduce(
    (total, item) => total + item.lineTotalInPaise,
    0,
  );

  return { items, subtotalInPaise };
}

async function removeCartItem({ userId, itemId }) {
  if (!isObjectIdOrHexString(itemId)) {
    throw Object.assign(new Error("Invalid cart item ID."), {
      statusCode: 400,
    });
  }

  await CartItem.deleteOne({ _id: itemId, userId });
}

async function updateCartItemQuantity({ userId, itemId, quantity }) {
  if (!isObjectIdOrHexString(itemId)) {
    throw Object.assign(new Error("Invalid cart item ID."), {
      statusCode: 400,
    });
  }

  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    throw Object.assign(new Error("Quantity must be a positive integer."), {
      statusCode: 400,
    });
  }

  const filter = { _id: itemId, userId };
  const item = await CartItem.findOne(filter).select("productId").lean();

  if (!item) {
    throw Object.assign(new Error("Cart item not found."), {
      statusCode: 404,
    });
  }

  const isAvailable = await Product.exists({
    _id: item.productId,
    isAvailable: true,
  });

  if (!isAvailable) {
    throw Object.assign(new Error("This product is no longer available."), {
      statusCode: 409,
    });
  }

  const updatedItem = await CartItem.findOneAndUpdate(
    filter,
    { $set: { quantity } },
    { returnDocument: "after", runValidators: true },
  )
    .select("_id productId quantity")
    .lean();

  // The item may have been removed from another tab during the update.
  if (!updatedItem) {
    throw Object.assign(new Error("Cart item not found."), {
      statusCode: 404,
    });
  }

  return {
    id: updatedItem._id.toString(),
    productId: updatedItem.productId.toString(),
    quantity: updatedItem.quantity,
  };
}

module.exports = {
  addCartItem,
  getCart,
  removeCartItem,
  updateCartItemQuantity,
};
