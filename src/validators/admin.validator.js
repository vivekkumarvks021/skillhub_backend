const MAX_PAGE_SIZE = 100;
const MAX_SEARCH_LENGTH = 100;

function isPositiveIntegerString(value) {
  return typeof value === "string" && /^[1-9]\d*$/.test(value);
}

function parseListQuery(query) {
  const { page = "1", limit = "10", search = "" } = query;

  if (!isPositiveIntegerString(page) || !isPositiveIntegerString(limit)) {
    return { error: "Page and limit must be positive integers." };
  }

  const pageNumber = Number(page);
  const pageSize = Number(limit);
  const offset = (pageNumber - 1) * pageSize;

  if (
    pageSize > MAX_PAGE_SIZE ||
    !Number.isSafeInteger(pageNumber) ||
    !Number.isSafeInteger(offset)
  ) {
    return { error: `Page is too large or limit exceeds ${MAX_PAGE_SIZE}.` };
  }

  if (typeof search !== "string" || search.length > MAX_SEARCH_LENGTH) {
    return {
      error: `Search must be a string of at most ${MAX_SEARCH_LENGTH} characters.`,
    };
  }

  return {
    value: {
      page: pageNumber,
      limit: pageSize,
      search: search.trim(),
    },
  };
}

module.exports = {
  parseListQuery,
  parseListUsersQuery: parseListQuery,
};
