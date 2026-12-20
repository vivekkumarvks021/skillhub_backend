require("dotenv").config();

const { createServer } = require("node:http");

const app = require("./app");
const connectDB = require("./config/db");

const { initializeSocketServer } = require("./socket/socket.server");

const { startAttachmentCleanupJob } = require("./jobs/attachmentCleanup.job");

// ==================== Environment Validation ====================

if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET is missing in .env");
}

const PORT = Number(process.env.PORT || 5001);

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error("Invalid PORT configuration");
}

// ==================== Create HTTP Server ====================

const httpServer = createServer(app);

// ==================== Server Error Handler ====================

httpServer.on("error", (error) => {
  console.error("HTTP server error:", error.message);
  process.exit(1);
});

// ==================== Start Application ====================

async function startServer() {
  try {
    // 1. Connect MongoDB
    await connectDB();

    // 2. Initialize Socket.IO
    initializeSocketServer(httpServer);

    // 3. Start HTTP server
    httpServer.listen(PORT, () => {
      console.log(`SkillHub API running at http://localhost:${PORT}`);

      // 4. Start background cleanup job
      startAttachmentCleanupJob();
    });
  } catch (error) {
    console.error("Application startup failed:", error.message);

    process.exit(1);
  }
}

startServer();
