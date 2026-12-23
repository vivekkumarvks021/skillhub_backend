const {
  applyForJob,
  getMyApplications,
  withdrawApplication,
  getJobApplicants,
  updateApplicationStatus,
  getApplicationResume,
} = require("../services/jobApplication.service");

const applyForJobController = async (req, res, next) => {
  try {
    const application = await applyForJob(
      req.user._id,
      req.params.jobId,
      req.validatedApplicationData,
      req.file,
    );

    const data = application.toObject();

    if (data.resume) {
      delete data.resume.storageKey;
    }

    res.status(201).json({
      success: true,
      message: "Job application submitted successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

const getMyApplicationsController = async (req, res, next) => {
  try {
    const data = await getMyApplications(req.user._id, req.query);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

const withdrawApplicationController = async (req, res, next) => {
  try {
    const application = await withdrawApplication(
      req.user._id,
      req.params.applicationId,
    );

    res.status(200).json({
      success: true,
      message: "Application withdrawn successfully",
      data: application,
    });
  } catch (error) {
    next(error);
  }
};

const getJobApplicantsController = async (req, res, next) => {
  try {
    const data = await getJobApplicants(
      req.user._id,
      req.params.jobId,
      req.query,
    );

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

const updateApplicationStatusController = async (req, res, next) => {
  try {
    const application = await updateApplicationStatus(
      req.user._id,
      req.params.jobId,
      req.params.applicationId,
      req.body?.status,
    );

    res.status(200).json({
      success: true,
      message: "Application status updated successfully",
      data: application,
    });
  } catch (error) {
    next(error);
  }
};

const downloadApplicationResumeController = async (req, res, next) => {
  try {
    const { filePath, fileName } = await getApplicationResume(
      req.user._id,
      req.params.jobId,
      req.params.applicationId,
    );

    res.set("Cache-Control", "private, no-store");
    res.set("X-Content-Type-Options", "nosniff");

    res.download(filePath, fileName, (error) => {
      if (error) {
        next(error);
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  applyForJobController,
  getMyApplicationsController,
  withdrawApplicationController,
  getJobApplicantsController,
  updateApplicationStatusController,
  downloadApplicationResumeController,
};
