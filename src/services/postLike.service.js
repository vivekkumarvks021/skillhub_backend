const Post = require("../models/post.model");
const PostLike = require("../models/postLike.model");

const { createHttpError } = require("../utils/job.utils");

const { ensurePostExists } = require("./post.service");

const likePost = async (userId, postId) => {
  await ensurePostExists(postId);

  try {
    await PostLike.updateOne(
      {
        post: postId,
        user: userId,
      },
      {
        $setOnInsert: {
          post: postId,
          user: userId,
        },
      },
      {
        upsert: true,
      },
    );
  } catch (error) {
    if (error.code !== 11000) {
      throw error;
    }
  }

  const likesCount = await PostLike.countDocuments({
    post: postId,
  });

  return {
    postId,
    isLiked: true,
    likesCount,
  };
};

const unlikePost = async (userId, postId) => {
  await ensurePostExists(postId);

  await PostLike.deleteOne({
    post: postId,
    user: userId,
  });

  const likesCount = await PostLike.countDocuments({
    post: postId,
  });

  return {
    postId,
    isLiked: false,
    likesCount,
  };
};

module.exports = {
  likePost,
  unlikePost,
};
