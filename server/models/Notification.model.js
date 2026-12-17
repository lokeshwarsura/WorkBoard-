const mongoose = require('mongoose');
const {
  NOTIFICATION_TYPE_LIST,
  NOTIFICATION_ENTITY_TYPE_LIST,
} = require('../config/constants');

const stripInternalFields = (_doc, ret) => {
  delete ret.__v;
  delete ret.dedupeKey;
  return ret;
};

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Notification recipient is required'],
    },
    type: {
      type: String,
      required: [true, 'Notification type is required'],
      enum: {
        values: NOTIFICATION_TYPE_LIST,
        message: `Notification type must be one of: ${NOTIFICATION_TYPE_LIST.join(', ')}`,
      },
    },
    title: {
      type: String,
      required: [true, 'Notification title is required'],
      trim: true,
      maxlength: [140, 'Title cannot exceed 140 characters'],
    },
    message: {
      type: String,
      required: [true, 'Notification message is required'],
      trim: true,
      maxlength: [500, 'Message cannot exceed 500 characters'],
    },
    entityType: {
      type: String,
      required: [true, 'Related entity type is required'],
      enum: {
        values: NOTIFICATION_ENTITY_TYPE_LIST,
        message: `Entity type must be one of: ${NOTIFICATION_ENTITY_TYPE_LIST.join(', ')}`,
      },
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    actionPath: {
      type: String,
      trim: true,
      maxlength: [200, 'Action path cannot exceed 200 characters'],
      default: '',
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    readAt: {
      type: Date,
      default: null,
    },
    dedupeKey: {
      type: String,
      trim: true,
      maxlength: 200,
      default: null,
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true, transform: stripInternalFields },
    toObject: { virtuals: true, transform: stripInternalFields },
  }
);

notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, dedupeKey: 1, createdAt: -1 });

const Notification = mongoose.model('Notification', notificationSchema);

module.exports = Notification;
