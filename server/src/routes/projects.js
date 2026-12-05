import express from 'express';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { CanvasBoard } from '../models/CanvasBoard.js';
import { Doc } from '../models/Doc.js';
import { DocsBoard } from '../models/DocsBoard.js';
import { requireAuth } from '../middleware/auth.js';
import { logActivity } from '../utils/activity.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const { workspaceId, withStats } = req.query;
    const filter = workspaceId ? { workspace: workspaceId } : {};
    const projects = await Project.find(filter).sort({ starred: -1, createdAt: 1 });

    if (withStats === 'true') {
      const enriched = await Promise.all(
        projects.map(async (proj) => {
          const [taskCount, doneCount, canvasCount, docCount] = await Promise.all([
            Task.countDocuments({ project: proj._id }),
            Task.countDocuments({ project: proj._id, status: 'done' }),
            CanvasBoard.countDocuments({ project: proj._id }),
            Doc.countDocuments({ project: proj._id }),
          ]);
          return {
            ...proj.toObject(),
            stats: { taskCount, doneCount, canvasCount, docCount },
          };
        })
      );
      return res.json({ projects: enriched });
    }

    res.json({ projects });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { workspace, name, description, color, icon, statuses, starred, template } = req.body;
    if (!workspace || !name?.trim()) {
      return res.status(400).json({ error: 'Workspace ID and project name are required' });
    }

    const project = await Project.create({
      workspace,
      name: name.trim(),
      description: description || '',
      color: color || '#6366F1',
      icon: icon || 'FolderKanban',
      starred: Boolean(starred),
      template: template || 'custom',
      ...(statuses ? { statuses } : {}),
      createdBy: req.user._id,
    });

    // Automatically create a starter canvas board for the new space
    await CanvasBoard.create({
      project: project._id,
      title: `${project.name} Design Board`,
      description: 'Collaborative whiteboard and wireframe canvas',
      createdBy: req.user._id,
      updatedBy: req.user._id,
      elements: [],
    });

    await logActivity({
      workspace,
      project: project._id,
      actor: req.user._id,
      actorName: req.user.name,
      action: 'created space',
      entityType: 'project',
      entityTitle: project.name,
    });

    res.status(201).json({ project });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { name, description, color, icon, statuses, starred } = req.body;
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    if (name !== undefined) project.name = name.trim();
    if (description !== undefined) project.description = description;
    if (color !== undefined) project.color = color;
    if (icon !== undefined) project.icon = icon;
    if (statuses !== undefined) project.statuses = statuses;
    if (starred !== undefined) project.starred = Boolean(starred);
    await project.save();

    res.json({ project });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/duplicate', async (req, res) => {
  try {
    const source = await Project.findById(req.params.id);
    if (!source) return res.status(404).json({ error: 'Space not found' });

    const clone = await Project.create({
      workspace: source.workspace,
      name: `${source.name} (Copy)`,
      description: source.description,
      color: source.color,
      icon: source.icon,
      statuses: source.statuses,
      template: source.template,
      createdBy: req.user._id,
    });

    await CanvasBoard.create({
      project: clone._id,
      title: `${clone.name} Design Board`,
      description: 'Collaborative whiteboard and wireframe canvas',
      createdBy: req.user._id,
      updatedBy: req.user._id,
      elements: [],
    });

    await logActivity({
      workspace: source.workspace,
      project: clone._id,
      actor: req.user._id,
      actorName: req.user.name,
      action: 'duplicated space',
      entityType: 'project',
      entityTitle: clone.name,
    });

    res.status(201).json({ project: clone });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    await Task.deleteMany({ project: project._id });
    await CanvasBoard.deleteMany({ project: project._id });
    await Doc.deleteMany({ project: project._id });
    await DocsBoard.deleteMany({ project: project._id });
    await Project.findByIdAndDelete(project._id);

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
