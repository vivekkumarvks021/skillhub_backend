const mongoose = require("mongoose");

const experienceSchema = new mongoose.Schema({
  designation: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
  },
  companyName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 150,
  },
  employmentType: {
    type: String,
    enum: ["full-time", "part-time", "contract", "internship", "freelance"],
    default: "full-time",
  },
  location: {
    type: String,
    trim: true,
    maxlength: 150,
    default: "",
  },
  startDate: {
    type: Date,
    required: true,
  },
  endDate: {
    type: Date,
    default: null,
  },
  isCurrentlyWorking: {
    type: Boolean,
    default: false,
  },
  description: {
    type: String,
    trim: true,
    maxlength: 2000,
    default: "",
  },
});

const educationSchema = new mongoose.Schema({
  institution: {
    type: String,
    required: true,
    trim: true,
    maxlength: 150,
  },
  degree: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
  },
  fieldOfStudy: {
    type: String,
    trim: true,
    maxlength: 100,
    default: "",
  },
  startDate: {
    type: Date,
    required: true,
  },
  endDate: {
    type: Date,
    default: null,
  },
  description: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: "",
  },
});

const professionalProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      immutable: true,
    },

    headline: {
      type: String,
      required: true,
      trim: true,
      maxlength: 220,
    },

    about: {
      type: String,
      trim: true,
      maxlength: 2600,
      default: "",
    },

    profileImageUrl: {
      type: String,
      trim: true,
      default: "",
    },

    coverImageUrl: {
      type: String,
      trim: true,
      default: "",
    },

    location: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    skills: {
      type: [
        {
          type: String,
          trim: true,
          maxlength: 80,
        },
      ],
      default: [],
    },

    experience: {
      type: [experienceSchema],
      default: [],
    },

    education: {
      type: [educationSchema],
      default: [],
    },

    socialLinks: {
      linkedin: {
        type: String,
        trim: true,
        default: "",
      },
      github: {
        type: String,
        trim: true,
        default: "",
      },
      portfolio: {
        type: String,
        trim: true,
        default: "",
      },
    },

    openToWork: {
      type: Boolean,
      default: false,
    },

    isPublic: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    optimisticConcurrency: true,
  },
);

module.exports = mongoose.model(
  "ProfessionalProfile",
  professionalProfileSchema,
);
