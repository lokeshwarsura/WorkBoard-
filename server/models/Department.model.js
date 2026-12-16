const mongoose = require('mongoose');

const CODE_REGEX = /^[A-Z0-9_-]{2,20}$/;

const stripInternalFields = (_doc, ret) => {
  delete ret.__v;
  return ret;
};

const departmentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Department name is required'],
      trim: true,
      minlength: [2, 'Department name must be at least 2 characters'],
      maxlength: [100, 'Department name cannot exceed 100 characters'],
    },
    code: {
      type: String,
      required: [true, 'Department code is required'],
      unique: true,
      uppercase: true,
      trim: true,
      match: [
        CODE_REGEX,
        'Department code must be 2–20 characters (A-Z, 0-9, _ or -)',
      ],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
      default: '',
    },
    departmentHead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    toJSON: { transform: stripInternalFields },
    toObject: { transform: stripInternalFields },
  }
);

// Case-insensitive unique constraint on department name (e.g. "Engineering" vs "engineering")
departmentSchema.index(
  { name: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } }
);
departmentSchema.index({ isActive: 1, name: 1 });

const Department = mongoose.model('Department', departmentSchema);

module.exports = Department;
