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
const {
  applyForJobController,
  getMyApplicationsController,
  withdrawApplicationController,
  getJobApplicantsController,
  updateApplicationStatusController,
  downloadApplicationResumeController,
} = require("../controllers/jobApplication.controller");
const {
  saveJobController,
  unsaveJobController,
  getSavedJobsController,
} = require("../controllers/savedJob.controller");

const {
  validateJobApplication,
} = require("../validators/jobApplication.validator");

const { validateCreateJob } = require("../validators/job.validator");

const requireAuth = require("../middlewares/auth.middleware");
const allowRoles = require("../middlewares/role.middleware");
const { uploadResume } = require("../middlewares/resumeUpload.middleware");

const jobRouter = express.Router();

jobRouter.use(requireAuth);

// Developer routes
jobRouter.use(["/browse", "/applications", "/saved"], allowRoles("developer"));

jobRouter.get("/browse", getPublishedJobsController);
jobRouter.get("/browse/:jobId", getJobDetailsController);
jobRouter.post(
  "/browse/:jobId/apply",
  uploadResume,
  validateJobApplication,
  applyForJobController,
);

jobRouter.get("/applications", getMyApplicationsController);

jobRouter.patch(
  "/applications/:applicationId/withdraw",
  withdrawApplicationController,
);
jobRouter.get("/:jobId/applications", getJobApplicantsController);

jobRouter.patch(
  "/:jobId/applications/:applicationId/status",
  updateApplicationStatusController,
);

jobRouter.get("/saved", getSavedJobsController);
jobRouter.post("/saved/:jobId", saveJobController);
jobRouter.delete("/saved/:jobId", unsaveJobController);

// Employer routes
jobRouter.use(allowRoles("employer"));

jobRouter.post("/", validateCreateJob, createJobController);
jobRouter.get("/employer", getEmployerJobsController);
jobRouter.put("/:jobId", validateCreateJob, updateJobController);
jobRouter.patch("/:jobId/publish", publishJobController);
jobRouter.patch("/:jobId/close", closeJobController);
jobRouter.get("/:jobId/applications", getJobApplicantsController);
jobRouter.patch(
  "/:jobId/applications/:applicationId/status",
  updateApplicationStatusController,
);

jobRouter.get(
  "/:jobId/applications/:applicationId/resume",
  downloadApplicationResumeController,
);

module.exports = { jobRouter };
