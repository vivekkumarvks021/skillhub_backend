const productService = require("../services/product.service");
const { parseListQuery } = require("../validators/admin.validator");

async function createProduct(req, res, next) {
  try {
    const product = await productService.createProduct(res.locals.productInput);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Selected category does not exist.",
      });
    }

    return res.status(201).json({
      success: true,
      data: { product },
    });
  } catch (error) {
    return next(error);
  }
}

async function listProducts(req, res, next) {
  try {
    const { value, error } = parseListQuery(req.query);

    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const data = await productService.listProducts(value);

    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

async function updateProduct(req, res, next) {
  try {
    const result = await productService.updateProduct(
      req.params.id,
      res.locals.productInput,
    );

    if (result.error) {
      return res.status(404).json({
        success: false,
        message: result.error,
      });
    }

    return res.json({
      success: true,
      data: { product: result.product },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { createProduct, listProducts, updateProduct };
