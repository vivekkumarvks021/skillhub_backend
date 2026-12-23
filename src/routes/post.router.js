const express = require("express");

const requireAuth = require("../middlewares/auth.middleware");
const allowRoles = require("../middlewares/role.middleware");
const {
  createCommentController,
  getPostCommentsController,
  updateCommentController,
  deleteCommentController,
} = require("../controllers/postComment.controller");

const { validatePostComment } = require("../validators/postComment.validator");
const { validatePost } = require("../validators/post.validator");

const {
  createPostController,
  getFeedPostsController,
  updatePostController,
  deletePostController,
  getPostAttachmentController,
} = require("../controllers/post.controller");
const {
  likePostController,
  unlikePostController,
} = require("../controllers/postLike.controller");
const {
  uploadPostAttachments,
} = require("../middlewares/postAttachmentUpload.middleware");

const postRouter = express.Router();

postRouter.use(requireAuth, allowRoles("developer", "employer"));

postRouter.get("/", getFeedPostsController);

postRouter.post(
  "/posts",
  uploadPostAttachments,
  validatePost,
  createPostController,
);

postRouter.patch("/posts/:postId", validatePost, updatePostController);

postRouter.delete("/posts/:postId", deletePostController);
postRouter.put("/posts/:postId/like", likePostController);

postRouter.delete("/posts/:postId/like", unlikePostController);
postRouter.get("/posts/:postId/comments", getPostCommentsController);

postRouter.post(
  "/posts/:postId/comments",
  validatePostComment,
  createCommentController,
);

postRouter.patch(
  "/posts/:postId/comments/:commentId",
  validatePostComment,
  updateCommentController,
);

postRouter.delete(
  "/posts/:postId/comments/:commentId",
  deleteCommentController,
);

postRouter.get(
  "/posts/:postId/attachments/:attachmentId",
  getPostAttachmentController,
);

module.exports = { postRouter };
