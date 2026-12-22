const {
  saveJob,
  unsaveJob,
  getSavedJobs,
} = require("../services/savedJob.service");

const saveJobController = async (req, res, next) => {
  try {
    const data = await saveJob(req.user._id, req.params.jobId);

    res.status(200).json({
      success: true,
      message: "Job saved successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

const unsaveJobController = async (req, res, next) => {
  try {
    const data = await unsaveJob(req.user._id, req.params.jobId);

    res.status(200).json({
      success: true,
      message: "Job removed from saved jobs",
      data,
    });
  } catch (error) {
    next(error);
  }
};

const getSavedJobsController = async (req, res, next) => {
  try {
    const data = await getSavedJobs(req.user._id, req.query);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  saveJobController,
  unsaveJobController,
  getSavedJobsController,
};
