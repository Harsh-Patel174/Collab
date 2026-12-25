import mongoose from 'mongoose';

const canvasElementSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    type: {
      type: String,
      enum: ['frame', 'rect', 'ellipse', 'diamond', 'sticky', 'text', 'pen', 'arrow', 'connector', 'task_card', 'image', 'video'],
      required: true,
    },
    x: { type: Number, default: 0 },
    y: { type: Number, default: 0 },
    width: { type: Number, default: 180 },
    height: { type: Number, default: 120 },
    rotation: { type: Number, default: 0 },
    groupId: { type: String, default: null },
    sourceId: { type: String, default: null },
    targetId: { type: String, default: null },
    connectorStyle: { type: String, enum: ['straight', 'curved', 'elbow'], default: 'curved' },
    fill: { type: String, default: '#FFFFFF' },
    stroke: { type: String, default: '#6366F1' },
    strokeWidth: { type: Number, default: 2 },
    opacity: { type: Number, default: 1 },
    borderRadius: { type: Number, default: 12 },
    text: { type: String, default: '' },
    fontSize: { type: Number, default: 15 },
    fontWeight: { type: String, default: '500' },
    textAlign: { type: String, default: 'left' },
    textColor: { type: String, default: '#0F172A' },
    points: [{ x: Number, y: Number }],
    mediaUrl: { type: String, default: '' },
    fileName: { type: String, default: '' },
    linkedTaskId: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', default: null },
    locked: { type: Boolean, default: false },
    zIndex: { type: Number, default: 1 },
    createdBy: { type: String, default: '' },
  },
  { _id: false }
);

const canvasCommentPinSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    x: { type: Number, required: true },
    y: { type: Number, required: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    authorName: { type: String, default: 'Teammate' },
    authorColor: { type: String, default: '#7C3AED' },
    text: { type: String, required: true },
    resolved: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const canvasBoardSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    background: { type: String, default: '#0B0F19' },
    elements: [canvasElementSchema],
    pins: [canvasCommentPinSchema],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const CanvasBoard = mongoose.model('CanvasBoard', canvasBoardSchema);
