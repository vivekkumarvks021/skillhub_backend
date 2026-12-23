const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const STORAGE_ROOT = path.resolve(
  process.env.PRIVATE_UPLOAD_DIR || "private-uploads",
);

const ATTACHMENT_DIRECTORY = path.join(STORAGE_ROOT, "post-attachments");

const FILE_EXTENSIONS = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

const getAttachmentPath = (storageKey) => {
  const validKey =
    typeof storageKey === "string" &&
    /^post-attachments\/[a-f0-9-]{36}\.(jpg|png|webp|pdf)$/i.test(storageKey);

  if (!validKey) {
    throw new Error("Invalid attachment storage key");
  }

  return path.join(STORAGE_ROOT, storageKey);
};

const saveAttachment = async (file) => {
  const extension = FILE_EXTENSIONS[file.mimetype];

  if (!extension) {
    throw new Error("Unsupported attachment format");
  }

  const fileName = `${randomUUID()}${extension}`;
  const storageKey = `post-attachments/${fileName}`;
  const filePath = getAttachmentPath(storageKey);

  try {
    await fs.writeFile(filePath, file.buffer, {
      flag: "wx",
      mode: 0o600,
    });
  } catch (error) {
    if (error.code !== "EEXIST") {
      await fs.rm(filePath, { force: true }).catch(console.error);
    }

    throw error;
  }

  return {
    type: file.attachmentType,
    originalName: path.basename(file.originalname),
    storageKey,
    mimeType: file.mimetype,
    size: file.size,
  };
};

const deleteAttachment = async (storageKey) => {
  await fs.rm(getAttachmentPath(storageKey), {
    force: true,
  });
};

const deletePostAttachments = async (attachments = []) => {
  await Promise.all(
    attachments.map((attachment) => deleteAttachment(attachment.storageKey)),
  );
};

const savePostAttachments = async (files = []) => {
  if (!files.length) return [];

  await fs.mkdir(ATTACHMENT_DIRECTORY, {
    recursive: true,
    mode: 0o700,
  });

  const attachments = [];

  try {
    for (const file of files) {
      const attachment = await saveAttachment(file);
      attachments.push(attachment);
    }

    return attachments;
  } catch (error) {
    await deletePostAttachments(attachments).catch((cleanupError) => {
      console.error("Attachment cleanup failed:", cleanupError);
    });

    throw error;
  }
};

module.exports = {
  savePostAttachments,
  deletePostAttachments,
  deleteAttachment,
  getAttachmentPath,
};
