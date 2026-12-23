const { JOB_STATUS } = require("../constants/job.constants");
const EmployerProfile = require("../models/employerProfile.model");
const createHttpError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const getPublishedJobFilter = () => ({
  status: JOB_STATUS.PUBLISHED,
  $or: [
    { applicationDeadline: null },
    { applicationDeadline: { $gt: new Date() } },
  ],
});

const getApprovedEmployer = async (userId) => {
  const employer = await EmployerProfile.findOne({
    user: userId,
    verificationStatus: "approved",
  })
    .select("company")
    .lean();

  if (!employer || !employer.company) {
    throw createHttpError("Employer is not verified", 403);
  }

  return employer;
};

const getOwnedJobFilter = async (userId, jobId) => {
  if (!/^[a-fA-F0-9]{24}$/.test(jobId)) {
    throw createHttpError("Invalid job ID", 400);
  }

  const employer = await getApprovedEmployer(userId);

  return {
    _id: jobId,
    postedBy: userId,
    company: employer.company,
  };
};

module.exports = {
  createHttpError,
  getPublishedJobFilter,
  getApprovedEmployer,
  getOwnedJobFilter,
};
