const Job = require("../models/job.model");
const EmployerProfile = require("../models/employerProfile.model");

const { JOB_STATUS } = require("../constants/job.constants");

const createHttpError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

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

const createJob = async (userId, jobData) => {
  const employer = await EmployerProfile.findOne({
    user: userId,
    verificationStatus: "approved",
  })
    .select("company")
    .lean();

  if (!employer || !employer.company) {
    const error = new Error("Only verified employers can create jobs");

    error.statusCode = 403;
    throw error;
  }

  const job = await Job.create({
    ...jobData,
    company: employer.company,
    postedBy: userId,
    status: JOB_STATUS.DRAFT,
  });

  return job;
};

const getEmployerJobs = async (
  userId,
  { page = 1, limit = 10, status, search = "" } = {},
) => {
  const employer = await getApprovedEmployer(userId);

  page = Math.max(1, parseInt(page, 10) || 1);
  limit = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

  const filter = {
    postedBy: userId,
    company: employer.company,
  };

  if (status) {
    if (!Object.values(JOB_STATUS).includes(status)) {
      throw createHttpError("Invalid job status", 400);
    }

    filter.status = status;
  }

  if (typeof search !== "string" || search.length > 100) {
    throw createHttpError("Invalid search value", 400);
  }

  if (search.trim()) {
    const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    filter.title = {
      $regex: escapedSearch,
      $options: "i",
    };
  }

  const [jobs, total] = await Promise.all([
    Job.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    Job.countDocuments(filter),
  ]);

  return {
    jobs,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const updateJob = async (userId, jobId, jobData) => {
  const filter = await getOwnedJobFilter(userId, jobId);

  const { location, salary, applicationDeadline, ...fields } = jobData;

  const update = { $set: fields };
  const unset = {};

  for (const [key, value] of Object.entries({
    location,
    salary,
    applicationDeadline,
  })) {
    if (value === undefined) {
      unset[key] = 1;
    } else {
      update.$set[key] = value;
    }
  }

  if (Object.keys(unset).length) {
    update.$unset = unset;
  }

  const job = await Job.findOneAndUpdate(
    {
      ...filter,
      status: {
        $in: [JOB_STATUS.DRAFT, JOB_STATUS.PUBLISHED],
      },
    },
    update,
    {
      returnDocument: "after",
      runValidators: true,
    },
  );

  if (!job) {
    throw createHttpError("Job not found or cannot be edited", 404);
  }

  return job;
};

const publishJob = async (userId, jobId) => {
  const filter = await getOwnedJobFilter(userId, jobId);

  const job = await Job.findOneAndUpdate(
    {
      ...filter,
      status: JOB_STATUS.DRAFT,
      $or: [
        { applicationDeadline: null },
        { applicationDeadline: { $gt: new Date() } },
      ],
    },
    {
      $set: {
        status: JOB_STATUS.PUBLISHED,
        publishedAt: new Date(),
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  );

  if (!job) {
    throw createHttpError(
      "Job not found, already published, closed or expired",
      409,
    );
  }

  return job;
};

const closeJob = async (userId, jobId) => {
  const filter = await getOwnedJobFilter(userId, jobId);

  const job = await Job.findOneAndUpdate(
    {
      ...filter,
      status: JOB_STATUS.PUBLISHED,
    },
    {
      $set: {
        status: JOB_STATUS.CLOSED,
        closedAt: new Date(),
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  );

  if (!job) {
    throw createHttpError("Job not found or cannot be closed", 409);
  }

  return job;
};

module.exports = {
  createJob,
  getEmployerJobs,
  updateJob,
  publishJob,
  closeJob,
};
