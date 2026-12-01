const { isObjectIdOrHexString } = require("mongoose");
const Product = require("../models/product.model");
const WishlistItem = require("../models/wishlistItem.model");

async function saveWishlistItem({ userId, productId }) {
  if (!isObjectIdOrHexString(productId)) {
    throw Object.assign(new Error("Invalid product ID."), {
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

  const filter = { userId, productId };

  const item = await WishlistItem.findOneAndUpdate(
    filter,
    { $setOnInsert: filter },
    { upsert: true, returnDocument: "after" },
  )
    .select("_id productId")
    .lean();

  return {
    id: item._id.toString(),
    productId: item.productId.toString(),
  };
}

async function getWishlist(userId) {
  const rows = await WishlistItem.find({ userId })
    .select("productId createdAt")
    .sort({ createdAt: -1, _id: -1 })
    .populate("productId", "name imageUrl priceInPaise isAvailable")
    .lean();

  const items = rows.map(({ _id, productId: product, createdAt }) => ({
    id: _id.toString(),
    productId: product?._id.toString() ?? null,
    name: product?.name ?? "Deleted product",
    imageUrl: product?.imageUrl ?? null,
    priceInPaise: product?.priceInPaise ?? null,
    isAvailable: product?.isAvailable === true,
    savedAt: createdAt,
  }));

  return { items };
}

async function removeWishlistItem({ userId, itemId }) {
  if (!isObjectIdOrHexString(itemId)) {
    throw Object.assign(new Error("Invalid wishlist item ID."), {
      statusCode: 400,
    });
  }

  await WishlistItem.deleteOne({ _id: itemId, userId });
}

module.exports = { saveWishlistItem, getWishlist, removeWishlistItem };
