const POST_TYPE = Object.freeze({
  STANDARD: "standard",
  JOB: "job",
});

const POST_ATTACHMENT_TYPE = Object.freeze({
  IMAGE: "image",
  DOCUMENT: "document",
});

const POST_ATTACHMENT_LIMITS = Object.freeze({
  MAX_IMAGES: 4,
  MAX_IMAGE_SIZE: 5 * 1024 * 1024,
  MAX_DOCUMENT_SIZE: 10 * 1024 * 1024,
});

module.exports = {
  POST_TYPE,
  POST_ATTACHMENT_TYPE,
  POST_ATTACHMENT_LIMITS,
};
