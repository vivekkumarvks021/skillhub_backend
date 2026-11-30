const categoryService = require("../services/category.service");
const { parseCreateCategory } = require("../validators/category.validator");

async function createCategory(req, res, next) {
  try {
    const { value, error } = parseCreateCategory(req.body);

    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const category = await categoryService.createCategory(value);

    return res.status(201).json({
      success: true,
      data: { category },
    });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.normalizedName) {
      return res.status(409).json({
        success: false,
        message: "A category with this name already exists.",
      });
    }

    return next(error);
  }
}

async function listCategories(req, res, next) {
  try {
    const categories = await categoryService.listCategories();

    return res.json({
      success: true,
      data: { categories },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { createCategory, listCategories };
