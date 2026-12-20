const MessageAttachment = require("../models/messageAttachment.model");
const mongoose = require("mongoose");
const Message = require("../models/message.model");

const { validateConversationAccess } = require("./conversation.service");
const {
  MESSAGE_ATTACHMENT_STATUS,
  CHAT_ATTACHMENT_LIMITS,
} = require("../constants/chat.constants");

const {
  generateStorageKey,
  saveFile,
  deleteFile,
  getFileStream,
} = require("./storage/localStorage.service");

const { validateMessageSendAccess } = require("./message.service");

// ==================== Helpers ====================

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;

  return error;
};

// ==================== Format Attachment ====================

const formatAttachment = (attachment) => {
  return {
    _id: attachment._id,
    conversation: attachment.conversation,
    originalName: attachment.originalName,
    mimeType: attachment.mimeType,
    size: attachment.size,
    status: attachment.status,
    uploadedAt: attachment.uploadedAt,
    expiresAt: attachment.expiresAt,
  };
};

// ==================== Upload Attachment ====================

const uploadMessageAttachment = async (userId, conversationId, file) => {
  // 1. Validate conversation access
  const { conversation } = await validateMessageSendAccess(
    userId,
    conversationId,
  );

  // 2. Validate verified file metadata
  if (
    !file ||
    !Buffer.isBuffer(file.buffer) ||
    !file.buffer.length ||
    !file.extension ||
    !file.verifiedMimeType
  ) {
    throw createError("Valid file is required", 400);
  }

  if (file.buffer.length > CHAT_ATTACHMENT_LIMITS.MAX_FILE_SIZE_BYTES) {
    throw createError("File size exceeds allowed limit", 413);
  }

  if (
    !CHAT_ATTACHMENT_LIMITS.ALLOWED_MIME_TYPES.includes(file.verifiedMimeType)
  ) {
    throw createError("Unsupported file type", 415);
  }

  // 3. Generate unique storage key
  const storageKey = generateStorageKey(file.extension);

  // 4. Create pending attachment record
  const attachment = await MessageAttachment.create({
    conversation: conversation._id,
    uploadedBy: userId,
    originalName: file.originalName,
    storageKey,
    mimeType: file.verifiedMimeType,
    size: file.buffer.length,
    status: MESSAGE_ATTACHMENT_STATUS.PENDING,
  });

  let fileSaved = false;

  try {
    // 5. Save file to local storage
    await saveFile({
      storageKey,
      buffer: file.buffer,
    });

    fileSaved = true;

    // 6. Recheck conversation access
    await validateMessageSendAccess(userId, conversationId);

    // 7. Mark attachment as ready
    const readyAttachment = await MessageAttachment.findOneAndUpdate(
      {
        _id: attachment._id,
        status: MESSAGE_ATTACHMENT_STATUS.PENDING,
        expiresAt: { $gt: new Date() },
      },
      {
        $set: {
          status: MESSAGE_ATTACHMENT_STATUS.READY,
          uploadedAt: new Date(),
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    );

    if (!readyAttachment) {
      throw createError("Attachment upload could not be completed", 409);
    }

    return formatAttachment(readyAttachment);
  } catch (error) {
    // 8. Handle failed uploads
    try {
      const failedAttachment = await MessageAttachment.findOneAndUpdate(
        {
          _id: attachment._id,
          message: null,
          status: {
            $in: [
              MESSAGE_ATTACHMENT_STATUS.PENDING,
              MESSAGE_ATTACHMENT_STATUS.READY,
              MESSAGE_ATTACHMENT_STATUS.FAILED,
            ],
          },
        },
        {
          $set: {
            status: MESSAGE_ATTACHMENT_STATUS.FAILED,
            expiresAt: new Date(),
          },
        },
        {
          returnDocument: "after",
          runValidators: true,
        },
      );

      // Delete file only if attachment is not linked
      if (fileSaved) {
        const attachmentRemoved =
          !failedAttachment &&
          !(await MessageAttachment.exists({
            _id: attachment._id,
          }));

        if (failedAttachment || attachmentRemoved) {
          await deleteFile(storageKey);
        }
      }
    } catch (cleanupError) {
      console.error("Attachment cleanup failed:", cleanupError.message);
    }

    throw error;
  }
};

const downloadMessageAttachment = async (
  userId,
  conversationId,
  attachmentId,
) => {
  // 1. Validate IDs
  if (
    !mongoose.isObjectIdOrHexString(userId) ||
    !mongoose.isObjectIdOrHexString(conversationId) ||
    !mongoose.isObjectIdOrHexString(attachmentId)
  ) {
    throw createError("Invalid ID", 400);
  }

  // 2. Validate active conversation membership
  const { conversation, membership } = await validateConversationAccess(
    userId,
    conversationId,
  );

  // 3. Find attached file
  const attachment = await MessageAttachment.findOne({
    _id: attachmentId,

    conversation: conversation._id,

    status: MESSAGE_ATTACHMENT_STATUS.ATTACHED,

    message: { $ne: null },
  })
    .select("_id message storageKey originalName mimeType size")
    .lean();

  if (!attachment) {
    throw createError("Attachment not found", 404);
  }

  // 4. Verify associated message is accessible
  const message = await Message.exists({
    _id: attachment.message,

    conversation: conversation._id,

    attachments: attachment._id,

    deletedAt: null,

    createdAt: {
      $gte: membership.joinedAt,
    },
  });

  if (!message) {
    throw createError("Attachment not found", 404);
  }

  // 5. Get file stream from storage
  const stream = await getFileStream(attachment.storageKey);

  // 6. Return file metadata and stream
  return {
    stream,
    originalName: attachment.originalName,
    mimeType: attachment.mimeType,
    size: attachment.size,
  };
};

module.exports = {
  uploadMessageAttachment,
  formatAttachment,
  downloadMessageAttachment,
};
