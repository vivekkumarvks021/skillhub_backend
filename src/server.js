require("dotenv").config();

const app = require("./app");
const connectDB = require("./config/db");
const { startAttachmentCleanupJob } = require("./jobs/attachmentCleanup.job");
const PORT = process.env.PORT || 5001;

if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET is missing in .env");
}

async function startServer() {
  try {
    await connectDB();
    startAttachmentCleanupJob();

    app.listen(PORT, () => {
      console.log(`SkillHub API running at http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Application startup failed:", error.message);
    process.exit(1);
  }
}

startServer();
