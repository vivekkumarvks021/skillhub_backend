const {
  createComment,
  getPostComments,
  updateComment,
  deleteComment,
} = require("../services/postComment.service");

const createCommentController = async (req, res, next) => {
  try {
    const data = await createComment(
      req.user._id,
      req.params.postId,
      req.validatedCommentData,
    );

    res.status(201).json({
      success: true,
      message: "Comment created successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

const getPostCommentsController = async (req, res, next) => {
  try {
    const data = await getPostComments(req.params.postId, req.query);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

const updateCommentController = async (req, res, next) => {
  try {
    const data = await updateComment(
      req.user._id,
      req.params.postId,
      req.params.commentId,
      req.validatedCommentData,
    );

    res.status(200).json({
      success: true,
      message: "Comment updated successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

const deleteCommentController = async (req, res, next) => {
  try {
    await deleteComment(req.user._id, req.params.postId, req.params.commentId);

    res.status(200).json({
      success: true,
      message: "Comment deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createCommentController,
  getPostCommentsController,
  updateCommentController,
  deleteCommentController,
};
