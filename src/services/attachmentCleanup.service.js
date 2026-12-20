const MessageAttachment = require("../models/messageAttachment.model");

const { MESSAGE_ATTACHMENT_STATUS } = require("../constants/chat.constants");

const { deleteFile } = require("./storage/localStorage.service");

const CLEANUP_BATCH_SIZE = 100;

const CLEANUP_RETRY_DELAY_MS = 5 * 60 * 1000;

const cleanupExpiredAttachments = async () => {
  const now = new Date();

  // 1. Prepare cleanup filter
  const filter = {
    message: null,

    status: {
      $in: [
        MESSAGE_ATTACHMENT_STATUS.PENDING,
        MESSAGE_ATTACHMENT_STATUS.READY,
        MESSAGE_ATTACHMENT_STATUS.FAILED,
      ],
    },

    expiresAt: {
      $lte: now,
    },
  };

  // 2. Fetch expired attachments in batches
  const attachments = await MessageAttachment.find(filter)
    .select("_id")
    .sort({
      expiresAt: 1,
      _id: 1,
    })
    .limit(CLEANUP_BATCH_SIZE)
    .lean();

  const result = {
    processed: attachments.length,
    deleted: 0,
    skipped: 0,
    failed: 0,
  };

  // 3. Process attachments
  for (const attachment of attachments) {
    let claimedAttachment;

    try {
      // 4. Atomically prevent attachment reuse
      claimedAttachment = await MessageAttachment.findOneAndUpdate(
        {
          ...filter,
          _id: attachment._id,
        },
        {
          $set: {
            status: MESSAGE_ATTACHMENT_STATUS.FAILED,
          },
        },
        {
          returnDocument: "after",
          runValidators: true,
        },
      )
        .select("_id storageKey")
        .lean();

      if (!claimedAttachment) {
        result.skipped++;
        continue;
      }

      // 5. Delete actual file from storage
      await deleteFile(claimedAttachment.storageKey);

      // 6. Delete attachment metadata
      const deletionResult = await MessageAttachment.deleteOne({
        _id: claimedAttachment._id,

        message: null,

        status: MESSAGE_ATTACHMENT_STATUS.FAILED,
      });

      if (deletionResult.deletedCount === 1) {
        result.deleted++;
      } else {
        result.skipped++;
      }
    } catch (error) {
      result.failed++;

      console.error(
        "Attachment cleanup failed:",
        String(attachment._id),
        error.message,
      );

      // 7. Schedule failed cleanup for retry
      if (claimedAttachment) {
        try {
          await MessageAttachment.updateOne(
            {
              _id: claimedAttachment._id,
              message: null,
              status: MESSAGE_ATTACHMENT_STATUS.FAILED,
            },
            {
              $set: {
                expiresAt: new Date(Date.now() + CLEANUP_RETRY_DELAY_MS),
              },
            },
          );
        } catch (retryError) {
          console.error(
            "Unable to schedule cleanup retry:",
            retryError.message,
          );
        }
      }
    }
  }

  return result;
};

module.exports = {
  cleanupExpiredAttachments,
};
