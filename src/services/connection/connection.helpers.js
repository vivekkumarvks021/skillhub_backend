const mongoose = require("mongoose");

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const getPaginationOptions = ({ page = 1, limit = 10 } = {}) => {
  page = Number(page);
  limit = Number(limit);

  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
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

const getPaginationMeta = (page, limit, total) => {
  const totalPages = Math.ceil(total / limit);

  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };
};

const validateConnectionId = (connectionId) => {
  if (!mongoose.isObjectIdOrHexString(connectionId)) {
    throw createError("Invalid connection ID", 400);
  }
};

const parseExpectedUpdatedAt = (expectedUpdatedAt) => {
  if (
    typeof expectedUpdatedAt !== "string" ||
    Number.isNaN(Date.parse(expectedUpdatedAt))
  ) {
    throw createError("Valid expectedUpdatedAt is required", 400);
  }

  return new Date(expectedUpdatedAt);
};

const getConnectionUserFilter = (userId) => ({
  $or: [{ requester: userId }, { recipient: userId }],
});

module.exports = {
  createError,
  getPaginationOptions,
  getPaginationMeta,
  validateConnectionId,
  parseExpectedUpdatedAt,
  getConnectionUserFilter,
};
