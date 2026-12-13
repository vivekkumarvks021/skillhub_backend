const Product = require("../models/product.model");
const Order = require("../models/order.model");
const User = require("../models/user.model");
const Company = require("../models/company.model");
const EmployerProfile = require("../models/employerProfile.model");
const { normalizeDomain } = require("../utils/domain.util");
const { default: mongoose } = require("mongoose");

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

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
      $unwind: {
        path: "$company",
        preserveNullAndEmptyArrays: true,
      },
    },
  );

  // 4. Apply search
  if (search.trim()) {
    const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const searchRegex = new RegExp(escapedSearch, "i");

    pipeline.push({
      $match: {
        $or: [
          { "user.name": searchRegex },
          { "user.email": searchRegex },
          { "company.name": searchRegex },
          { "companyInformation.name": searchRegex },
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
              $cond: {
                if: {
                  $and: [
                    {
                      $eq: ["$verificationStatus", "approved"],
                    },
                    {
                      $ne: [{ $ifNull: ["$company._id", null] }, null],
                    },
                  ],
                },
                then: {
                  id: "$company._id",
                  name: "$company.name",
                  website: "$company.website",
                  domain: "$company.domain",
                  industry: "$company.industry",
                  companySize: "$company.companySize",
                  headquarters: "$company.headquarters",
                  foundedYear: "$company.foundedYear",
                  description: "$company.description",
                  logoUrl: "$company.logoUrl",
                  isActive: "$company.isActive",
                },
                else: null,
              },
            },

            companyInformation: 1,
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
  if (!["approved", "rejected"].includes(status)) {
    throw createError("Invalid verification status", 400);
  }

  if (status === "rejected" && !rejectionReason?.trim()) {
    throw createError("Rejection reason is required", 400);
  }

  if (
    !expectedUpdatedAt ||
    Number.isNaN(new Date(expectedUpdatedAt).getTime())
  ) {
    throw createError("Invalid expectedUpdatedAt", 400);
  }

  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(async () => {
      // 1. Fetch employer profile
      const employer =
        await EmployerProfile.findById(employerId).session(session);

      if (!employer) {
        throw createError("Employer profile not found", 404);
      }

      const { user, verificationStatus, companyInformation, updatedAt } =
        employer;

      // 2. Validate verification status
      if (verificationStatus !== "pending") {
        throw createError("Only pending employers can be reviewed", 409);
      }

      // 3. Prevent stale verification
      if (updatedAt.getTime() !== new Date(expectedUpdatedAt).getTime()) {
        throw createError(
          "Employer details have changed. Please refresh and review again.",
          409,
        );
      }

      const verificationUpdates = {
        verificationStatus: status,
        rejectionReason: status === "rejected" ? rejectionReason.trim() : "",
        reviewedBy: adminId,
        reviewedAt: new Date(),
        company: null,
      };

      // 4. Handle approval
      if (status === "approved") {
        if (!companyInformation) {
          throw createError("Company information is missing", 409);
        }

        const {
          name,
          website,
          industry,
          companySize,
          headquarters,
          foundedYear,
          description,
        } = companyInformation;

        const domain = normalizeDomain(website);

        // Find or create company
        const company = await Company.findOneAndUpdate(
          { domain },
          {
            $setOnInsert: {
              name,
              website,
              domain,
              industry,
              companySize,
              headquarters,
              foundedYear,
              description,
              createdBy: user,
              isActive: true,
            },
          },
          {
            upsert: true,
            returnDocument: "after",
            runValidators: true,
            setDefaultsOnInsert: true,
            session,
          },
        );

        if (!company.isActive) {
          throw createError("Company is inactive", 403);
        }

        // Assign company reference
        verificationUpdates.company = company._id;
      }

      // 5. Update employer verification
      const updatedEmployer = await EmployerProfile.findOneAndUpdate(
        {
          _id: employerId,
          verificationStatus: "pending",
          updatedAt: new Date(expectedUpdatedAt),
        },
        {
          $set: verificationUpdates,
        },
        {
          returnDocument: "after",
          runValidators: true,
          session,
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

      if (!updatedEmployer) {
        throw createError(
          "Employer verification conflict. Please refresh.",
          409,
        );
      }

      return updatedEmployer;
    });
  } catch (error) {
    if (error.code === 11000) {
      throw createError(
        "Concurrent company creation detected. Please retry.",
        409,
      );
    }

    throw error;
  } finally {
    await session.endSession();
  }
};

module.exports = {
  listUsers,
  getAnalyticsSummary,
  getOrderTrend,
  getTopProducts,
  listEmployers,
  updateEmployerVerification,
};
