const Category = require("../models/category.model");
const Product = require("../models/product.model");

async function createProduct(input) {
  const category = await Category.exists({ _id: input.categoryId });
  if (!category) return null;

  const product = await Product.create(input);

  return {
    id: product.id,
    name: product.name,
    categoryId: product.categoryId.toString(),
    priceInPaise: product.priceInPaise,
    imageUrl: product.imageUrl,
    isAvailable: product.isAvailable,
  };
}

async function listProducts({ page, limit, search }, filters = {}) {
  const filter = { ...filters };

  if (search) {
    const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.name = { $regex: escapedSearch, $options: "i" };
  }

  const [products, total] = await Promise.all([
    Product.find(filter)
      .select("name categoryId priceInPaise imageUrl isAvailable")
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("categoryId", "name")
      .lean(),
    Product.countDocuments(filter),
  ]);

  return {
    products: products.map((product) => {
      const category = product.categoryId;

      return {
        id: product._id.toString(),
        name: product.name,
        categoryId: category?._id.toString() ?? null,
        categoryName: category?.name ?? null,
        priceInPaise: product.priceInPaise,
        imageUrl: product.imageUrl,
        isAvailable: product.isAvailable,
      };
    }),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

async function updateProduct(id, changes) {
  if (Object.hasOwn(changes, "categoryId")) {
    const categoryExists = await Category.exists({ _id: changes.categoryId });

    if (!categoryExists) {
      return { error: "Selected category does not exist." };
    }
  }

  const product = await Product.findByIdAndUpdate(
    id,
    { $set: changes },
    { returnDocument: "after", runValidators: true },
  )
    .select("name categoryId priceInPaise imageUrl isAvailable")
    .lean();

  if (!product) {
    return { error: "Product not found." };
  }

  return {
    product: {
      id: product._id.toString(),
      name: product.name,
      categoryId: product.categoryId.toString(),
      priceInPaise: product.priceInPaise,
      imageUrl: product.imageUrl,
      isAvailable: product.isAvailable,
    },
  };
}

function listMarketplaceProducts({ page, limit, search, categoryId }) {
  const filters = { isAvailable: true };

  if (categoryId) {
    filters.categoryId = categoryId;
  }

  return listProducts({ page, limit, search }, filters);
}

module.exports = {
  createProduct,
  listProducts,
  updateProduct,
  listMarketplaceProducts,
};
