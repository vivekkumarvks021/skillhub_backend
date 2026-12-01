const { parseListQuery } = require("./admin.validator");
const { isObjectIdString } = require("./product.validator");

function parseMarketplaceProductsQuery(query) {
  const result = parseListQuery(query);
  if (result.error) return result;

  const { categoryId } = query;

  if (categoryId !== undefined && !isObjectIdString(categoryId)) {
    return { error: "A valid category ID is required." };
  }

  return {
    value: { ...result.value, categoryId },
  };
}

module.exports = { parseMarketplaceProductsQuery };
