const {
  createJob,
  getEmployerJobs,
  updateJob,
  publishJob,
  closeJob,
  getJobDetails,
  getPublishedJobs,
} = require("../services/job.service");

const createJobController = async (req, res, next) => {
  try {
    const job = await createJob(req.user._id, req.validatedJobData);

    return res.status(201).json({
      success: true,
      message: "Job created successfully",
      data: job,
    });
  } catch (error) {
    next(error);
  }
};

const getEmployerJobsController = async (req, res, next) => {
  try {
    const data = await getEmployerJobs(req.user._id, req.query);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

const updateJobController = async (req, res, next) => {
  try {
    const job = await updateJob(
      req.user._id,
      req.params.jobId,
      req.validatedJobData,
    );

    res.status(200).json({
      success: true,
      message: "Job updated successfully",
      data: job,
    });
  } catch (error) {
    next(error);
  }
};

const publishJobController = async (req, res, next) => {
  try {
    const job = await publishJob(req.user._id, req.params.jobId);

    res.status(200).json({
      success: true,
      message: "Job published successfully",
      data: job,
    });
  } catch (error) {
    next(error);
  }
};

const closeJobController = async (req, res, next) => {
  try {
    const job = await closeJob(req.user._id, req.params.jobId);

    res.status(200).json({
      success: true,
      message: "Job closed successfully",
      data: job,
    });
  } catch (error) {
    next(error);
  }
};

const getPublishedJobsController = async (req, res, next) => {
  try {
    const data = await getPublishedJobs(req.user._id, req.query);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

const getJobDetailsController = async (req, res, next) => {
  try {
    const job = await getJobDetails(req.user._id, req.params.jobId);

    res.status(200).json({
      success: true,
      data: job,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createJobController,
  getEmployerJobsController,
  updateJobController,
  publishJobController,
  closeJobController,
  getPublishedJobsController,
  getJobDetailsController,
};
