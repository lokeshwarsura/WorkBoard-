const mongoose = require('mongoose');
const { ATTENDANCE_STATUS } = require('../config/constants');

const ATTENDANCE_STATUS_LIST = Object.values(ATTENDANCE_STATUS);
const WORK_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const stripInternalFields = (_doc, ret) => {
  delete ret.__v;
  return ret;
};

const attendanceSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Employee reference is required'],
    },
    workDate: {
      type: String,
      required: [true, 'Work date is required'],
      trim: true,
      match: [WORK_DATE_REGEX, 'Work date must be in YYYY-MM-DD format'],
    },
    checkInAt: {
      type: Date,
      required: [true, 'Check-in timestamp is required'],
    },
    checkOutAt: {
      type: Date,
      default: null,
    },
    workDurationMinutes: {
      type: Number,
      default: 0,
      min: [0, 'Work duration cannot be negative'],
    },
    status: {
      type: String,
      enum: {
        values: ATTENDANCE_STATUS_LIST,
        message: `Attendance status must be one of: ${ATTENDANCE_STATUS_LIST.join(', ')}`,
      },
      default: ATTENDANCE_STATUS.PRESENT,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
      default: '',
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true, transform: stripInternalFields },
    toObject: { virtuals: true, transform: stripInternalFields },
  }
);

attendanceSchema.pre('validate', function validateCheckOutOrder(next) {
  if (this.checkOutAt && this.checkInAt && this.checkOutAt < this.checkInAt) {
    this.invalidate(
      'checkOutAt',
      'Check-out timestamp cannot be earlier than check-in timestamp'
    );
  }
  next();
});

// Guarantee at most one attendance record per employee per company workday
attendanceSchema.index({ employee: 1, workDate: 1 }, { unique: true });
attendanceSchema.index({ workDate: -1, status: 1 });
attendanceSchema.index({ workDate: -1, checkInAt: -1, _id: 1 });
attendanceSchema.index({ employee: 1, checkInAt: -1 });

const Attendance = mongoose.model('Attendance', attendanceSchema);

module.exports = Attendance;
