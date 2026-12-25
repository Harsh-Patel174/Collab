import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
    type: {
      type: String,
      enum: [
        'task_assigned',
        'task_comment',
        'task_status',
        'chat_message',
        'mention',
        'workspace_invite',
        'role_updated',
      ],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, default: '', trim: true },
    entityType: {
      type: String,
      enum: ['task', 'chat', 'workspace', 'project'],
      default: 'task',
    },
    entityId: { type: String, default: null },
    read: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

const NOTIFICATION_TTL_SECONDS = 10 * 24 * 60 * 60; // Auto-delete after 10 days

notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: NOTIFICATION_TTL_SECONDS });

export const Notification = mongoose.model('Notification', notificationSchema);
