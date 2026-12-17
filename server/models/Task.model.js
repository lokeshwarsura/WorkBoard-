const mongoose = require('mongoose');
const { TASK_STATUS, TASK_PRIORITIES } = require('../config/constants');

const TASK_STATUS_LIST = Object.values(TASK_STATUS);

const stripInternalFields = (_doc, ret) => {
  delete ret.__v;
  return ret;
};

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
      minlength: [2, 'Task title must be at least 2 characters'],
      maxlength: [200, 'Task title cannot exceed 200 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [4000, 'Description cannot exceed 4000 characters'],
      default: '',
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Project reference is required'],
    },
    assignee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Task reporter is required'],
    },
    priority: {
      type: String,
      enum: {
        values: TASK_PRIORITIES,
        message: `Task priority must be one of: ${TASK_PRIORITIES.join(', ')}`,
      },
      default: 'medium',
    },
    status: {
      type: String,
      enum: {
        values: TASK_STATUS_LIST,
        message: `Task status must be one of: ${TASK_STATUS_LIST.join(', ')}`,
      },
      default: TASK_STATUS.TODO,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    estimatedHours: {
      type: Number,
      default: 0,
      min: [0, 'Estimated hours cannot be negative'],
      max: [1000, 'Estimated hours cannot exceed 1000'],
    },
    actualHours: {
      type: Number,
      default: 0,
      min: [0, 'Actual hours cannot be negative'],
      max: [1000, 'Actual hours cannot exceed 1000'],
    },
    tags: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 10,
        message: 'A task can have at most 10 tags',
      },
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true, transform: stripInternalFields },
    toObject: { virtuals: true, transform: stripInternalFields },
  }
);

taskSchema.pre('validate', function normalizeTagsAndCompletion(next) {
  if (Array.isArray(this.tags)) {
    const unique = [];
    const seen = new Set();
    for (const raw of this.tags) {
      if (typeof raw !== 'string') continue;
      const clean = raw.trim().toLowerCase().slice(0, 30);
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        unique.push(clean);
      }
    }
    this.tags = unique;
  }

  if (this.status === TASK_STATUS.DONE) {
    if (!this.completedAt) {
      this.completedAt = new Date();
    }
  } else {
    this.completedAt = null;
  }

  next();
});

taskSchema.index({ project: 1, status: 1, createdAt: -1 });
taskSchema.index({ assignee: 1, status: 1, dueDate: 1 });
taskSchema.index({ reporter: 1, createdAt: -1 });
taskSchema.index({ priority: 1, status: 1, dueDate: 1 });

const Task = mongoose.model('Task', taskSchema);

module.exports = Task;
