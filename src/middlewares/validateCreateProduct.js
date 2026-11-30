const { parseCreateProduct } = require("../validators/product.validator");

function validateCreateProduct(req, res, next) {
  const { value, error } = parseCreateProduct(req.body);

  if (error) {
    return res.status(400).json({
      success: false,
      message: error,
    });
  }

  res.locals.productInput = value;
  return next();
}

module.exports = { validateCreateProduct };
