const express = require("express");

const {
  createJobController,
  getEmployerJobsController,
  updateJobController,
  publishJobController,
  closeJobController,
} = require("../controllers/job.controller");

const { validateCreateJob } = require("../validators/job.validator");

// Adjust imports according to existing middleware paths
const requireAuth = require("../middlewares/auth.middleware");
const allowRoles = require("../middlewares/role.middleware");

const jobRouter = express.Router();

jobRouter.use(requireAuth, allowRoles("employer"));

jobRouter.post("/", validateCreateJob, createJobController);

jobRouter.get("/employer", getEmployerJobsController);

jobRouter.put("/:jobId", validateCreateJob, updateJobController);

jobRouter.patch("/:jobId/publish", publishJobController);

jobRouter.patch("/:jobId/close", closeJobController);

module.exports = { jobRouter };
