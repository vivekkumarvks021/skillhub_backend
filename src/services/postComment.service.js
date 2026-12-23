const PostComment = require("../models/postComment.model");

const { ensurePostExists } = require("./post.service");
const { createHttpError } = require("../utils/job.utils");

const validateCommentId = (commentId) => {
  if (!/^[a-fA-F0-9]{24}$/.test(commentId)) {
    throw createHttpError("Invalid comment ID", 400);
  }
};

const createComment = async (userId, postId, commentData) => {
  await ensurePostExists(postId);

  const comment = await PostComment.create({
    post: postId,
    author: userId,
    content: commentData.content,
  });

  return comment.populate("author", "name role");
};

const getPostComments = async (postId, { page = 1, limit = 10 } = {}) => {
  await ensurePostExists(postId);

  page = Math.max(1, parseInt(page, 10) || 1);
  limit = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));

  const filter = {
    post: postId,
    deletedAt: null,
  };

  const [comments, total] = await Promise.all([
    PostComment.find(filter)
      .populate("author", "name role")
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    PostComment.countDocuments(filter),
  ]);

  return {
    comments,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const updateComment = async (userId, postId, commentId, commentData) => {
  validateCommentId(commentId);

  await ensurePostExists(postId);

  const comment = await PostComment.findOneAndUpdate(
    {
      _id: commentId,
      post: postId,
      author: userId,
      deletedAt: null,
    },
    {
      $set: {
        content: commentData.content,
        editedAt: new Date(),
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  ).populate("author", "name role");

  if (!comment) {
    throw createHttpError("Comment not found or access denied", 404);
  }

  return comment;
};

const deleteComment = async (userId, postId, commentId) => {
  validateCommentId(commentId);

  await ensurePostExists(postId);

  const comment = await PostComment.findOneAndUpdate(
    {
      _id: commentId,
      post: postId,
      author: userId,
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

  if (!comment) {
    throw createHttpError("Comment not found or access denied", 404);
  }
};

module.exports = {
  createComment,
  getPostComments,
  updateComment,
  deleteComment,
};
