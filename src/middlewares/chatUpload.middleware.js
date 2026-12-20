const multer = require("multer");

const { CHAT_ATTACHMENT_LIMITS } = require("../constants/chat.constants");

const { validateMessageSendAccess } = require("../services/message.service");

// ==================== Helper ====================

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// ==================== Upload Authorization ====================

const authorizeChatUpload = async (req, res, next) => {
  try {
    await validateMessageSendAccess(req.user._id, req.params.id);

    next();
  } catch (error) {
    next(error);
  }
};

// ==================== Multer Configuration ====================

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: CHAT_ATTACHMENT_LIMITS.MAX_FILE_SIZE_BYTES,
    files: 1,
    fields: 0,
    parts: 2,
  },

  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = CHAT_ATTACHMENT_LIMITS.ALLOWED_MIME_TYPES;

    if (!allowedMimeTypes.includes(file.mimetype)) {
      return cb(createError("Unsupported file type", 415));
    }

    cb(null, true);
  },
});

// ==================== Upload Middleware ====================

const uploadChatAttachment = (req, res, next) => {
  if (!req.is("multipart/form-data")) {
    return next(createError("Multipart form data is required", 415));
  }

  upload.single("file")(req, res, (error) => {
    if (!error) {
      return next();
    }

    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return next(createError("File size cannot exceed 10 MB", 413));
      }

      if (
        error.code === "LIMIT_FILE_COUNT" ||
        error.code === "LIMIT_UNEXPECTED_FILE"
      ) {
        return next(createError("Only one file is allowed per upload", 400));
      }

      return next(createError(error.message, 400));
    }

    next(error);
  });
};

// ==================== Actual File Validation ====================

const validateChatAttachment = async (req, res, next) => {
  try {
    const file = req.file;

    // 1. Verify file exists
    if (!file) {
      throw createError("File is required", 400);
    }

    // 2. Prevent empty files
    if (!file.buffer?.length || file.size === 0) {
      throw createError("Empty files are not allowed", 400);
    }

    // 3. Load ESM package in CommonJS
    const { fileTypeFromBuffer } = await import("file-type");

    // 4. Detect actual file format
    let detectedType;

    try {
      detectedType = await fileTypeFromBuffer(file.buffer);
    } catch {
      throw createError("Invalid or corrupted file", 415);
    }

    if (!detectedType) {
      throw createError("Unable to identify file type", 415);
    }

    // 5. Verify supported MIME type
    if (
      !CHAT_ATTACHMENT_LIMITS.ALLOWED_MIME_TYPES.includes(detectedType.mime)
    ) {
      throw createError("Unsupported file format", 415);
    }

    // 6. Prevent MIME type mismatch
    if (detectedType.mime !== file.mimetype) {
      throw createError("File content does not match its declared type", 415);
    }

    // 7. Sanitize original filename
    const originalName = file.originalname
      .replace(/\\/g, "/")
      .split("/")
      .pop()
      .replace(/[\u0000-\u001F\u007F]/g, "")
      .trim()
      .slice(0, 255);

    // 8. Attach verified metadata
    req.file.originalName = originalName || "attachment";
    req.file.verifiedMimeType = detectedType.mime;
    req.file.extension = detectedType.ext;

    next();
  } catch (error) {
    next(error);
  }
};

module.exports = {
  authorizeChatUpload,
  uploadChatAttachment,
  validateChatAttachment,
};
