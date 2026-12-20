const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;

  return error;
};

const getChatPaginationOptions = ({ page = 1, limit = 20 } = {}) => {
  page = Number(page);
  limit = Number(limit);

  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    !Number.isSafeInteger((page - 1) * limit)
  ) {
    throw createError("Invalid pagination parameters", 400);
  }

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
};

module.exports = {
  createError,
  getChatPaginationOptions,
};
