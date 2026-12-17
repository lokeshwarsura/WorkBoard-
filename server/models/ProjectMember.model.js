const mongoose = require('mongoose');
const { PROJECT_MEMBER_ROLES } = require('../config/constants');

const stripInternalFields = (_doc, ret) => {
  delete ret.__v;
  return ret;
};

const projectMemberSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Project reference is required'],
    },
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Employee reference is required'],
    },
    role: {
      type: String,
      enum: {
        values: PROJECT_MEMBER_ROLES,
        message: `Project member role must be one of: ${PROJECT_MEMBER_ROLES.join(', ')}`,
      },
      default: 'member',
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true, transform: stripInternalFields },
    toObject: { virtuals: true, transform: stripInternalFields },
  }
);

projectMemberSchema.index({ project: 1, employee: 1 }, { unique: true });
projectMemberSchema.index({ project: 1, isActive: 1, role: 1 });
projectMemberSchema.index({ employee: 1, isActive: 1 });

const ProjectMember = mongoose.model('ProjectMember', projectMemberSchema);

module.exports = ProjectMember;
