const Job = require("../models/job.model");
const EmployerProfile = require("../models/employerProfile.model");

const {
  JOB_STATUS,
  JOB_EMPLOYMENT_TYPE,
  JOB_WORK_MODE,
} = require("../constants/job.constants");
const {
  createHttpError,
  getPublishedJobFilter,
  getApprovedEmployer,
  getOwnedJobFilter,
} = require("../utils/job.utils");
const SavedJob = require("../models/savedJob.model");
const JobApplication = require("../models/jobApplication.model");

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const formatPublicJob = (job) => {
  const { salary, ...fields } = job;

  return {
    ...fields,
    salary: salary?.isDisclosed ? salary : null,
  };
};

const attachJobViewerState = async (userId, jobs) => {
  if (!jobs.length) return [];

  const jobIds = jobs.map((job) => job._id);

  const [savedJobs, applications] = await Promise.all([
    SavedJob.find({
      user: userId,
      job: { $in: jobIds },
    })
      .select("job")
      .lean(),

    JobApplication.find({
      applicant: userId,
      job: { $in: jobIds },
    })
      .select("job status")
      .lean(),
  ]);

  const savedJobIds = new Set(savedJobs.map((item) => String(item.job)));

  const applicationMap = new Map(
    applications.map((item) => [String(item.job), item.status]),
  );

  return jobs.map((job) => {
    const jobId = String(job._id);

    return {
      ...formatPublicJob(job),
      isSaved: savedJobIds.has(jobId),
      hasApplied: applicationMap.has(jobId),
      applicationStatus: applicationMap.get(jobId) ?? null,
    };
  });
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

const getPublishedJobs = async (
  userId,
  {
    page = 1,
    limit = 12,
    search = "",
    employmentType,
    workMode,
    location = "",
    experience,
  } = {},
) => {
  page = Math.max(1, parseInt(page, 10) || 1);
  limit = Math.min(100, Math.max(1, parseInt(limit, 10) || 12));

  const filter = getPublishedJobFilter();

  if (typeof search !== "string" || search.length > 100) {
    throw createHttpError("Invalid search value", 400);
  }

  if (search.trim()) {
    const regex = {
      $regex: escapeRegex(search.trim()),
      $options: "i",
    };

    filter.$and = [
      {
        $or: [{ title: regex }, { skills: regex }],
      },
    ];
  }

  if (employmentType) {
    if (!Object.values(JOB_EMPLOYMENT_TYPE).includes(employmentType)) {
      throw createHttpError("Invalid employment type", 400);
    }

    filter.employmentType = employmentType;
  }

  if (workMode) {
    if (!Object.values(JOB_WORK_MODE).includes(workMode)) {
      throw createHttpError("Invalid work mode", 400);
    }

    filter.workMode = workMode;
  }

  if (typeof location !== "string" || location.length > 150) {
    throw createHttpError("Invalid location", 400);
  }

  if (location.trim()) {
    filter.location = {
      $regex: escapeRegex(location.trim()),
      $options: "i",
    };
  }

  if (experience !== undefined) {
    if (
      typeof experience !== "string" ||
      !experience.trim() ||
      !Number.isFinite(Number(experience)) ||
      Number(experience) < 0
    ) {
      throw createHttpError("Invalid experience", 400);
    }

    const years = Number(experience);

    filter["experience.min"] = { $lte: years };
    filter["experience.max"] = { $gte: years };
  }

  const [jobs, total] = await Promise.all([
    Job.find(filter)
      .select(
        "company title skills employmentType workMode location experience salary vacancies publishedAt applicationDeadline",
      )
      .populate("company", "name logoUrl industry")
      .sort({ publishedAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    Job.countDocuments(filter),
  ]);

  return {
    jobs: await attachJobViewerState(userId, jobs),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const getJobDetails = async (userId, jobId) => {
  if (!/^[a-fA-F0-9]{24}$/.test(jobId)) {
    throw createHttpError("Invalid job ID", 400);
  }

  const job = await Job.findOne({
    _id: jobId,
    ...getPublishedJobFilter(),
  })
    .select(
      "company title description skills employmentType workMode location experience salary vacancies publishedAt applicationDeadline",
    )
    .populate(
      "company",
      "name logoUrl industry website description headquarters companySize",
    )
    .lean();

  if (!job) {
    throw createHttpError("Job not found or unavailable", 404);
  }

  const [result] = await attachJobViewerState(userId, [job]);

  return result;
};

module.exports = {
  createJob,
  getEmployerJobs,
  updateJob,
  publishJob,
  closeJob,
  getPublishedJobs,
  getJobDetails,
};
