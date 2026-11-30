const PRODUCT_FIELDS = new Set([
  "name",
  "categoryId",
  "priceInPaise",
  "imageUrl",
  "isAvailable",
]);

function isObjectIdString(value) {
  return typeof value === "string" && /^[a-f\d]{24}$/i.test(value);
}

function isHttpUrl(value) {
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

function parseProductInput(body, { partial }) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Product details must be a JSON object." };
  }

  const keys = Object.keys(body);
  const unknownField = keys.find((key) => !PRODUCT_FIELDS.has(key));

  if (unknownField !== undefined) {
    return { error: `Unknown product field: ${unknownField}.` };
  }

  if (partial && keys.length === 0) {
    return { error: "Send at least one product field to update." };
  }

  const value = {};

  if (!partial || Object.hasOwn(body, "name")) {
    const name = typeof body.name === "string" ? body.name.trim() : "";

    if (!name || name.length > 120) {
      return { error: "Product name must be between 1 and 120 characters." };
    }

    value.name = name;
  }

  if (!partial || Object.hasOwn(body, "categoryId")) {
    if (!isObjectIdString(body.categoryId)) {
      return { error: "A valid category ID is required." };
    }

    value.categoryId = body.categoryId;
  }

  if (!partial || Object.hasOwn(body, "priceInPaise")) {
    if (!Number.isSafeInteger(body.priceInPaise) || body.priceInPaise < 0) {
      return { error: "Price must be a non-negative integer in paise." };
    }

    value.priceInPaise = body.priceInPaise;
  }

  if (Object.hasOwn(body, "imageUrl")) {
    if (typeof body.imageUrl !== "string") {
      return { error: "Image URL must be a string." };
    }

    const imageUrl = body.imageUrl.trim();

    if (imageUrl && !isHttpUrl(imageUrl)) {
      return { error: "Image URL must be a valid HTTP or HTTPS URL." };
    }

    value.imageUrl = imageUrl;
  }

  if (Object.hasOwn(body, "isAvailable")) {
    if (typeof body.isAvailable !== "boolean") {
      return { error: "Availability must be true or false." };
    }

    value.isAvailable = body.isAvailable;
  }

  return { value };
}

function parseCreateProduct(body) {
  const result = parseProductInput(body, { partial: false });
  if (result.error) return result;

  return {
    value: { imageUrl: "", isAvailable: true, ...result.value },
  };
}

function parseUpdateProduct(body) {
  return parseProductInput(body, { partial: true });
}

module.exports = { isObjectIdString, parseCreateProduct, parseUpdateProduct };
