require("dotenv").config();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const connectDB = require("../config/db");
const User = require("../models/user.model");
const { signupSchema } = require("../validators/auth.validator");

async function seedAdmin() {
  try {
    const result = signupSchema.safeParse({
      name: process.env.ADMIN_NAME,
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
    });

    if (!result.success) {
      const messages = result.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ");

      throw new Error(`Invalid admin configuration: ${messages}`);
    }

    const { name, email, password } = result.data;

    await connectDB();
    await User.init();

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      if (existingUser.role !== "admin") {
        throw new Error(
          "This email belongs to a developer. Use a separate admin email.",
        );
      }

      console.log("Admin account already exists");
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
      name,
      email,
      password: hashedPassword,
      role: "admin",
    });

    console.log("Admin account created successfully");
  } finally {
    await mongoose.disconnect();
  }
}

seedAdmin().catch((error) => {
  if (error.code === 11000) {
    console.error("Seed failed: Email already exists. Run the script again.");
  } else {
    console.error("Seed failed:", error.message);
  }

  process.exitCode = 1;
});
