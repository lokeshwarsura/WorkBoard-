const mongoose = require('mongoose');
const {
  EMPLOYMENT_TYPES,
  EMPLOYMENT_STATUS,
  DEFAULT_WORKLOAD_LIMIT,
} = require('../config/constants');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMPLOYEE_ID_REGEX = /^[A-Z0-9_-]{3,20}$/;
const EMPLOYMENT_STATUS_LIST = Object.values(EMPLOYMENT_STATUS);

const addressSchema = new mongoose.Schema(
  {
    street: { type: String, trim: true, maxlength: 150, default: '' },
    city: { type: String, trim: true, maxlength: 80, default: '' },
    state: { type: String, trim: true, maxlength: 80, default: '' },
    country: { type: String, trim: true, maxlength: 80, default: '' },
    postalCode: { type: String, trim: true, maxlength: 20, default: '' },
  },
  { _id: false }
);

const stripInternalFields = (_doc, ret) => {
  delete ret.__v;
  return ret;
};

const employeeSchema = new mongoose.Schema(
  {
    employeeId: {
      type: String,
      required: [true, 'Employee ID is required'],
      unique: true,
      uppercase: true,
      trim: true,
      match: [
        EMPLOYEE_ID_REGEX,
        'Employee ID must be 3–20 characters (A-Z, 0-9, _ or -)',
      ],
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference is required'],
      unique: true,
    },
    firstName: {
      type: String,
      required: [true, 'First name is required'],
      trim: true,
      minlength: [1, 'First name is required'],
      maxlength: [60, 'First name cannot exceed 60 characters'],
    },
    lastName: {
      type: String,
      required: [true, 'Last name is required'],
      trim: true,
      minlength: [1, 'Last name is required'],
      maxlength: [60, 'Last name cannot exceed 60 characters'],
    },
    email: {
      type: String,
      required: [true, 'Work email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [EMAIL_REGEX, 'Please provide a valid email address'],
    },
    phone: {
      type: String,
      trim: true,
      maxlength: [30, 'Phone number cannot exceed 30 characters'],
      default: '',
    },
    profileImage: {
      type: String,
      trim: true,
      maxlength: [500, 'Profile image URL cannot exceed 500 characters'],
      default: '',
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: [true, 'Department is required'],
    },
    designation: {
      type: String,
      required: [true, 'Designation is required'],
      trim: true,
      minlength: [2, 'Designation must be at least 2 characters'],
      maxlength: [100, 'Designation cannot exceed 100 characters'],
    },
    employmentType: {
      type: String,
      enum: {
        values: EMPLOYMENT_TYPES,
        message: `Employment type must be one of: ${EMPLOYMENT_TYPES.join(', ')}`,
      },
      default: 'full_time',
    },
    joiningDate: {
      type: Date,
      required: [true, 'Joining date is required'],
    },
    reportingManager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    employmentStatus: {
      type: String,
      enum: {
        values: EMPLOYMENT_STATUS_LIST,
        message: `Employment status must be one of: ${EMPLOYMENT_STATUS_LIST.join(', ')}`,
      },
      default: EMPLOYMENT_STATUS.ACTIVE,
    },
    workloadLimit: {
      type: Number,
      default: DEFAULT_WORKLOAD_LIMIT,
      min: [1, 'Workload limit must be at least 1'],
      max: [25, 'Workload limit cannot exceed 25'],
    },
    address: {
      type: addressSchema,
      default: () => ({}),
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
    deletedAt: {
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

employeeSchema.virtual('fullName').get(function getFullName() {
  return `${this.firstName || ''} ${this.lastName || ''}`.trim();
});

// Prevent an employee from reporting to themselves
employeeSchema.pre('validate', function preventSelfManager(next) {
  if (
    this.reportingManager &&
    this._id &&
    String(this.reportingManager) === String(this._id)
  ) {
    this.invalidate(
      'reportingManager',
      'An employee cannot be their own reporting manager'
    );
  }
  next();
});

employeeSchema.index({ department: 1, employmentStatus: 1 });
employeeSchema.index({ reportingManager: 1 });
employeeSchema.index({ employmentStatus: 1, employmentType: 1 });
employeeSchema.index({ joiningDate: -1 });
employeeSchema.index({ isDeleted: 1, employmentStatus: 1 });
employeeSchema.index({ isDeleted: 1, joiningDate: -1 });
employeeSchema.index({ isDeleted: 1, department: 1, employmentStatus: 1 });
employeeSchema.index({
  firstName: 'text',
  lastName: 'text',
  email: 'text',
  employeeId: 'text',
  designation: 'text',
});

const Employee = mongoose.model('Employee', employeeSchema);

module.exports = Employee;
