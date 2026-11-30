// controllers/profile.controller.js
// User model ko wahi se import karo jahan se auth controller karta hai.

const User = require("../models/user.model");

async function updateMyProfile(req, res, next) {
  try {
    const body = req.body ?? {};
    const fields = Object.keys(body);

    if (fields.length !== 1 || typeof body.name !== "string") {
      return res.status(400).json({
        success: false,
        message: "Send only the name field.",
      });
    }

    const name = body.name.trim();

    if (!name || name.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Name must be between 1 and 100 characters.",
      });
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $set: { name } },
      { returnDocument: "after", runValidators: true },
    ).select("_id name email role createdAt");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    return res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          createdAt: user.createdAt,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { updateMyProfile };
