const Post = require("../models/post.model");

const { POST_TYPE } = require("../constants/post.constants");
const { createHttpError } = require("../utils/job.utils");

const validatePostId = (postId) => {
  if (!/^[a-fA-F0-9]{24}$/.test(postId)) {
    throw createHttpError("Invalid post ID", 400);
  }
};

const createPost = async (userId, postData) => {
  const post = await Post.create({
    author: userId,
    type: POST_TYPE.STANDARD,
    content: postData.content,
  });

  return post.populate("author", "name role");
};

const getFeedPosts = async ({ page = 1, limit = 10 } = {}) => {
  page = Math.max(1, parseInt(page, 10) || 1);
  limit = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));

  const filter = {
    deletedAt: null,
    type: POST_TYPE.STANDARD,
  };

  const [posts, total] = await Promise.all([
    Post.find(filter)
      .populate("author", "name role")
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    Post.countDocuments(filter),
  ]);

  return {
    posts,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const updatePost = async (userId, postId, postData) => {
  validatePostId(postId);

  const post = await Post.findOneAndUpdate(
    {
      _id: postId,
      author: userId,
      type: POST_TYPE.STANDARD,
      deletedAt: null,
    },
    {
      $set: {
        content: postData.content,
        editedAt: new Date(),
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  ).populate("author", "name role");

  if (!post) {
    throw createHttpError("Post not found or access denied", 404);
  }

  return post;
};

const deletePost = async (userId, postId) => {
  validatePostId(postId);

  const post = await Post.findOneAndUpdate(
    {
      _id: postId,
      author: userId,
      type: POST_TYPE.STANDARD,
      deletedAt: null,
    },
    {
      $set: {
        deletedAt: new Date(),
      },
    },
    {
      returnDocument: "after",
    },
  );

  if (!post) {
    throw createHttpError("Post not found or access denied", 404);
  }
};

module.exports = {
  createPost,
  getFeedPosts,
  updatePost,
  deletePost,
};
