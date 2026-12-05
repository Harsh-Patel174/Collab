import mongoose from 'mongoose';

const docSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    docsBoard: { type: mongoose.Schema.Types.ObjectId, ref: 'DocsBoard', default: null, index: true },
    title: { type: String, required: true, trim: true },
    icon: { type: String, default: 'FileText' },
    docType: { type: String, enum: ['note', 'upload'], default: 'note' },
    content: { type: String, default: '' },
    fileName: { type: String, default: '' },
    fileType: { type: String, default: '' },
    fileSize: { type: Number, default: 0 },
    fileData: { type: String, default: '' },
    boardX: { type: Number, default: null },
    boardY: { type: Number, default: null },
    cardColor: { type: String, default: '#1D63FF' },
    tags: [{ type: String, trim: true }],
    linkedCanvasId: { type: mongoose.Schema.Types.ObjectId, ref: 'CanvasBoard', default: null },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const Doc = mongoose.model('Doc', docSchema);
