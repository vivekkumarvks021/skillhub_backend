const {
  isObjectIdString,
  parseUpdateProduct,
} = require("../validators/product.validator");

function validateUpdateProduct(req, res, next) {
  if (!isObjectIdString(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "A valid product ID is required.",
    });
  }

  const { value, error } = parseUpdateProduct(req.body);

  if (error) {
    return res.status(400).json({ success: false, message: error });
  }

  res.locals.productInput = value;
  return next();
}

module.exports = { validateUpdateProduct };
