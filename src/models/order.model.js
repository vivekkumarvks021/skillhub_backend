const mongoose = require("mongoose");

const { Schema } = mongoose;

const moneyInPaise = {
  type: Number,
  required: true,
  min: 0,
  validate: {
    validator: Number.isSafeInteger,
    message: "Amount must be a whole number of paise.",
  },
};

const orderItemSchema = new Schema(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    priceInPaise: moneyInPaise,
    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: "Quantity must be a positive integer.",
      },
    },
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    checkoutKey: {
      type: String,
      required: true,
      trim: true,
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items) => items.length > 0,
        message: "An order must contain at least one item.",
      },
    },
    subtotalInPaise: moneyInPaise,
  },
  { timestamps: true },
);

orderSchema.index({ userId: 1, checkoutKey: 1 }, { unique: true });

module.exports = mongoose.model("Order", orderSchema);
