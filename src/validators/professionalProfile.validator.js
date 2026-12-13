const { z } = require("zod");

const requiredString = (max) => z.string().trim().min(1).max(max);

const optionalString = (max) => z.string().trim().max(max).optional();

const urlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (!value) return true;

    try {
      const url = new URL(value);

      return ["http:", "https:"].includes(url.protocol);
    } catch {
      return false;
    }
  }, "Invalid URL");

const dateSchema = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(value);

  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}, "Invalid date. Expected YYYY-MM-DD");

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid ID");

const skillsSchema = z
  .array(requiredString(80))
  .max(50, "Maximum 50 skills are allowed")
  .refine((skills) => {
    const normalizedSkills = skills.map((skill) => skill.toLowerCase());

    return new Set(normalizedSkills).size === skills.length;
  }, "Duplicate skills are not allowed");

const socialLinksSchema = z
  .object({
    linkedin: urlSchema.optional(),
    github: urlSchema.optional(),
    portfolio: urlSchema.optional(),
  })
  .strict();

const createProfileSchema = z
  .object({
    headline: requiredString(220),
    location: requiredString(150),
    about: optionalString(2600),
    profileImageUrl: urlSchema.optional(),
    coverImageUrl: urlSchema.optional(),
    skills: skillsSchema.optional(),
    socialLinks: socialLinksSchema.optional(),
    openToWork: z.boolean().optional(),
    isPublic: z.boolean().optional(),
  })
  .strict();

const updateProfileSchema = createProfileSchema
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field is required",
  );

const experienceSchema = z
  .object({
    designation: requiredString(100),

    companyName: requiredString(150),

    employmentType: z
      .enum(["full-time", "part-time", "contract", "internship", "freelance"])
      .optional(),

    location: optionalString(150),

    startDate: dateSchema,

    endDate: dateSchema.nullable().optional(),

    isCurrentlyWorking: z.boolean().optional(),

    description: optionalString(2000),
  })
  .strict();

const validateExperienceDates = (data, ctx) => {
  if (data.startDate && data.endDate && data.endDate < data.startDate) {
    ctx.addIssue({
      code: "custom",
      path: ["endDate"],
      message: "End date cannot be before start date",
    });
  }

  if (data.isCurrentlyWorking && data.endDate) {
    ctx.addIssue({
      code: "custom",
      path: ["endDate"],
      message: "End date must be empty for current employment",
    });
  }
};

const createExperienceSchema = experienceSchema.superRefine(
  validateExperienceDates,
);

const updateExperienceSchema = experienceSchema
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field is required",
  )
  .superRefine(validateExperienceDates);

const educationSchema = z
  .object({
    institution: requiredString(150),
    degree: requiredString(100),
    fieldOfStudy: optionalString(100),
    startDate: dateSchema,
    endDate: dateSchema.nullable().optional(),
    description: optionalString(1000),
  })
  .strict();

const validateEducationDates = (data, ctx) => {
  if (data.startDate && data.endDate && data.endDate < data.startDate) {
    ctx.addIssue({
      code: "custom",
      path: ["endDate"],
      message: "End date cannot be before start date",
    });
  }
};

const createEducationSchema = educationSchema.superRefine(
  validateEducationDates,
);

const updateEducationSchema = educationSchema
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field is required",
  )
  .superRefine(validateEducationDates);

const updateSkillsSchema = z
  .object({
    skills: skillsSchema,
  })
  .strict();

const validate = (schema, source = "body") => {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: result.error.issues.map((issue) => {
          const field = issue.path.join(".");

          return field ? `${field}: ${issue.message}` : issue.message;
        }),
      });
    }

    req[source] = result.data;

    next();
  };
};

module.exports = {
  validateCreateProfile: validate(createProfileSchema),

  validateUpdateProfile: validate(updateProfileSchema),

  validateCreateExperience: validate(createExperienceSchema),

  validateUpdateExperience: validate(updateExperienceSchema),

  validateCreateEducation: validate(createEducationSchema),

  validateUpdateEducation: validate(updateEducationSchema),

  validateUpdateSkills: validate(updateSkillsSchema),

  validateUserId: validate(
    z.object({
      userId: objectIdSchema,
    }),
    "params",
  ),

  validateSubdocumentId: validate(
    z.object({
      id: objectIdSchema,
    }),
    "params",
  ),
};
