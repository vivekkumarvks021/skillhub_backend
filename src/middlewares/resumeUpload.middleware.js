const multer = require("multer");
const path = require("node:path");

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const createError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
    fields: 5,
    fieldSize: 16 * 1024,
  },

  fileFilter: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();

    if (file.mimetype !== "application/pdf" || extension !== ".pdf") {
      return cb(createError("Only PDF files are allowed"));
    }

    cb(null, true);
  },
});

const uploadResume = (req, res, next) => {
  upload.single("resume")(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return next(createError("Resume size must not exceed 5 MB", 413));
      }

      return next(createError(error.message));
    }

    if (error) {
      return next(error);
    }

    if (!req.file) {
      return next(createError("Resume is required"));
    }

    const isPdf = req.file.buffer.subarray(0, 5).equals(Buffer.from("%PDF-"));

    if (!isPdf) {
      return next(createError("Invalid PDF file"));
    }

    next();
  });
};

module.exports = {
  uploadResume,
};
