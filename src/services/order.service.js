const Order = require("../models/order.model");
const CartItem = require("../models/cartItem.model");
const { isObjectIdOrHexString } = require("mongoose");
const Product = require("../models/product.model");

async function placeBuyNowOrder({ userId, productId, checkoutKey }) {
  if (!isObjectIdOrHexString(productId)) {
    throw Object.assign(new Error("Invalid product ID."), {
      statusCode: 400,
    });
  }

  if (typeof checkoutKey !== "string" || !checkoutKey.trim()) {
    throw Object.assign(new Error("Checkout key is required."), {
      statusCode: 400,
    });
  }

  const filter = { userId, checkoutKey: checkoutKey.trim() };

  // Check for a saved order first so a retry still works if the product sold out.
  const existingOrder = await Order.findOne(filter).lean();
  if (existingOrder) return existingOrder;

  const product = await Product.findOne({
    _id: productId,
    isAvailable: true,
  })
    .select("name priceInPaise")
    .lean();

  if (!product) {
    throw Object.assign(new Error("Product is unavailable."), {
      statusCode: 409,
    });
  }

  try {
    const order = await Order.create({
      ...filter,
      items: [
        {
          productId: product._id,
          name: product.name,
          priceInPaise: product.priceInPaise,
          quantity: 1,
        },
      ],
      subtotalInPaise: product.priceInPaise,
    });

    return order.toObject();
  } catch (error) {
    if (error.code === 11000) {
      const savedOrder = await Order.findOne(filter).lean();
      if (savedOrder) return savedOrder;
    }

    throw error;
  }
}

async function placeOrder({ userId, checkoutKey }) {
  if (typeof checkoutKey !== "string" || !checkoutKey.trim()) {
    throw Object.assign(new Error("Checkout key is required."), {
      statusCode: 400,
    });
  }

  const orderFilter = { userId, checkoutKey: checkoutKey.trim() };

  try {
    return await Order.db.transaction(
      async (session) => {
        // A retry should return the original order even if the cart is now empty.
        const existingOrder = await Order.findOne(orderFilter)
          .session(session)
          .lean();

        if (existingOrder) return existingOrder;

        const cartRows = await CartItem.find({ userId })
          .select("productId quantity")
          .session(session)
          .populate({
            path: "productId",
            match: { isAvailable: true },
            select: "name priceInPaise",
            options: { session },
          })
          .lean();

        // Deleted or unavailable products have a null populated productId.
        const purchasedRows = cartRows.filter((row) => row.productId);

        if (purchasedRows.length === 0) {
          throw Object.assign(
            new Error("No items are available for checkout."),
            {
              statusCode: 409,
            },
          );
        }

        const items = purchasedRows.map(({ productId: product, quantity }) => ({
          productId: product._id,
          name: product.name,
          priceInPaise: product.priceInPaise,
          quantity,
        }));

        const subtotalInPaise = items.reduce(
          (total, item) => total + item.priceInPaise * item.quantity,
          0,
        );

        const order = new Order({ ...orderFilter, items, subtotalInPaise });
        await order.save({ session });

        await CartItem.deleteMany(
          {
            userId,
            _id: { $in: purchasedRows.map((row) => row._id) },
          },
          { session },
        );

        return order.toObject();
      },
      { readConcern: { level: "snapshot" } },
    );
  } catch (error) {
    // Two simultaneous requests can reach the unique index with the same key.
    if (error.code === 11000) {
      const existingOrder = await Order.findOne(orderFilter).lean();
      if (existingOrder) return existingOrder;
    }

    throw error;
  }
}

async function listOrders({ user, page, limit }) {
  const isAdmin = user.role === "admin";
  const filter = isAdmin ? {} : { userId: user._id };

  const query = Order.find(filter)
    .select("_id items subtotalInPaise createdAt")
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  if (isAdmin) {
    query.select("userId").populate("userId", "name email");
  }

  const [rows, total] = await Promise.all([
    query.lean(),
    Order.countDocuments(filter),
  ]);

  const orders = rows.map(({ _id, userId: buyer, ...fields }) => {
    const order = { id: _id.toString(), ...fields };

    if (isAdmin) {
      order.buyer = buyer ? { name: buyer.name, email: buyer.email } : null;
    }

    return order;
  });

  return {
    orders,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

module.exports = { placeOrder, listOrders, placeBuyNowOrder };
