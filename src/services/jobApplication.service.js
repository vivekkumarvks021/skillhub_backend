const Job = require("../models/job.model");
const JobApplication = require("../models/jobApplication.model");
const ProfessionalProfile = require("../models/professionalProfile.model");

const {
  JOB_APPLICATION_STATUS,
  APPLICATION_ALLOWED_TRANSITIONS,
} = require("../constants/jobApplication.constants");

const {
  createHttpError,
  getPublishedJobFilter,
  getOwnedJobFilter,
} = require("../utils/job.utils");

const applyForJob = async (userId, jobId, applicationData) => {
  if (!/^[a-fA-F0-9]{24}$/.test(jobId)) {
    throw createHttpError("Invalid job ID", 400);
  }

  const [job, profile] = await Promise.all([
    Job.findOne({
      _id: jobId,
      ...getPublishedJobFilter(),
    })
      .select("_id")
      .lean(),

    ProfessionalProfile.findOne({
      user: userId,
    })
      .select("_id")
      .lean(),
  ]);

  if (!job) {
    throw createHttpError("Job is not available", 404);
  }

  if (!profile) {
    throw createHttpError(
      "Create your professional profile before applying",
      400,
    );
  }

  try {
    return await JobApplication.create({
      ...applicationData,
      job: jobId,
      applicant: userId,
      professionalProfile: profile._id,
      status: JOB_APPLICATION_STATUS.APPLIED,
    });
  } catch (error) {
    if (error.code === 11000) {
      throw createHttpError("You have already applied for this job", 409);
    }

    throw error;
  }
};

const getMyApplications = async (
  userId,
  { page = 1, limit = 10, status } = {},
) => {
  page = Math.max(1, parseInt(page, 10) || 1);
  limit = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

  const filter = {
    applicant: userId,
  };

  if (status) {
    if (!Object.values(JOB_APPLICATION_STATUS).includes(status)) {
      throw createHttpError("Invalid application status", 400);
    }

    filter.status = status;
  }

  const [applications, total] = await Promise.all([
    JobApplication.find(filter)
      .populate({
        path: "job",
        select: "title company location employmentType workMode status",
        populate: {
          path: "company",
          select: "name logoUrl",
        },
      })
      .sort({ appliedAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    JobApplication.countDocuments(filter),
  ]);

  return {
    applications,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const withdrawApplication = async (userId, applicationId) => {
  if (!/^[a-fA-F0-9]{24}$/.test(applicationId)) {
    throw createHttpError("Invalid application ID", 400);
  }

  const application = await JobApplication.findOneAndUpdate(
    {
      _id: applicationId,
      applicant: userId,
      status: {
        $in: [
          JOB_APPLICATION_STATUS.APPLIED,
          JOB_APPLICATION_STATUS.UNDER_REVIEW,
          JOB_APPLICATION_STATUS.SHORTLISTED,
          JOB_APPLICATION_STATUS.INTERVIEW_SCHEDULED,
        ],
      },
    },
    {
      $set: {
        status: JOB_APPLICATION_STATUS.WITHDRAWN,
        withdrawnAt: new Date(),
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  );

  if (!application) {
    throw createHttpError("Application not found or cannot be withdrawn", 409);
  }

  return application;
};

const ensureJobOwnership = async (userId, jobId) => {
  const filter = await getOwnedJobFilter(userId, jobId);

  const job = await Job.exists(filter);

  if (!job) {
    throw createHttpError("Job not found or access denied", 404);
  }
};

const getJobApplicants = async (
  userId,
  jobId,
  { page = 1, limit = 10, status } = {},
) => {
  await ensureJobOwnership(userId, jobId);

  page = Math.max(1, parseInt(page, 10) || 1);
  limit = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

  const filter = {
    job: jobId,
  };

  if (status) {
    if (!Object.values(JOB_APPLICATION_STATUS).includes(status)) {
      throw createHttpError("Invalid application status", 400);
    }

    filter.status = status;
  }

  const [applications, total] = await Promise.all([
    JobApplication.find(filter)
      .populate("applicant", "name")
      .populate("professionalProfile", "headline skills experience education")
      .sort({ appliedAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    JobApplication.countDocuments(filter),
  ]);

  return {
    applications,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const updateApplicationStatus = async (
  userId,
  jobId,
  applicationId,
  status,
) => {
  if (!/^[a-fA-F0-9]{24}$/.test(applicationId)) {
    throw createHttpError("Invalid application ID", 400);
  }

  if (!Object.values(JOB_APPLICATION_STATUS).includes(status)) {
    throw createHttpError("Invalid application status", 400);
  }

  await ensureJobOwnership(userId, jobId);

  const application = await JobApplication.findOne({
    _id: applicationId,
    job: jobId,
  })
    .select("status updatedAt")
    .lean();

  if (!application) {
    throw createHttpError("Application not found", 404);
  }

  const allowedStatuses =
    APPLICATION_ALLOWED_TRANSITIONS[application.status] || [];

  if (!allowedStatuses.includes(status)) {
    throw createHttpError(
      `Cannot change application status from ${application.status} to ${status}`,
      409,
    );
  }

  const updatedApplication = await JobApplication.findOneAndUpdate(
    {
      _id: applicationId,
      job: jobId,
      status: application.status,
      updatedAt: application.updatedAt,
    },
    {
      $set: { status },
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  );

  if (!updatedApplication) {
    throw createHttpError(
      "Application has been modified. Please try again",
      409,
    );
  }

  return updatedApplication;
};

module.exports = {
  applyForJob,
  getMyApplications,
  withdrawApplication,
  getJobApplicants,
  updateApplicationStatus,
};
