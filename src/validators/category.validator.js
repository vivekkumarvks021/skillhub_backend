function parseCreateCategory(body) {
  if (typeof body?.name !== "string") {
    return { error: "Category name must be a string." };
  }

  if (Object.keys(body).some((key) => key !== "name")) {
    return { error: "Only the name field is allowed." };
  }

  const name = body.name.trim().replace(/\s+/g, " ");

  if (!name || name.length > 80) {
    return { error: "Category name must be between 1 and 80 characters." };
  }

  return { value: { name } };
}

module.exports = { parseCreateCategory };
