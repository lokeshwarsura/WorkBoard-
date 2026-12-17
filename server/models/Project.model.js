const mongoose = require('mongoose');
const { PROJECT_STATUS, PROJECT_PRIORITIES } = require('../config/constants');

const PROJECT_STATUS_LIST = Object.values(PROJECT_STATUS);
const PROJECT_CODE_REGEX = /^[A-Z0-9_-]{2,20}$/;

const stripInternalFields = (_doc, ret) => {
  delete ret.__v;
  return ret;
};

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Project name is required'],
      trim: true,
      minlength: [2, 'Project name must be at least 2 characters'],
      maxlength: [120, 'Project name cannot exceed 120 characters'],
    },
    projectCode: {
      type: String,
      required: [true, 'Project code is required'],
      unique: true,
      uppercase: true,
      trim: true,
      match: [
        PROJECT_CODE_REGEX,
        'Project code must be 2–20 characters (A-Z, 0-9, _ or -)',
      ],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [3000, 'Description cannot exceed 3000 characters'],
      default: '',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Project owner is required'],
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: [true, 'Department is required'],
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required'],
    },
    endDate: {
      type: Date,
      required: [true, 'End date is required'],
    },
    status: {
      type: String,
      enum: {
        values: PROJECT_STATUS_LIST,
        message: `Project status must be one of: ${PROJECT_STATUS_LIST.join(', ')}`,
      },
      default: PROJECT_STATUS.PLANNING,
    },
    priority: {
      type: String,
      enum: {
        values: PROJECT_PRIORITIES,
        message: `Project priority must be one of: ${PROJECT_PRIORITIES.join(', ')}`,
      },
      default: 'medium',
    },
    progress: {
      type: Number,
      default: 0,
      min: [0, 'Progress cannot be less than 0'],
      max: [100, 'Progress cannot exceed 100'],
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true, transform: stripInternalFields },
    toObject: { virtuals: true, transform: stripInternalFields },
  }
);

projectSchema.pre('validate', function validateDateOrder(next) {
  if (this.startDate && this.endDate) {
    const start = new Date(this.startDate);
    const end = new Date(this.endDate);
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
      const startDay = Date.UTC(
        start.getUTCFullYear(),
        start.getUTCMonth(),
        start.getUTCDate()
      );
      const endDay = Date.UTC(
        end.getUTCFullYear(),
        end.getUTCMonth(),
        end.getUTCDate()
      );
      if (endDay < startDay) {
        this.invalidate('endDate', 'End date must be on or after start date');
      }
    }
  }
  next();
});

projectSchema.index({ status: 1, priority: 1, endDate: 1 });
projectSchema.index({ department: 1, status: 1 });
projectSchema.index({ owner: 1, status: 1 });

const Project = mongoose.model('Project', projectSchema);

module.exports = Project;
