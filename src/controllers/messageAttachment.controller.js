const { pipeline } = require("node:stream/promises");

const {
  uploadMessageAttachment,
  downloadMessageAttachment,
} = require("../services/messageAttachment.service");

const uploadMessageAttachmentController = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    const attachment = await uploadMessageAttachment(userId, id, req.file);

    return res.status(201).json({
      success: true,
      message: "Attachment uploaded successfully",
      data: attachment,
    });
  } catch (error) {
    next(error);
  }
};

const downloadMessageAttachmentController = async (req, res, next) => {
  let stream;

  try {
    const userId = req.user._id;

    const { id, attachmentId } = req.params;

    const file = await downloadMessageAttachment(userId, id, attachmentId);

    stream = file.stream;

    // Configure attachment download
    res.attachment(file.originalName);

    res.set({
      "Content-Type": file.mimeType,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });

    // Stream file to the client
    await pipeline(stream, res);
  } catch (error) {
    if (stream && !stream.destroyed) {
      stream.destroy();
    }

    // Handle errors after streaming starts
    if (res.headersSent || res.destroyed) {
      if (!res.destroyed) {
        res.destroy(error);
      }

      return;
    }

    next(error);
  }
};

module.exports = {
  uploadMessageAttachmentController,
  downloadMessageAttachmentController,
};
