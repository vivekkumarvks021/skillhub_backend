const productService = require("../services/product.service");
const marketplaceService = require("../services/marketplace.service");
const {
  parseMarketplaceProductsQuery,
} = require("../validators/marketplace.validator");

async function listProducts(req, res, next) {
  try {
    const { value, error } = parseMarketplaceProductsQuery(req.query);

    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const data = await productService.listMarketplaceProducts(value);

    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

const { isObjectIdOrHexString } = require("mongoose");

async function getProduct(req, res, next) {
  try {
    const { productId } = req.params;

    if (!isObjectIdOrHexString(productId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const product = await marketplaceService.getProductById(productId);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found.",
      });
    }

    return res.json({
      success: true,
      data: { product },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { listProducts, getProduct };
