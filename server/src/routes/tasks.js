import express from 'express';
import { Task } from '../models/Task.js';
import { Project } from '../models/Project.js';
import { Workspace } from '../models/Workspace.js';
import { requireAuth } from '../middleware/auth.js';
import { notifyMany } from '../utils/notify.js';
import { extractMentionedUserIds } from '../utils/mentions.js';

const router = express.Router();
router.use(requireAuth);

const populateTask = (query) =>
  query
    .populate('assignees', 'name email avatarColor title')
    .populate('comments.author', 'name email avatarColor title')
    .populate('createdBy', 'name email avatarColor');

router.get('/', async (req, res) => {
  try {
    const { projectId, status, priority, assignee, search } = req.query;
    const filter = {};
    if (projectId) filter.project = projectId;
    if (status) filter.status = status;
    if (priority) filter.priority = priority;
    if (assignee === 'unassigned') {
      filter.assignees = { $size: 0 };
    } else if (assignee) {
      filter.assignees = assignee;
    }
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }
    const tasks = await populateTask(Task.find(filter).sort({ order: 1, createdAt: -1 }));
    res.json({ tasks });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const {
      project,
      title,
      description,
      status,
      priority,
      assignees,
      tags,
      startDate,
      dueDate,
      estimatedHours,
      subtasks,
      linkedCanvasId,
      linkedElementId,
    } = req.body;

    if (!project || !title?.trim()) {
      return res.status(400).json({ error: 'Project ID and task title are required' });
    }

    const task = await Task.create({
      project,
      title: title.trim(),
      description: description || '',
      status: status || 'todo',
      priority: priority || 'normal',
      assignees: assignees || [],
      tags: tags || [],
      startDate: startDate || null,
      dueDate: dueDate || null,
      estimatedHours: estimatedHours || 0,
      subtasks: subtasks || [],
      linkedCanvasId: linkedCanvasId || null,
      linkedElementId: linkedElementId || null,
      createdBy: req.user._id,
    });

    const populated = await populateTask(Task.findById(task._id));
    const io = req.app.get('io');

    if (populated.assignees?.length > 0) {
      const proj = await Project.findById(project);
      await notifyMany({
        io,
        recipients: populated.assignees.map((u) => u._id),
        actor: req.user._id,
        workspace: proj?.workspace || null,
        project,
        type: 'task_assigned',
        title: 'assigned you to a task',
        message: task.title,
        entityType: 'task',
        entityId: task._id,
      });
    }

    // Broadcast real-time update via Socket.IO if available
    io?.to(`project:${project}`).emit('task:created', populated);

    res.status(201).json({ task: populated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const updatable = [
      'title',
      'description',
      'status',
      'priority',
      'assignees',
      'tags',
      'startDate',
      'dueDate',
      'estimatedHours',
      'subtasks',
      'linkedCanvasId',
      'linkedElementId',
      'order',
    ];

    const prevStatus = task.status;
    const prevAssigneeIds = (task.assignees || []).map((a) => a.toString());

    for (const key of updatable) {
      if (req.body[key] !== undefined) {
        task[key] = req.body[key];
      }
    }
    await task.save();

    const populated = await populateTask(Task.findById(task._id));
    const io = req.app.get('io');

    const addedAssignees = (task.assignees || [])
      .map((a) => a.toString())
      .filter((id) => !prevAssigneeIds.includes(id));
    const statusChanged = Boolean(req.body.status && req.body.status !== prevStatus);

    if (addedAssignees.length > 0 || statusChanged) {
      const proj = await Project.findById(task.project);
      if (addedAssignees.length > 0) {
        await notifyMany({
          io,
          recipients: addedAssignees,
          actor: req.user._id,
          workspace: proj?.workspace || null,
          project: task.project,
          type: 'task_assigned',
          title: 'assigned you to a task',
          message: task.title,
          entityType: 'task',
          entityId: task._id,
        });
      }
      if (statusChanged && (task.assignees || []).length > 0) {
        await notifyMany({
          io,
          recipients: task.assignees,
          actor: req.user._id,
          workspace: proj?.workspace || null,
          project: task.project,
          type: 'task_status',
          title: `moved "${task.title}" to ${req.body.status}`,
          message: task.title,
          entityType: 'task',
          entityId: task._id,
        });
      }
    }

    io?.to(`project:${task.project}`).emit('task:updated', populated);
    res.json({ task: populated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const task = await Task.findByIdAndDelete(req.params.id);
    if (!task) return res.status(404).json({ error: 'Task not found' });

    req.app.get('io')?.to(`project:${task.project}`).emit('task:deleted', { taskId: task._id });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/comments', async (req, res) => {
  try {
    const { text } = req.body;
    if (!text?.trim()) return res.status(400).json({ error: 'Comment text is required' });
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ error: 'Task not found' });

    task.comments.push({ author: req.user._id, text: text.trim() });
    await task.save();

    const populated = await populateTask(Task.findById(task._id));
    const io = req.app.get('io');
    const proj = await Project.findById(task.project);
    const ws = proj?.workspace
      ? await Workspace.findById(proj.workspace).populate('members.user', 'name email')
      : null;

    const mentionedIds = extractMentionedUserIds(text.trim(), ws?.members || []);
    if (mentionedIds.length > 0) {
      await notifyMany({
        io,
        recipients: mentionedIds,
        actor: req.user._id,
        workspace: proj?.workspace || null,
        project: task.project,
        type: 'mention',
        title: `mentioned you in "${task.title}"`,
        message: text.trim().slice(0, 140),
        entityType: 'task',
        entityId: task._id,
      });
    }

    const mentionSet = new Set(mentionedIds.map(String));
    const recipients = [
      ...(task.assignees || []),
      ...(task.createdBy ? [task.createdBy] : []),
    ].filter((id) => !mentionSet.has(String(id._id || id)));

    if (recipients.length > 0) {
      await notifyMany({
        io,
        recipients,
        actor: req.user._id,
        workspace: proj?.workspace || null,
        project: task.project,
        type: 'task_comment',
        title: `commented on "${task.title}"`,
        message: text.trim().slice(0, 140),
        entityType: 'task',
        entityId: task._id,
      });
    }

    io?.to(`project:${task.project}`).emit('task:updated', populated);
    res.status(201).json({ task: populated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id/comments/:commentId', async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ error: 'Task not found' });

    task.comments = task.comments.filter((c) => c._id.toString() !== req.params.commentId);
    await task.save();

    const populated = await populateTask(Task.findById(task._id));
    req.app.get('io')?.to(`project:${task.project}`).emit('task:updated', populated);
    res.json({ task: populated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
