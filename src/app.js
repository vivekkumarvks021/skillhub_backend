const express = require("express");
const authRoutes = require("./routes/auth.routes");
const errorHandler = require("./middlewares/error.middleware");
const marketplaceRoutes = require("./routes/marketplace.routes");
const cookieParser = require("cookie-parser");
const adminRoutes = require("./routes/admin.routes");
const profileRoutes = require("./routes/profile.routes");
const cartRoutes = require("./routes/cart.routes");
const orderRoutes = require("./routes/order.routes");
const wishlistRoutes = require("./routes/wishlist.routes");
const chatRouter = require("./routes/chat.routes");
const employerRoutes = require("./routes/employer.route");
const professionalProfileRouter = require("./routes/professionalProfile.route");
const connectionRouter = require("./routes/connection.routes.js");
const cors = require("cors");
const { jobRouter } = require("./routes/job.router.js");
const { postRouter } = require("./routes/post.router.js");
const app = express();

app.use(express.json());
app.use(cookieParser());

app.use(
  cors({
    origin: "http://localhost:5173",
    credentials: true,
  }),
);

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "SkillHub API is running",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/marketplace", marketplaceRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/employers", employerRoutes);
app.use("/api/wishlist", wishlistRoutes);
app.use("/api/connect/profile", professionalProfileRouter);
app.use("/api/connect/network", connectionRouter);
app.use("/api/connect/chat", chatRouter);
app.use("/api/connect/jobs", jobRouter);
app.use("/api/connect/feed", postRouter);
app.use(errorHandler);

module.exports = app;
