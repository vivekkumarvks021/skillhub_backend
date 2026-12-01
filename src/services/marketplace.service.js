const Product = require("../models/product.model");

async function getProductById(productId) {
  const product = await Product.findOne({
    _id: productId,
    isAvailable: true,
  })
    .select("name description imageUrl categoryId priceInPaise isAvailable")
    .populate("categoryId", "name")
    .lean();

  if (!product) return null;

  return {
    id: product._id.toString(),
    name: product.name,
    description: product.description ?? "",
    imageUrl: product.imageUrl ?? null,
    categoryName: product.categoryId?.name ?? null,
    priceInPaise: product.priceInPaise,
    isAvailable: product.isAvailable,
  };
}

module.exports.getProductById = getProductById;
