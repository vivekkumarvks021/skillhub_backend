const Category = require("../models/category.model");

function toCategoryResponse(category) {
  return {
    id: category._id.toString(),
    name: category.name,
  };
}

async function createCategory({ name }) {
  const category = await Category.create({
    name,
    normalizedName: name.toLowerCase(),
  });

  return toCategoryResponse(category);
}

async function listCategories() {
  const categories = await Category.find()
    .select("_id name")
    .sort({ normalizedName: 1 })
    .lean();

  return categories.map(toCategoryResponse);
}

module.exports = { createCategory, listCategories };
