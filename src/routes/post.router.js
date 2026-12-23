const express = require("express");

const requireAuth = require("../middlewares/auth.middleware");
const allowRoles = require("../middlewares/role.middleware");

const { validatePost } = require("../validators/post.validator");

const {
  createPostController,
  getFeedPostsController,
  updatePostController,
  deletePostController,
} = require("../controllers/post.controller");

const postRouter = express.Router();

postRouter.use(requireAuth, allowRoles("developer", "employer"));

postRouter.get("/", getFeedPostsController);

postRouter.post("/posts", validatePost, createPostController);

postRouter.patch("/posts/:postId", validatePost, updatePostController);

postRouter.delete("/posts/:postId", deletePostController);

module.exports = { postRouter };
