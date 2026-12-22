const mongoose = require("mongoose");

const {
  JOB_STATUS,
  JOB_EMPLOYMENT_TYPE,
  JOB_WORK_MODE,
} = require("../constants/job.constants");

const jobSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
    },

    postedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 15000,
    },

    skills: [
      {
        type: String,
        trim: true,
      },
    ],

    employmentType: {
      type: String,
      enum: Object.values(JOB_EMPLOYMENT_TYPE),
      required: true,
    },

    workMode: {
      type: String,
      enum: Object.values(JOB_WORK_MODE),
      required: true,
    },

    location: {
      type: String,
      trim: true,
      maxlength: 150,
    },

    experience: {
      min: {
        type: Number,
        required: true,
        min: 0,
      },
      max: {
        type: Number,
        required: true,
        min: 0,
      },
    },

    salary: {
      min: {
        type: Number,
        min: 0,
      },
      max: {
        type: Number,
        min: 0,
      },
      currency: {
        type: String,
        default: "INR",
      },
      isDisclosed: {
        type: Boolean,
        default: false,
      },
    },

    vacancies: {
      type: Number,
      min: 1,
      default: 1,
    },

    applicationDeadline: {
      type: Date,
    },

    status: {
      type: String,
      enum: Object.values(JOB_STATUS),
      default: JOB_STATUS.DRAFT,
    },

    publishedAt: {
      type: Date,
      default: null,
    },

    closedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

jobSchema.index({ status: 1, publishedAt: -1 });
jobSchema.index({ company: 1, status: 1, createdAt: -1 });
jobSchema.index({ postedBy: 1, createdAt: -1 });

module.exports = mongoose.model("Job", jobSchema);
