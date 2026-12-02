const Product = require("../models/product.model");
const Order = require("../models/order.model");
const User = require("../models/user.model");
const Company = require("../models/company.model");
const EmployerProfile = require("../models/employerProfile.model");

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

const listEmployers = async ({ page = 1, limit = 10, search = "", status }) => {
  const skip = (page - 1) * limit;

  const pipeline = [];

  // 1. Filter by verification status
  if (status) {
    pipeline.push({
      $match: {
        verificationStatus: status,
      },
    });
  }

  // 2. Join User collection
  pipeline.push(
    {
      $lookup: {
        from: User.collection.name,
        localField: "user",
        foreignField: "_id",
        as: "user",
      },
    },
    {
      $unwind: "$user",
    },
  );

  // 3. Join Company collection
  pipeline.push(
    {
      $lookup: {
        from: Company.collection.name,
        localField: "company",
        foreignField: "_id",
        as: "company",
      },
    },
    {
      $unwind: "$company",
    },
  );

  // 4. Apply search
  if (search) {
    const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const searchRegex = new RegExp(escapedSearch, "i");

    pipeline.push({
      $match: {
        $or: [
          { "user.name": searchRegex },
          { "user.email": searchRegex },
          { "company.name": searchRegex },
          { designation: searchRegex },
        ],
      },
    });
  }

  // 5. Pagination and total count
  pipeline.push({
    $facet: {
      employers: [
        {
          $sort: {
            createdAt: -1,
            _id: -1,
          },
        },
        {
          $skip: skip,
        },
        {
          $limit: limit,
        },
        {
          $project: {
            _id: 0,
            id: "$_id",

            user: {
              id: "$user._id",
              name: "$user.name",
              email: "$user.email",
              role: "$user.role",
            },

            company: {
              id: "$company._id",
              name: "$company.name",
              website: "$company.website",
              domain: "$company.domain",
              industry: "$company.industry",
              companySize: "$company.companySize",
              headquarters: "$company.headquarters",
              isActive: "$company.isActive",
            },

            designation: 1,
            workEmail: 1,
            phone: 1,
            verificationStatus: 1,
            rejectionReason: 1,
            reviewedAt: 1,
            createdAt: 1,
            updatedAt: 1,
          },
        },
      ],

      metadata: [
        {
          $count: "total",
        },
      ],
    },
  });

  // 6. Execute aggregation pipeline
  const [result] = await EmployerProfile.aggregate(pipeline);

  const employers = result?.employers ?? [];
  const total = result?.metadata?.[0]?.total ?? 0;

  // 7. Return paginated response
  return {
    employers,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const updateEmployerVerification = async ({
  employerId,
  adminId,
  status,
  rejectionReason,
  expectedUpdatedAt,
}) => {
  const updatedEmployer = await EmployerProfile.findOneAndUpdate(
    {
      _id: employerId,
      verificationStatus: "pending",
      updatedAt: expectedUpdatedAt,
    },
    {
      $set: {
        verificationStatus: status,
        rejectionReason: status === "rejected" ? rejectionReason : "",
        reviewedBy: adminId,
        reviewedAt: new Date(),
      },
    },
    {
      new: true,
      runValidators: true,
    },
  )
    .select(
      `
        user
        company
        verificationStatus
        rejectionReason
        reviewedBy
        reviewedAt
        updatedAt
      `,
    )
    .lean();

  // Handle unsuccessful update
  if (!updatedEmployer) {
    const existingEmployer = await EmployerProfile.findById(employerId)
      .select("verificationStatus")
      .lean();

    // Employer does not exist
    if (!existingEmployer) {
      const error = new Error("Employer not found");
      error.statusCode = 404;
      throw error;
    }

    // Employer details changed after admin fetched them
    if (existingEmployer.verificationStatus === "pending") {
      const error = new Error(
        "Employer details have changed. Refresh and review again.",
      );
      error.statusCode = 409;
      throw error;
    }

    // Employer has already been reviewed
    const error = new Error(
      `Employer verification is already ${existingEmployer.verificationStatus}`,
    );

    error.statusCode = 409;
    throw error;
  }

  return {
    id: updatedEmployer._id,
    userId: updatedEmployer.user,
    companyId: updatedEmployer.company,
    verificationStatus: updatedEmployer.verificationStatus,
    rejectionReason: updatedEmployer.rejectionReason,
    reviewedBy: updatedEmployer.reviewedBy,
    reviewedAt: updatedEmployer.reviewedAt,
    updatedAt: updatedEmployer.updatedAt,
  };
};

module.exports = {
  listUsers,
  getAnalyticsSummary,
  getOrderTrend,
  getTopProducts,
  listEmployers,
  updateEmployerVerification,
};
