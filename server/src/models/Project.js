import mongoose from 'mongoose';

const statusSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    label: { type: String, required: true },
    color: { type: String, required: true },
    order: { type: Number, default: 0 },
  },
  { _id: false }
);

const projectSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    color: { type: String, default: '#6366F1' },
    icon: { type: String, default: 'FolderKanban' },
    starred: { type: Boolean, default: false },
    template: { type: String, default: 'custom' },
    statuses: {
      type: [statusSchema],
      default: [
        { id: 'backlog', label: 'Backlog', color: '#64748B', order: 0 },
        { id: 'todo', label: 'To Do', color: '#3B82F6', order: 1 },
        { id: 'in_progress', label: 'In Progress', color: '#F59E0B', order: 2 },
        { id: 'review', label: 'Design Review', color: '#EC4899', order: 3 },
        { id: 'done', label: 'Done', color: '#10B981', order: 4 },
      ],
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const Project = mongoose.model('Project', projectSchema);
