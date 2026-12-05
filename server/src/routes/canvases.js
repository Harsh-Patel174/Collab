import express from 'express';
import { CanvasBoard } from '../models/CanvasBoard.js';
import { Project } from '../models/Project.js';
import { requireAuth } from '../middleware/auth.js';
import { logActivity } from '../utils/activity.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const { projectId } = req.query;
    const filter = projectId ? { project: projectId } : {};
    const boards = await CanvasBoard.find(filter).sort({ updatedAt: -1 });
    res.json({ boards });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const board = await CanvasBoard.findById(req.params.id);
    if (!board) return res.status(404).json({ error: 'Canvas board not found' });
    res.json({ board });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { project, title, description, background, elements } = req.body;
    if (!project || !title?.trim()) {
      return res.status(400).json({ error: 'Project ID and board title are required' });
    }

    const board = await CanvasBoard.create({
      project,
      title: title.trim(),
      description: description || '',
      background: background || '#0B0F19',
      elements: elements || [],
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });

    const proj = await Project.findById(project);
    await logActivity({
      workspace: proj?.workspace,
      project,
      actor: req.user._id,
      actorName: req.user.name,
      action: 'created design board',
      entityType: 'canvas',
      entityTitle: board.title,
    });

    res.status(201).json({ board });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const board = await CanvasBoard.findById(req.params.id);
    if (!board) return res.status(404).json({ error: 'Canvas board not found' });

    const { title, description, background, elements, pins } = req.body;
    if (title !== undefined) board.title = title.trim();
    if (description !== undefined) board.description = description;
    if (background !== undefined) board.background = background;
    if (elements !== undefined) board.elements = elements;
    if (pins !== undefined) board.pins = pins;
    board.updatedBy = req.user._id;

    await board.save();
    res.json({ board });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const board = await CanvasBoard.findByIdAndDelete(req.params.id);
    if (!board) return res.status(404).json({ error: 'Canvas board not found' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
