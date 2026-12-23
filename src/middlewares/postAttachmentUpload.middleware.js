const multer = require("multer");
const path = require("node:path");

const {
  POST_ATTACHMENT_TYPE,
  POST_ATTACHMENT_LIMITS,
} = require("../constants/post.constants");

const { createHttpError } = require("../utils/job.utils");

const ALLOWED_FILES = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "application/pdf": [".pdf"],
};

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    files: POST_ATTACHMENT_LIMITS.MAX_IMAGES,
    fileSize: POST_ATTACHMENT_LIMITS.MAX_DOCUMENT_SIZE,
    fields: 5,
    fieldSize: 16 * 1024,
  },

  fileFilter: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();

    if (!ALLOWED_FILES[file.mimetype]?.includes(extension)) {
      return cb(createHttpError("Unsupported attachment format", 400));
    }

    cb(null, true);
  },
});

const validateFileSignature = (file) => {
  const { buffer, mimetype } = file;

  switch (mimetype) {
    case "image/jpeg":
      return buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));

    case "image/png":
      return buffer
        .subarray(0, 8)
        .equals(Buffer.from("89504e470d0a1a0a", "hex"));

    case "image/webp":
      return (
        buffer.subarray(0, 4).toString() === "RIFF" &&
        buffer.subarray(8, 12).toString() === "WEBP"
      );

    case "application/pdf":
      return buffer.subarray(0, 5).equals(Buffer.from("%PDF-"));

    default:
      return false;
  }
};

const uploadPostAttachments = (req, res, next) => {
  upload.array("attachments", POST_ATTACHMENT_LIMITS.MAX_IMAGES)(
    req,
    res,
    (error) => {
      if (error instanceof multer.MulterError) {
        if (error.code === "LIMIT_FILE_SIZE") {
          return next(
            createHttpError("Attachment size exceeds the allowed limit", 413),
          );
        }

        return next(createHttpError(error.message, 400));
      }

      if (error) {
        return next(error);
      }

      const files = req.files || [];

      const images = files.filter((file) => file.mimetype.startsWith("image/"));

      const documents = files.filter(
        (file) => file.mimetype === "application/pdf",
      );

      if (documents.length > 1 || (documents.length && images.length)) {
        return next(
          createHttpError("Upload up to 4 images or one PDF document", 400),
        );
      }

      for (const file of files) {
        if (!validateFileSignature(file)) {
          return next(createHttpError("Invalid attachment file", 400));
        }

        const isImage = file.mimetype.startsWith("image/");

        if (isImage && file.size > POST_ATTACHMENT_LIMITS.MAX_IMAGE_SIZE) {
          return next(createHttpError("Image size must not exceed 5 MB", 413));
        }

        file.attachmentType = isImage
          ? POST_ATTACHMENT_TYPE.IMAGE
          : POST_ATTACHMENT_TYPE.DOCUMENT;
      }

      next();
    },
  );
};

module.exports = {
  uploadPostAttachments,
};
