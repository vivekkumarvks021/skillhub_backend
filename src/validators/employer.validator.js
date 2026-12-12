const COMPANY_SIZES = [
  "1-10",
  "11-50",
  "51-200",
  "201-500",
  "501-1000",
  "1000+",
];

const VERIFICATION_STATUSES = ["pending", "approved", "rejected"];

const isValidEmail = (email) =>
  typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const isValidString = (value, min, max) =>
  typeof value === "string" &&
  value.trim().length >= min &&
  value.trim().length <= max;

const validateEmployerRegistration = (req, res, next) => {
  const { name, email, password, designation, phone, company } = req.body || {};

  const errors = [];

  if (!isValidString(name, 2, 100)) {
    errors.push("Name must be between 2 and 100 characters");
  }

  if (!isValidEmail(email?.trim?.())) {
    errors.push("Invalid work email");
  }

  if (
    typeof password !== "string" ||
    password.length < 8 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    errors.push(
      "Password must have at least 8 characters and at most 72 bytes",
    );
  }

  if (!isValidString(designation, 2, 100)) {
    errors.push("Invalid designation");
  }

  if (
    phone !== undefined &&
    (typeof phone !== "string" || !/^\+?[0-9]{10,15}$/.test(phone.trim()))
  ) {
    errors.push("Invalid phone number");
  }

  if (!company || typeof company !== "object" || Array.isArray(company)) {
    errors.push("Company details are required");
  } else {
    if (!isValidString(company.name, 2, 150)) {
      errors.push("Invalid company name");
    }

    if (!isValidString(company.industry, 2, 100)) {
      errors.push("Invalid industry");
    }

    if (!COMPANY_SIZES.includes(company.companySize)) {
      errors.push("Invalid company size");
    }

    if (!isValidString(company.headquarters, 2, 150)) {
      errors.push("Invalid headquarters");
    }

    if (
      company.description !== undefined &&
      (typeof company.description !== "string" ||
        company.description.trim().length > 2000)
    ) {
      errors.push("Invalid company description");
    }

    if (
      company.foundedYear !== undefined &&
      (!Number.isInteger(company.foundedYear) ||
        company.foundedYear < 1800 ||
        company.foundedYear > new Date().getFullYear())
    ) {
      errors.push("Invalid founded year");
    }

    try {
      if (typeof company.website !== "string") {
        throw new Error("Invalid website");
      }

      const website = new URL(company.website);

      if (
        !["http:", "https:"].includes(website.protocol) ||
        !website.hostname.includes(".") ||
        website.username ||
        website.password
      ) {
        throw new Error("Invalid website");
      }
    } catch {
      errors.push("Invalid company website");
    }
  }

  if (errors.length) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  next();
};

const validateEmployerListQuery = (req, res, next) => {
  const { page = "1", limit = "10", search = "", status } = req.query;

  const errors = [];

  const isPositiveInteger = (value) =>
    typeof value === "string" &&
    /^\d+$/.test(value) &&
    Number.isSafeInteger(Number(value)) &&
    Number(value) > 0;

  if (!isPositiveInteger(page)) {
    errors.push("Page must be a positive integer");
  }

  if (!isPositiveInteger(limit) || Number(limit) > 100) {
    errors.push("Limit must be between 1 and 100");
  }

  if (typeof search !== "string" || search.trim().length > 100) {
    errors.push("Search must not exceed 100 characters");
  }

  if (status !== undefined && !VERIFICATION_STATUSES.includes(status)) {
    errors.push("Invalid verification status");
  }

  if (errors.length) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  const skip = (Number(page) - 1) * Number(limit);

  if (!Number.isSafeInteger(skip)) {
    return res.status(400).json({
      success: false,
      message: "Pagination offset is too large",
    });
  }

  req.validatedQuery = {
    page: Number(page),
    limit: Number(limit),
    search: search.trim(),
    status,
  };

  next();
};

const validateEmployerVerification = (req, res, next) => {
  const { employerId } = req.params;

  const { status, rejectionReason, expectedUpdatedAt } = req.body || {};

  const errors = [];

  if (!/^[a-fA-F0-9]{24}$/.test(employerId)) {
    errors.push("Invalid employer ID");
  }

  if (!["approved", "rejected"].includes(status)) {
    errors.push("Status must be approved or rejected");
  }

  if (status === "rejected") {
    if (
      typeof rejectionReason !== "string" ||
      rejectionReason.trim().length < 10 ||
      rejectionReason.trim().length > 500
    ) {
      errors.push("Rejection reason must be between 10 and 500 characters");
    }
  }

  // New: Validate expectedUpdatedAt
  if (
    typeof expectedUpdatedAt !== "string" ||
    !Number.isFinite(Date.parse(expectedUpdatedAt))
  ) {
    errors.push("Valid expectedUpdatedAt is required");
  }

  if (errors.length) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  req.validatedBody = {
    status,
    rejectionReason: status === "rejected" ? rejectionReason.trim() : "",

    // New: Convert timestamp string into Date object
    expectedUpdatedAt: new Date(expectedUpdatedAt),
  };

  next();
};

