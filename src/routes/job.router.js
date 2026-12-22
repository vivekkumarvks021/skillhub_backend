const express = require("express");

const {
  createJobController,
  getEmployerJobsController,
  updateJobController,
  publishJobController,
  closeJobController,
  getPublishedJobsController,
  getJobDetailsController,
} = require("../controllers/job.controller");

const { validateCreateJob } = require("../validators/job.validator");

const requireAuth = require("../middlewares/auth.middleware");
const allowRoles = require("../middlewares/role.middleware");

const jobRouter = express.Router();

jobRouter.use(requireAuth);

// Developer routes
jobRouter.use("/browse", allowRoles("developer"));

jobRouter.get("/browse", getPublishedJobsController);
jobRouter.get("/browse/:jobId", getJobDetailsController);

// Employer routes
jobRouter.use(allowRoles("employer"));

jobRouter.post("/", validateCreateJob, createJobController);
jobRouter.get("/employer", getEmployerJobsController);
jobRouter.put("/:jobId", validateCreateJob, updateJobController);
jobRouter.patch("/:jobId/publish", publishJobController);
jobRouter.patch("/:jobId/close", closeJobController);

module.exports = { jobRouter };
