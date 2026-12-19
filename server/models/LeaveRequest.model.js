const mongoose = require('mongoose');
const { LEAVE_TYPES, LEAVE_STATUS, ROLE_LIST } = require('../config/constants');

const LEAVE_STATUS_LIST = Object.values(LEAVE_STATUS);
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const stripInternalFields = (_doc, ret) => {
  delete ret.__v;
  return ret;
};

const toUtcDayTimestamp = (date) =>
  Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());

const leaveRequestSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Employee reference is required'],
    },
    leaveType: {
      type: String,
      required: [true, 'Leave type is required'],
      enum: {
        values: LEAVE_TYPES,
        message: `Leave type must be one of: ${LEAVE_TYPES.join(', ')}`,
      },
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required'],
    },
    endDate: {
      type: Date,
      required: [true, 'End date is required'],
    },
    totalDays: {
      type: Number,
      required: [true, 'Total leave days is required'],
      min: [1, 'Leave duration must be at least 1 day'],
    },
    reason: {
      type: String,
      required: [true, 'Reason for leave is required'],
      trim: true,
      minlength: [3, 'Reason must be at least 3 characters'],
      maxlength: [1000, 'Reason cannot exceed 1000 characters'],
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: LEAVE_STATUS_LIST,
        message: `Leave status must be one of: ${LEAVE_STATUS_LIST.join(', ')}`,
      },
      default: LEAVE_STATUS.PENDING,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    reviewedByRole: {
      type: String,
      enum: {
        values: [...ROLE_LIST, null],
        message: `Reviewed-by role must be one of: ${ROLE_LIST.join(', ')}`,
      },
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewComment: {
      type: String,
      trim: true,
      maxlength: [500, 'Review comment cannot exceed 500 characters'],
      default: '',
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true, transform: stripInternalFields },
    toObject: { virtuals: true, transform: stripInternalFields },
  }
);

leaveRequestSchema.pre('validate', function validateLeaveDates(next) {
  if (this.startDate && this.endDate) {
    const startMs = toUtcDayTimestamp(new Date(this.startDate));
    const endMs = toUtcDayTimestamp(new Date(this.endDate));

    if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
      this.invalidate('startDate', 'Leave dates must be valid dates');
      return next();
    }

    if (endMs < startMs) {
      this.invalidate('endDate', 'End date must be on or after start date');
    } else if (!this.totalDays) {
      this.totalDays = Math.floor((endMs - startMs) / MS_PER_DAY) + 1;
    }
  }
  return next();
});

leaveRequestSchema.index({ employee: 1, status: 1, startDate: 1 });
leaveRequestSchema.index({ employee: 1, createdAt: -1 });
leaveRequestSchema.index({ status: 1, createdAt: -1 });
leaveRequestSchema.index({ startDate: 1, endDate: 1, status: 1 });

const LeaveRequest = mongoose.model('LeaveRequest', leaveRequestSchema);

module.exports = LeaveRequest;
