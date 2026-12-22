const Job = require("../models/job.model");
const SavedJob = require("../models/savedJob.model");

const {
  createHttpError,
  getPublishedJobFilter,
} = require("../utils/job.utils");

const { JOB_STATUS } = require("../constants/job.constants");

const validateJobId = (jobId) => {
  if (!/^[a-fA-F0-9]{24}$/.test(jobId)) {
    throw createHttpError("Invalid job ID", 400);
  }
};

const saveJob = async (userId, jobId) => {
  validateJobId(jobId);

  const job = await Job.exists({
    _id: jobId,
    ...getPublishedJobFilter(),
  });

  if (!job) {
    throw createHttpError("Job is not available", 404);
  }

  try {
    await SavedJob.updateOne(
      {
        user: userId,
        job: jobId,
      },
      {
        $setOnInsert: {
          user: userId,
          job: jobId,
        },
      },
      {
        upsert: true,
      },
    );
  } catch (error) {
    if (error.code !== 11000) {
      throw error;
    }
  }

  return {
    jobId,
    isSaved: true,
  };
};

const unsaveJob = async (userId, jobId) => {
  validateJobId(jobId);

  await SavedJob.deleteOne({
    user: userId,
    job: jobId,
  });

  return {
    jobId,
    isSaved: false,
  };
};

const getSavedJobs = async (userId, { page = 1, limit = 10 } = {}) => {
  page = Math.max(1, parseInt(page, 10) || 1);
  limit = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

  const filter = {
    user: userId,
  };

  const [savedJobs, total] = await Promise.all([
    SavedJob.find(filter)
      .populate({
        path: "job",
        select:
          "title company location workMode employmentType experience skills status publishedAt applicationDeadline",
        populate: {
          path: "company",
          select: "name logoUrl",
        },
      })
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    SavedJob.countDocuments(filter),
  ]);

  return {
    savedJobs: savedJobs.map((item) => ({
      ...item,
      isAvailable:
        item.job?.status === JOB_STATUS.PUBLISHED &&
        (!item.job.applicationDeadline ||
          new Date(item.job.applicationDeadline) > new Date()),
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

module.exports = {
  saveJob,
  unsaveJob,
  getSavedJobs,
};
