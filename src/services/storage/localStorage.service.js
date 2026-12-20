const fs = require("node:fs/promises");
const { constants } = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

// ==================== Configuration ====================

const STORAGE_DIR = path.resolve(
  process.env.CHAT_STORAGE_DIR || path.join(__dirname, "../../../storage/chat"),
);

const ALLOWED_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "pdf"];

// ==================== Helpers ====================

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;

  return error;
};

// ==================== Initialize Storage ====================

const initializeStorage = async () => {
  await fs.mkdir(STORAGE_DIR, {
    recursive: true,
    mode: 0o700,
  });
};

// ==================== Generate Storage Key ====================

const generateStorageKey = (extension) => {
  if (
    typeof extension !== "string" ||
    !ALLOWED_EXTENSIONS.includes(extension)
  ) {
    throw createError("Invalid file extension", 400);
  }

  return `${randomUUID()}.${extension}`;
};

// ==================== Resolve File Path ====================

const resolveFilePath = (storageKey) => {
  const validStorageKey =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|jpeg|png|webp|pdf)$/;

  if (typeof storageKey !== "string" || !validStorageKey.test(storageKey)) {
    throw createError("Invalid storage key", 400);
  }

  return path.join(STORAGE_DIR, storageKey);
};

// ==================== Save File ====================

const saveFile = async ({ storageKey, buffer }) => {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    throw createError("Invalid file buffer", 400);
  }

  const filePath = resolveFilePath(storageKey);

  await initializeStorage();

  // Prevent overwriting an existing file
  const fileHandle = await fs.open(filePath, "wx", 0o600);

  try {
    await fileHandle.writeFile(buffer);

    await fileHandle.close();

    return {
      storageKey,
      size: buffer.length,
    };
  } catch (error) {
    // Clean up incomplete files
    await fileHandle.close().catch(() => {});
    await fs.unlink(filePath).catch(() => {});

    throw error;
  }
};

// ==================== Delete File ====================

const deleteFile = async (storageKey) => {
  const filePath = resolveFilePath(storageKey);

  try {
    await fs.unlink(filePath);

    return true;
  } catch (error) {
    // File is already deleted or missing
    if (error.code === "ENOENT") {
      return false;
    }

    throw error;
  }
};

// ==================== Get File Stream ====================

const getFileStream = async (storageKey) => {
  const filePath = resolveFilePath(storageKey);

  let fileHandle;

  try {
    fileHandle = await fs.open(
      filePath,
      constants.O_RDONLY | (constants.O_NOFOLLOW || 0),
    );

    const stats = await fileHandle.stat();

    if (!stats.isFile()) {
      throw createError("File not found", 404);
    }

    return fileHandle.createReadStream({
      autoClose: true,
    });
  } catch (error) {
    if (fileHandle) {
      await fileHandle.close().catch(() => {});
    }

    if (error.code === "ENOENT") {
      throw createError("File not found", 404);
    }

    throw error;
  }
};

module.exports = {
  initializeStorage,
  generateStorageKey,
  saveFile,
  deleteFile,
  getFileStream,
};
