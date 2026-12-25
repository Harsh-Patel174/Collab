import express from 'express';
import { Doc } from '../models/Doc.js';
import { requireAuth } from '../middleware/auth.js';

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
      parentId,
      title,
      icon,
      docType,
      template,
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
    const cleanType = docType || 'note';
    const initialVersions =
      cleanType === 'folder'
        ? []
        : [
            {
              title: title.trim(),
              content: content || '',
              savedBy: req.user._id,
              savedByName: req.user.name,
              summary: template && template !== 'blank' ? `Created from ${template} template` : 'Initial version',
              savedAt: new Date(),
            },
          ];

    const doc = await Doc.create({
      project,
      docsBoard: docsBoard || null,
      parentId: parentId || null,
      title: title.trim(),
      icon: icon || (cleanType === 'folder' ? 'Folder' : 'FileText'),
      docType: cleanType,
      template: template || 'blank',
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
      versions: initialVersions,
      author: req.user._id,
      updatedBy: req.user._id,
    });

    const populated = await Doc.findById(doc._id)
      .populate('author', 'name avatarColor')
      .populate('updatedBy', 'name avatarColor');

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
      parentId,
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
      versionSummary,
    } = req.body;

    const prevTitle = doc.title;
    const prevContent = doc.content;

    if (docsBoard !== undefined) doc.docsBoard = docsBoard;
    if (parentId !== undefined) doc.parentId = parentId || null;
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

    const textChanged =
      (title !== undefined && doc.title !== prevTitle) ||
      (content !== undefined && doc.content !== prevContent);

    if (textChanged && doc.docType !== 'folder') {
      const latest = doc.versions?.[doc.versions.length - 1];
      const sameAsLatest = latest && latest.title === doc.title && latest.content === doc.content;
      if (!sameAsLatest) {
        doc.versions.push({
          title: doc.title,
          content: doc.content,
          savedBy: req.user._id,
          savedByName: req.user.name,
          summary: versionSummary || 'Updated document',
          savedAt: new Date(),
        });
        if (doc.versions.length > 25) {
          doc.versions = doc.versions.slice(-25);
        }
      }
    }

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

router.post('/:id/versions/:versionId/restore', async (req, res) => {
  try {
    const doc = await Doc.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Doc not found' });

    const ver = doc.versions.id(req.params.versionId);
    if (!ver) return res.status(404).json({ error: 'Version snapshot not found' });

    doc.title = ver.title || doc.title;
    doc.content = ver.content ?? '';
    doc.versions.push({
      title: doc.title,
      content: doc.content,
      savedBy: req.user._id,
      savedByName: req.user.name,
      summary: `Restored snapshot from ${new Date(ver.savedAt).toLocaleString()}`,
      savedAt: new Date(),
    });
    if (doc.versions.length > 25) {
      doc.versions = doc.versions.slice(-25);
    }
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
    const root = await Doc.findById(req.params.id);
    if (!root) return res.status(404).json({ error: 'Doc not found' });

    // Recursively collect descendant sub-pages / folder items
    const toDelete = [root._id];
    let frontier = [root._id];
    while (frontier.length > 0) {
      const children = await Doc.find({ parentId: { $in: frontier } }).select('_id');
      frontier = children.map((c) => c._id);
      toDelete.push(...frontier);
    }

    await Doc.deleteMany({ _id: { $in: toDelete } });
    res.json({ success: true, deletedIds: toDelete.map((id) => id.toString()) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
