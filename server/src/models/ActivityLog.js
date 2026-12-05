import mongoose from 'mongoose';

const activityLogSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', index: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', index: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    actorName: { type: String, default: 'System' },
    action: { type: String, required: true },
    entityType: {
      type: String,
      enum: ['workspace', 'project', 'task', 'canvas', 'doc'],
      required: true,
    },
    entityTitle: { type: String, default: '' },
    details: { type: String, default: '' },
  },
  { timestamps: true }
);

export const ActivityLog = mongoose.model('ActivityLog', activityLogSchema);
