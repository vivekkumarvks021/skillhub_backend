const mongoose = require("mongoose");

const { Schema } = mongoose;

const wishlistItemSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
  },
  { timestamps: true },
);

wishlistItemSchema.index({ userId: 1, productId: 1 }, { unique: true });

module.exports = mongoose.model("WishlistItem", wishlistItemSchema);
