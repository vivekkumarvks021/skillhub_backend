const orderService = require("../services/order.service");

async function placeOrder(req, res, next) {
  try {
    const order = await orderService.placeOrder({
      userId: req.user._id,
      checkoutKey: req.body?.checkoutKey,
    });

    return res.status(200).json({
      success: true,
      data: {
        order: {
          id: order._id.toString(),
          items: order.items,
          subtotalInPaise: order.subtotalInPaise,
          createdAt: order.createdAt,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function listMyOrders(req, res, next) {
  try {
    const { page = "1", limit = "10" } = req.query;

    const isPositiveInteger = (value) =>
      typeof value === "string" &&
      /^[1-9]\d*$/.test(value) &&
      Number.isSafeInteger(Number(value));

    if (!isPositiveInteger(page) || !isPositiveInteger(limit)) {
      return res.status(400).json({
        success: false,
        message: "Page and limit must be positive integers.",
      });
    }

    const pageNumber = Number(page);
    const pageSize = Number(limit);

    if (pageSize > 100 || !Number.isSafeInteger((pageNumber - 1) * pageSize)) {
      return res.status(400).json({
        success: false,
        message: "Page is too large or limit exceeds 100.",
      });
    }

    const data = await orderService.listMyOrders({
      userId: req.user._id,
      page: pageNumber,
      limit: pageSize,
    });

    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

function sendOrder(res, order) {
  return res.status(200).json({
    success: true,
    data: {
      order: {
        id: order._id.toString(),
        items: order.items,
        subtotalInPaise: order.subtotalInPaise,
        createdAt: order.createdAt,
      },
    },
  });
}

async function placeBuyNowOrder(req, res, next) {
  try {
    const { productId, checkoutKey } = req.body ?? {};

    const order = await orderService.placeBuyNowOrder({
      userId: req.user._id,
      productId,
      checkoutKey,
    });

    return sendOrder(res, order);
  } catch (error) {
    return next(error);
  }
}

module.exports = { placeOrder, listMyOrders, placeBuyNowOrder };
