const { z } = require("zod");

const signupSchema = z.object({
  name: z.string().trim().min(2).max(100),

  email: z.string().trim().toLowerCase().email(),

  password: z
    .string()
    .min(8, "Password must contain at least 8 characters")
    .refine(
      (value) => Buffer.byteLength(value, "utf8") <= 72,
      "Password must not exceed 72 bytes",
    ),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1, "Password is required"),
});

module.exports = { signupSchema, loginSchema };
