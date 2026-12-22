const {
  JOB_EMPLOYMENT_TYPE,
  JOB_WORK_MODE,
} = require("../constants/job.constants");

const validateCreateJob = (req, res, next) => {
  const {
    title,
    description,
    skills,
    employmentType,
    workMode,
    location,
    experience,
    salary,
    vacancies,
    applicationDeadline,
  } = req.body || {};

  const errors = [];

  if (typeof title !== "string" || !title.trim() || title.length > 150) {
    errors.push("Valid job title is required");
  }

  if (
    typeof description !== "string" ||
    !description.trim() ||
    description.length > 15000
  ) {
    errors.push("Valid job description is required");
  }

  if (
    !Array.isArray(skills) ||
    !skills.length ||
    skills.some((skill) => typeof skill !== "string" || !skill.trim())
  ) {
    errors.push("At least one valid skill is required");
  }

  if (!Object.values(JOB_EMPLOYMENT_TYPE).includes(employmentType)) {
    errors.push("Invalid employment type");
  }

  if (!Object.values(JOB_WORK_MODE).includes(workMode)) {
    errors.push("Invalid work mode");
  }

  if (
    (workMode !== JOB_WORK_MODE.REMOTE || location !== undefined) &&
    (typeof location !== "string" || !location.trim() || location.length > 150)
  ) {
    errors.push("Valid job location is required");
  }

  if (
    !experience ||
    !Number.isFinite(experience.min) ||
    !Number.isFinite(experience.max) ||
    experience.min < 0 ||
    experience.max < experience.min
  ) {
    errors.push("Invalid experience range");
  }

  if (salary !== undefined) {
    if (
      !salary ||
      typeof salary !== "object" ||
      !Number.isFinite(salary.min) ||
      !Number.isFinite(salary.max) ||
      salary.min < 0 ||
      salary.max < salary.min ||
      (salary.isDisclosed !== undefined &&
        typeof salary.isDisclosed !== "boolean")
    ) {
      errors.push("Invalid salary information");
    }
  }

  if (
    vacancies !== undefined &&
    (!Number.isInteger(vacancies) || vacancies < 1)
  ) {
    errors.push("Vacancies must be a positive integer");
  }

  if (
    applicationDeadline !== undefined &&
    (typeof applicationDeadline !== "string" ||
      Number.isNaN(Date.parse(applicationDeadline)) ||
      new Date(applicationDeadline).getTime() <= Date.now())
  ) {
    errors.push("Application deadline must be a future date");
  }

  if (errors.length) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  req.validatedJobData = {
    title: title.trim(),
    description: description.trim(),
    skills: [...new Set(skills.map((skill) => skill.trim()))],
    employmentType,
    workMode,
    location: location?.trim(),
    experience: {
      min: experience.min,
      max: experience.max,
    },
    ...(salary && {
      salary: {
        min: salary.min,
        max: salary.max,
        currency: "INR",
        isDisclosed: salary.isDisclosed ?? false,
      },
    }),
    vacancies: vacancies ?? 1,
    applicationDeadline,
  };

  next();
};

module.exports = { validateCreateJob };
