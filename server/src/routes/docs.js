import express from 'express';
import { Doc } from '../models/Doc.js';
import { Project } from '../models/Project.js';
import { requireAuth } from '../middleware/auth.js';
import { logActivity } from '../utils/activity.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const { projectId } = req.query;
    const filter = projectId ? { project: projectId } : {};
    const docs = await Doc.find(filter)
      .populate('author', 'name avatarColor')
      .populate('updatedBy', 'name avatarColor')
      .sort({ updatedAt: -1 });
    res.json({ docs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const {
      project,
      docsBoard,
      title,
      icon,
      docType,
      content,
      fileName,
      fileType,
      fileSize,
      fileData,
      boardX,
      boardY,
      cardColor,
      tags,
      linkedCanvasId,
    } = req.body;
    if (!project || !title?.trim()) {
      return res.status(400).json({ error: 'Project ID and doc title are required' });
    }
    const doc = await Doc.create({
      project,
      docsBoard: docsBoard || null,
      title: title.trim(),
      icon: icon || 'FileText',
      docType: docType || 'note',
      content: content || '',
      fileName: fileName || '',
      fileType: fileType || '',
      fileSize: fileSize || 0,
      fileData: fileData || '',
      boardX: boardX ?? null,
      boardY: boardY ?? null,
      cardColor: cardColor || 'blue',
      tags: tags || [],
      linkedCanvasId: linkedCanvasId || null,
      author: req.user._id,
      updatedBy: req.user._id,
    });

    const populated = await Doc.findById(doc._id)
      .populate('author', 'name avatarColor')
      .populate('updatedBy', 'name avatarColor');

    const proj = await Project.findById(project);
    await logActivity({
      workspace: proj?.workspace,
      project,
      actor: req.user._id,
      actorName: req.user.name,
      action: 'created doc',
      entityType: 'doc',
      entityTitle: doc.title,
    });

    res.status(201).json({ doc: populated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const doc = await Doc.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Doc not found' });

    const {
      docsBoard,
      title,
      icon,
      docType,
      content,
      fileName,
      fileType,
      fileSize,
      fileData,
      boardX,
      boardY,
      cardColor,
      tags,
      linkedCanvasId,
    } = req.body;
    if (docsBoard !== undefined) doc.docsBoard = docsBoard;
    if (title !== undefined) doc.title = title.trim();
    if (icon !== undefined) doc.icon = icon;
    if (docType !== undefined) doc.docType = docType;
    if (content !== undefined) doc.content = content;
    if (fileName !== undefined) doc.fileName = fileName;
    if (fileType !== undefined) doc.fileType = fileType;
    if (fileSize !== undefined) doc.fileSize = fileSize;
    if (fileData !== undefined) doc.fileData = fileData;
    if (boardX !== undefined) doc.boardX = boardX;
    if (boardY !== undefined) doc.boardY = boardY;
    if (cardColor !== undefined) doc.cardColor = cardColor;
    if (tags !== undefined) doc.tags = tags;
    if (linkedCanvasId !== undefined) doc.linkedCanvasId = linkedCanvasId;
    doc.updatedBy = req.user._id;
    await doc.save();

    const populated = await Doc.findById(doc._id)
      .populate('author', 'name avatarColor')
      .populate('updatedBy', 'name avatarColor');

    res.json({ doc: populated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const doc = await Doc.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Doc not found' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
