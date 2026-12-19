const mongoose = require("mongoose");

const validateConnectionRequest = (req, res, next) => {
  const { recipientId } = req.body || {};

  if (
    typeof recipientId !== "string" ||
    !mongoose.isObjectIdOrHexString(recipientId)
  ) {
    return res.status(400).json({
      success: false,
      message: "Valid recipient ID is required",
    });
  }

  next();
};

module.exports = {
  validateConnectionRequest,
};
