const { likePost, unlikePost } = require("../services/postLike.service");

const likePostController = async (req, res, next) => {
  try {
    const data = await likePost(req.user._id, req.params.postId);

    res.status(200).json({
      success: true,
      message: "Post liked successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

const unlikePostController = async (req, res, next) => {
  try {
    const data = await unlikePost(req.user._id, req.params.postId);

    res.status(200).json({
      success: true,
      message: "Post unliked successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  likePostController,
  unlikePostController,
};
