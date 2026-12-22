const mongoose = require("mongoose");

const {
  JOB_APPLICATION_STATUS,
} = require("../constants/jobApplication.constants");

const jobApplicationSchema = new mongoose.Schema(
  {
    job: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Job",
      required: true,
      immutable: true,
    },

    applicant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    professionalProfile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProfessionalProfile",
      required: true,
    },

    resumeUrl: {
      type: String,
      trim: true,
      maxlength: 2048,
      default: "",
    },

    coverLetter: {
      type: String,
      trim: true,
      maxlength: 3000,
      default: "",
    },

    status: {
      type: String,
      enum: Object.values(JOB_APPLICATION_STATUS),
      default: JOB_APPLICATION_STATUS.APPLIED,
    },

    appliedAt: {
      type: Date,
      default: Date.now,
    },

    withdrawnAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

jobApplicationSchema.index({ job: 1, applicant: 1 }, { unique: true });

jobApplicationSchema.index({ applicant: 1, appliedAt: -1 });
jobApplicationSchema.index({ job: 1, status: 1, appliedAt: -1 });

module.exports = mongoose.model("JobApplication", jobApplicationSchema);
