import express from 'express';
import { Workspace } from '../models/Workspace.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { CanvasBoard } from '../models/CanvasBoard.js';
import { Doc } from '../models/Doc.js';
import { DocsBoard } from '../models/DocsBoard.js';
import { ChatChannel } from '../models/ChatChannel.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { logActivity } from '../utils/activity.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const workspaces = await Workspace.find({
      $or: [{ owner: req.user._id }, { 'members.user': req.user._id }],
    })
      .populate('owner', 'name email avatarColor title')
      .populate('members.user', 'name email avatarColor title')
      .sort({ createdAt: 1 });
    res.json({ workspaces });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { name, description, color, icon } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Workspace name is required' });

    const workspace = await Workspace.create({
      name: name.trim(),
      description: description || '',
      color: color || '#7C3AED',
      icon: icon || 'Layers',
      owner: req.user._id,
      members: [{ user: req.user._id, role: 'admin' }],
    });

    // Create default space inside new workspace
    await Project.create({
      workspace: workspace._id,
      name: 'General Space',
      description: 'Default space for tasks and design boards',
      color: color || '#6366F1',
      createdBy: req.user._id,
    });

    const populated = await Workspace.findById(workspace._id)
      .populate('owner', 'name email avatarColor title')
      .populate('members.user', 'name email avatarColor title');

    await logActivity({
      workspace: workspace._id,
      actor: req.user._id,
      actorName: req.user.name,
      action: 'created workspace',
      entityType: 'workspace',
      entityTitle: workspace.name,
    });

    res.status(201).json({ workspace: populated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { name, description, color, icon } = req.body;
    const workspace = await Workspace.findById(req.params.id);
    if (!workspace) return res.status(404).json({ error: 'Workspace not found' });

    if (name !== undefined) workspace.name = name.trim();
    if (description !== undefined) workspace.description = description;
    if (color !== undefined) workspace.color = color;
    if (icon !== undefined) workspace.icon = icon;
    await workspace.save();

    const populated = await Workspace.findById(workspace._id)
      .populate('owner', 'name email avatarColor title')
      .populate('members.user', 'name email avatarColor title');

    res.json({ workspace: populated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/members', async (req, res) => {
  try {
    const { email, role } = req.body;
    const workspace = await Workspace.findById(req.params.id);
    if (!workspace) return res.status(404).json({ error: 'Workspace not found' });

    const userToAdd = await User.findOne({ email: email?.toLowerCase().trim() });
    if (!userToAdd) {
      return res.status(404).json({ error: 'No Collab user found with that email' });
    }

    const exists = workspace.members.some((m) => m.user.toString() === userToAdd._id.toString());
    if (!exists) {
      workspace.members.push({ user: userToAdd._id, role: role || 'editor' });
      await workspace.save();
    }

    const populated = await Workspace.findById(workspace._id)
      .populate('owner', 'name email avatarColor title')
      .populate('members.user', 'name email avatarColor title');

    await logActivity({
      workspace: workspace._id,
      actor: req.user._id,
      actorName: req.user.name,
      action: `added ${userToAdd.name} to workspace`,
      entityType: 'workspace',
      entityTitle: workspace.name,
    });

    res.json({ workspace: populated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id/members/:userId', async (req, res) => {
  try {
    const { role } = req.body;
    if (!['admin', 'editor', 'viewer'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role. Must be admin, editor, or viewer.' });
    }

    const workspace = await Workspace.findById(req.params.id);
    if (!workspace) return res.status(404).json({ error: 'Workspace not found' });

    const isOwner = workspace.owner.toString() === req.user._id.toString();
    const requesterMember = workspace.members.find(
      (m) => m.user.toString() === req.user._id.toString()
    );
    const isAdmin = isOwner || requesterMember?.role === 'admin';
    if (!isAdmin) {
      return res.status(403).json({ error: 'Only workspace admins can change member roles' });
    }

    if (workspace.owner.toString() === req.params.userId) {
      return res.status(400).json({ error: 'Cannot change workspace owner role' });
    }

    const targetMember = workspace.members.find(
      (m) => m.user.toString() === req.params.userId
    );
    if (!targetMember) {
      return res.status(404).json({ error: 'Member not found in workspace' });
    }

    targetMember.role = role;
    await workspace.save();

    const populated = await Workspace.findById(workspace._id)
      .populate('owner', 'name email avatarColor title')
      .populate('members.user', 'name email avatarColor title');

    const updatedUser = populated.members.find(
      (m) => m.user?._id?.toString() === req.params.userId
    )?.user;

    await logActivity({
      workspace: workspace._id,
      actor: req.user._id,
      actorName: req.user.name,
      action: `changed ${updatedUser?.name || 'member'}'s role to ${role}`,
      entityType: 'workspace',
      entityTitle: workspace.name,
    });

    res.json({ workspace: populated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id/members/:userId', async (req, res) => {
  try {
    const workspace = await Workspace.findById(req.params.id);
    if (!workspace) return res.status(404).json({ error: 'Workspace not found' });

    if (workspace.owner.toString() === req.params.userId) {
      return res.status(400).json({ error: 'Cannot remove workspace owner' });
    }

    workspace.members = workspace.members.filter((m) => m.user.toString() !== req.params.userId);
    await workspace.save();

    const populated = await Workspace.findById(workspace._id)
      .populate('owner', 'name email avatarColor title')
      .populate('members.user', 'name email avatarColor title');

    res.json({ workspace: populated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const workspace = await Workspace.findById(req.params.id);
    if (!workspace) return res.status(404).json({ error: 'Workspace not found' });

    const projects = await Project.find({ workspace: workspace._id });
    const projectIds = projects.map((p) => p._id);

    await Task.deleteMany({ project: { $in: projectIds } });
    await CanvasBoard.deleteMany({ project: { $in: projectIds } });
    await Doc.deleteMany({ project: { $in: projectIds } });
    await DocsBoard.deleteMany({ project: { $in: projectIds } });
    await ChatMessage.deleteMany({ workspace: workspace._id });
    await ChatChannel.deleteMany({ workspace: workspace._id });
    await Project.deleteMany({ workspace: workspace._id });
    await Workspace.findByIdAndDelete(workspace._id);

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