// const validateEmployerProfileUpdate = (req, res, next) => {
//   const body = req.body;

//   if (!body || typeof body !== "object" || Array.isArray(body)) {
//     return res.status(400).json({
//       success: false,
//       message: "Invalid request body",
//     });
//   }

//   const allowedFields = ["name", "designation", "phone"];
//   const fields = Object.keys(body);

//   const errors = [];
//   const validatedBody = {};

//   if (!fields.length) {
//     errors.push("At least one field is required");
//   }

//   const invalidFields = fields.filter(
//     (field) => !allowedFields.includes(field),
//   );

//   console.log("Invalid Fields", invalidFields);

//   if (invalidFields.length) {
//     errors.push(`Fields cannot be updated: ${invalidFields.join(", ")}`);
//   }

//   if ("name" in body) {
//     if (!isValidString(body.name, 2, 100)) {
//       errors.push("Name must be between 2 and 100 characters");
//     } else {
//       validatedBody.name = body.name.trim();
//     }
//   }

//   if ("designation" in body) {
//     if (!isValidString(body.designation, 2, 100)) {
//       errors.push("Designation must be between 2 and 100 characters");
//     } else {
//       validatedBody.designation = body.designation.trim();
//     }
//   }

//   if ("phone" in body) {
//     if (
//       typeof body.phone !== "string" ||
//       (body.phone.trim() !== "" && !/^\+?[0-9]{10,15}$/.test(body.phone.trim()))
//     ) {
//       errors.push("Invalid phone number");
//     } else {
//       validatedBody.phone = body.phone.trim();
//     }
//   }

//   if (errors.length) {
//     return res.status(400).json({
//       success: false,
//       message: "Validation failed",
//       errors,
//     });
//   }

//   req.validatedBody = validatedBody;
//   expectedUpdatedAt: (new Date(expectedUpdatedAt), next());
// };

const validateUpdateEmployerProfile = (req, res, next) => {
  const { body } = req;

  const allowedFields = ["name", "designation", "phone", "companyInformation"];

  const allowedCompanyFields = [
    "name",
    "website",
    "industry",
    "companySize",
    "headquarters",
    "foundedYear",
    "description",
  ];

  const fail = (message) => {
    const error = new Error(message);
    error.statusCode = 400;
    return next(error);
  };

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return fail("Invalid request body");
  }

  const invalidFields = Object.keys(body).filter(
    (field) => !allowedFields.includes(field),
  );

  if (invalidFields.length) {
    return fail(`Fields cannot be updated: ${invalidFields.join(", ")}`);
  }

  const { name, designation, phone, companyInformation } = body;

  // Validate personal information
  for (const [field, value] of Object.entries({
    name,
    designation,
    phone,
  })) {
    if (value === undefined) continue;

    if (typeof value !== "string" || (field !== "phone" && !value.trim())) {
      return fail(`Invalid ${field}`);
    }

    body[field] = value.trim();
  }

  // Validate company information
  if (companyInformation !== undefined) {
    if (
      !companyInformation ||
      typeof companyInformation !== "object" ||
      Array.isArray(companyInformation)
    ) {
      return fail("Invalid company information");
    }

    for (const [field, value] of Object.entries(companyInformation)) {
      if (!allowedCompanyFields.includes(field)) {
        return fail(`Company field cannot be updated: ${field}`);
      }

      if (field === "foundedYear") {
        if (
          !Number.isInteger(value) ||
          value < 1800 ||
          value > new Date().getFullYear()
        ) {
          return fail("Invalid founded year");
        }
      } else {
        if (
          typeof value !== "string" ||
          (field !== "description" && !value.trim())
        ) {
          return fail(`Invalid company ${field}`);
        }

        companyInformation[field] = value.trim();
      }
    }

    const companySizes = [
      "1-10",
      "11-50",
      "51-200",
      "201-500",
      "501-1000",
      "1000+",
    ];

    if (
      companyInformation.companySize !== undefined &&
      !companySizes.includes(companyInformation.companySize)
    ) {
      return fail("Invalid company size");
    }
  }

  return next();
};

module.exports = {
  validateEmployerRegistration,
  validateEmployerListQuery,
  validateEmployerVerification,
  // validateEmployerProfileUpdate,
  validateUpdateEmployerProfile,
};
