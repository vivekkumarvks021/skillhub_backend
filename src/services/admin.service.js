const User = require("../models/user.model");

function buildUserFilter(search) {
  if (!search) return {};

  // Search ko literal text samjho, taaki "." aur "+" bhi exact match hon.
  const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = { $regex: escapedSearch, $options: "i" };

  return { $or: [{ name: match }, { email: match }] };
}

async function listUsers({ page, limit, search }) {
  const filter = buildUserFilter(search);
  const offset = (page - 1) * limit;

  const [users, total] = await Promise.all([
    User.find(filter)
      .select("_id name email role createdAt")
      .sort({ createdAt: -1, _id: -1 })
      .skip(offset)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    users: users.map(({ _id, ...user }) => ({ id: _id, ...user })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

module.exports.listUsers = listUsers;
