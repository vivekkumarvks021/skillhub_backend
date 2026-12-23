const {
  createPost,
  getFeedPosts,
  updatePost,
  deletePost,
} = require("../services/post.service");

const createPostController = async (req, res, next) => {
  try {
    const post = await createPost(req.user._id, req.validatedPostData);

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

module.exports = {
  createPostController,
  getFeedPostsController,
  updatePostController,
  deletePostController,
};
