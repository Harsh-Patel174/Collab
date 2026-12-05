import express from 'express';
import { DocsBoard } from '../models/DocsBoard.js';
import { Doc } from '../models/Doc.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const { projectId } = req.query;
    const filter = projectId ? { project: projectId } : {};
    const boards = await DocsBoard.find(filter).sort({ createdAt: 1 });
    res.json({ boards });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { project, title, description } = req.body;
    if (!project || !title?.trim()) {
      return res.status(400).json({ error: 'Project ID and board title are required' });
    }

    const board = await DocsBoard.create({
      project,
      title: title.trim(),
      description: description || '',
      createdBy: req.user._id,
    });

    // Attach any legacy unassigned board docs if this is the first board in the space
    const count = await DocsBoard.countDocuments({ project });
    if (count === 1) {
      await Doc.updateMany({ project, docsBoard: null }, { $set: { docsBoard: board._id } });
    }

    res.status(201).json({ board });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { title, description } = req.body;
    const board = await DocsBoard.findById(req.params.id);
    if (!board) return res.status(404).json({ error: 'Docs board not found' });

    if (title !== undefined) board.title = title.trim();
    if (description !== undefined) board.description = description;
    await board.save();

    res.json({ board });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const board = await DocsBoard.findByIdAndDelete(req.params.id);
    if (!board) return res.status(404).json({ error: 'Docs board not found' });
    await Doc.deleteMany({ docsBoard: board._id });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
