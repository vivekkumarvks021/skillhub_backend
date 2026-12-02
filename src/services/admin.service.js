const Product = require("../models/product.model");
const Order = require("../models/order.model");
const User = require("../models/user.model");
const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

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

async function getAnalyticsSummary() {
  const [totalUsers, totalProducts, orderStats] = await Promise.all([
    User.countDocuments({}),
    Product.countDocuments({}),
    Order.aggregate([
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          totalOrderValueInPaise: { $sum: "$subtotalInPaise" },
        },
      },
    ]),
  ]);

  const [orders] = orderStats;

  return {
    totalUsers,
    totalProducts,
    totalOrders: orders?.totalOrders ?? 0,
    totalOrderValueInPaise: orders?.totalOrderValueInPaise ?? 0,
  };
}

async function getOrderTrend() {
  const now = new Date();

  // Shift to the Indian calendar date before finding midnight.
  const localNow = new Date(now.getTime() + IST_OFFSET_MS);
  const todayStart =
    Date.UTC(
      localNow.getUTCFullYear(),
      localNow.getUTCMonth(),
      localNow.getUTCDate(),
    ) - IST_OFFSET_MS;

  const firstDayStart = todayStart - 6 * DAY_MS;

  const rows = await Order.aggregate([
    {
      $match: {
        createdAt: { $gte: new Date(firstDayStart), $lte: now },
      },
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: "%Y-%m-%d",
            date: "$createdAt",
            timezone: "Asia/Kolkata",
          },
        },
        orderCount: { $sum: 1 },
        orderValueInPaise: { $sum: "$subtotalInPaise" },
      },
    },
  ]);

  const totalsByDate = new Map(rows.map((row) => [row._id, row]));

  const days = Array.from({ length: 7 }, (_, index) => {
    const localDate = new Date(firstDayStart + index * DAY_MS + IST_OFFSET_MS);
    const date = localDate.toISOString().slice(0, 10);
    const totals = totalsByDate.get(date);

    return {
      date,
      orderCount: totals?.orderCount ?? 0,
      orderValueInPaise: totals?.orderValueInPaise ?? 0,
    };
  });

  return { days };
}

async function getTopProducts() {
  const rows = await Order.aggregate([
    { $sort: { createdAt: -1, _id: -1 } },
    { $unwind: "$items" },
    {
      $group: {
        _id: "$items.productId",
        name: { $first: "$items.name" },
        unitsOrdered: { $sum: "$items.quantity" },
        orderValueInPaise: {
          $sum: {
            $multiply: ["$items.quantity", "$items.priceInPaise"],
          },
        },
      },
    },
    { $sort: { unitsOrdered: -1, orderValueInPaise: -1, _id: 1 } },
    { $limit: 5 },
  ]);

  return {
    products: rows.map((row) => ({
      productId: row._id.toString(),
      name: row.name,
      unitsOrdered: row.unitsOrdered,
      orderValueInPaise: row.orderValueInPaise,
    })),
  };
}

module.exports = {
  listUsers,
  getAnalyticsSummary,
  getOrderTrend,
  getTopProducts,
};
