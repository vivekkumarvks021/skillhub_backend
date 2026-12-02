const adminService = require("../services/admin.service");
const { parseListUsersQuery } = require("../validators/admin.validator");

async function listUsers(req, res, next) {
  try {
    const { value, error } = parseListUsersQuery(req.query);

    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const data = await adminService.listUsers(value);
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

async function getAnalyticsSummary(req, res, next) {
  try {
    const summary = await adminService.getAnalyticsSummary();
    return res.status(200).json({ success: true, data: summary });
  } catch (error) {
    return next(error);
  }
}

async function getOrderTrend(req, res, next) {
  try {
    const data = await adminService.getOrderTrend();
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

async function getTopProducts(req, res, next) {
  try {
    const data = await adminService.getTopProducts();
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

const listEmployers = async (req, res, next) => {
  try {
    const data = await adminService.listEmployers(req.validatedQuery);

    return res.status(200).json({
      success: true,
      message: "Employers fetched successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

const updateEmployerVerification = async (req, res, next) => {
  try {
    const { employerId } = req.params;
    const adminId = req.user._id;
    const { status, rejectionReason, expectedUpdatedAt } = req.validatedBody;

    const data = await adminService.updateEmployerVerification({
      employerId,
      adminId,
      status,
      rejectionReason,
      expectedUpdatedAt,
    });

    return res.status(200).json({
      success: true,
      message: `Employer ${status} successfully`,
      data,
    });
  } catch (error) {
    next(error);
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
