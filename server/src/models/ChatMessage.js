import mongoose from 'mongoose';

const reactionSchema = new mongoose.Schema(
  {
    emoji: { type: String, required: true },
    users: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { _id: false }
);

const attachmentSchema = new mongoose.Schema(
  {
    kind: {
      type: String,
      enum: ['image', 'file', 'voice', 'code'],
      required: true,
    },
    name: { type: String, default: '' },
    mimeType: { type: String, default: '' },
    size: { type: Number, default: 0 },
    data: { type: String, required: true }, // base64 Data URL or code text for 'code'
    duration: { type: Number, default: 0 }, // seconds for voice notes
    language: { type: String, default: '' }, // language label for code snippets
  },
  { _id: true }
);

const chatMessageSchema = new mongoose.Schema(
  {
    channel: { type: mongoose.Schema.Types.ObjectId, ref: 'ChatChannel', required: true, index: true },
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, default: '', trim: true },
    edited: { type: Boolean, default: false },
    attachments: [attachmentSchema],
    mentions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    parentMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChatMessage',
      default: null,
      index: true,
    },
    replyCount: { type: Number, default: 0 },
    lastReplyAt: { type: Date, default: null },
    pinned: { type: Boolean, default: false, index: true },
    pinnedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    pinnedAt: { type: Date, default: null },
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    reactions: [reactionSchema],
    linkedTaskId: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', default: null },
    linkedCanvasId: { type: mongoose.Schema.Types.ObjectId, ref: 'CanvasBoard', default: null },
  },
  { timestamps: true }
);

export const ChatMessage = mongoose.model('ChatMessage', chatMessageSchema);
