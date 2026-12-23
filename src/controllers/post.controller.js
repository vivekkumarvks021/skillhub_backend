const { POST_ATTACHMENT_TYPE } = require("../constants/post.constants");
const {
  createPost,
  getFeedPosts,
  updatePost,
  deletePost,
  getPostAttachment,
} = require("../services/post.service");

const createPostController = async (req, res, next) => {
  try {
    const post = await createPost(
      req.user._id,
      req.validatedPostData,
      req.files || [],
    );

    res.status(201).json({
      success: true,
      message: "Post created successfully",
      data: post,
    });
  } catch (error) {
    next(error);
  }
};

const getFeedPostsController = async (req, res, next) => {
  try {
    const data = await getFeedPosts(req.user._id, req.query);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

const updatePostController = async (req, res, next) => {
  try {
    const post = await updatePost(
      req.user._id,
      req.params.postId,
      req.validatedPostData,
    );

    res.status(200).json({
      success: true,
      message: "Post updated successfully",
      data: post,
    });
  } catch (error) {
    next(error);
  }
};

const deletePostController = async (req, res, next) => {
  try {
    await deletePost(req.user._id, req.params.postId);

    res.status(200).json({
      success: true,
      message: "Post deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

const getPostAttachmentController = async (req, res, next) => {
  try {
    const attachment = await getPostAttachment(
      req.params.postId,
      req.params.attachmentId,
    );

    res.set("Cache-Control", "private, no-store");
    res.set("X-Content-Type-Options", "nosniff");

    res.type(attachment.mimeType);

    const handleError = (error) => {
      if (!error) return;

      if (
        !res.headersSent &&
        (error.code === "ENOENT" || error.status === 404)
      ) {
        return next(createHttpError("Attachment file not found", 404));
      }

      next(error);
    };

    if (attachment.type === POST_ATTACHMENT_TYPE.IMAGE) {
      return res.sendFile(attachment.filePath, handleError);
    }

    return res.download(attachment.filePath, attachment.fileName, handleError);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createPostController,
  getFeedPostsController,
  updatePostController,
  deletePostController,
  getPostAttachmentController,
};
