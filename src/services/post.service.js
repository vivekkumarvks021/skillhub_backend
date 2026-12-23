const Post = require("../models/post.model");
const PostLike = require("../models/postLike.model");
const { POST_TYPE } = require("../constants/post.constants");
const { createHttpError } = require("../utils/job.utils");
const PostComment = require("../models/postComment.model");
const validatePostId = (postId) => {
  if (!/^[a-fA-F0-9]{24}$/.test(postId)) {
    throw createHttpError("Invalid post ID", 400);
  }
};

const ensurePostExists = async (postId) => {
  validatePostId(postId);

  const post = await Post.exists({
    _id: postId,
    deletedAt: null,
  });

  if (!post) {
    throw createHttpError("Post not found", 404);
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

const getFeedPosts = async (userId, { page = 1, limit = 10 } = {}) => {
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

  const postIds = posts.map((post) => post._id);

  const [likeCounts, userLikes, commentCounts] = await Promise.all([
    PostLike.aggregate([
      {
        $match: {
          post: { $in: postIds },
        },
      },
      {
        $group: {
          _id: "$post",
          count: { $sum: 1 },
        },
      },
    ]),

    PostLike.find({
      post: { $in: postIds },
      user: userId,
    })
      .select("post")
      .lean(),

    PostComment.aggregate([
      {
        $match: {
          post: { $in: postIds },
          deletedAt: null,
        },
      },
      {
        $group: {
          _id: "$post",
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const commentCountMap = new Map(
    commentCounts.map((item) => [item._id.toString(), item.count]),
  );

  const likeCountMap = new Map(
    likeCounts.map((item) => [item._id.toString(), item.count]),
  );

  const likedPostIds = new Set(userLikes.map((item) => item.post.toString()));

  const enrichedPosts = posts.map((post) => {
    const postId = post._id.toString();

    return {
      ...post,
      likesCount: likeCountMap.get(postId) || 0,
      isLiked: likedPostIds.has(postId),
      commentsCount: commentCountMap.get(postId) || 0,
    };
  });

  return {
    posts: enrichedPosts,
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
