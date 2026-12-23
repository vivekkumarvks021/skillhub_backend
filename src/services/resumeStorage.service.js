const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const STORAGE_ROOT = path.resolve(
  process.env.PRIVATE_UPLOAD_DIR || "private-uploads",
);

const RESUME_DIRECTORY = path.join(STORAGE_ROOT, "resumes");

const getResumePath = (storageKey) => {
  const validKey = /^resumes\/[a-f0-9-]{36}\.pdf$/i.test(storageKey);

  if (!validKey) {
    throw new Error("Invalid resume storage key");
  }

  return path.join(STORAGE_ROOT, storageKey);
};

const saveResume = async (file) => {
  await fs.mkdir(RESUME_DIRECTORY, {
    recursive: true,
    mode: 0o700,
  });

  const fileName = `${randomUUID()}.pdf`;
  const storageKey = `resumes/${fileName}`;

  await fs.writeFile(getResumePath(storageKey), file.buffer, {
    flag: "wx",
    mode: 0o600,
  });

  return {
    originalName: path.basename(file.originalname),
    storageKey,
    mimeType: file.mimetype,
    size: file.size,
  };
};

const deleteResume = async (storageKey) => {
  await fs.rm(getResumePath(storageKey), {
    force: true,
  });
};

module.exports = {
  saveResume,
  deleteResume,
  getResumePath,
};
