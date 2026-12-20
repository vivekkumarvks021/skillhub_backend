const {
  cleanupExpiredAttachments,
} = require("../services/attachmentCleanup.service");

const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

let isRunning = false;
let timer = null;

const runAttachmentCleanup = async () => {
  if (isRunning) {
    return;
  }

  isRunning = true;

  try {
    const result = await cleanupExpiredAttachments();

    if (result.processed > 0) {
      console.log("Attachment cleanup completed:", result);
    }
  } catch (error) {
    console.error("Attachment cleanup job failed:", error.message);
  } finally {
    isRunning = false;
  }
};

const startAttachmentCleanupJob = () => {
  if (timer) {
    return;
  }

  // Run immediately
  void runAttachmentCleanup();

  // Run every 5 minutes
  timer = setInterval(runAttachmentCleanup, CLEANUP_INTERVAL_MS);

  timer.unref();

  console.log("Attachment cleanup job started");
};

const stopAttachmentCleanupJob = () => {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
};

module.exports = {
  startAttachmentCleanupJob,
  stopAttachmentCleanupJob,
};
