import express from 'express';
import { ChatChannel } from '../models/ChatChannel.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { Workspace } from '../models/Workspace.js';
import { requireAuth } from '../middleware/auth.js';
import { notifyMany } from '../utils/notify.js';
import { extractMentionedUserIds } from '../utils/mentions.js';

const router = express.Router();
router.use(requireAuth);

const populateMessage = (query) =>
  query
    .populate('sender', 'name email avatarColor title')
    .populate('readBy', 'name avatarColor')
    .populate('pinnedBy', 'name avatarColor')
    .populate('mentions', 'name email avatarColor')
    .populate('linkedTaskId', 'title status priority')
    .populate('linkedCanvasId', 'title');

// Search channels & messages in workspace
router.get('/search', async (req, res) => {
  try {
    const { workspaceId, q = '' } = req.query;
    if (!workspaceId || !q.trim()) {
      return res.json({ channels: [], messages: [] });
    }
    const regex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

    const accessibleChannels = await ChatChannel.find({
      workspace: workspaceId,
      $or: [{ type: 'channel' }, { type: 'dm', participants: req.user._id }],
    }).populate('participants', 'name email avatarColor');

    const channelIds = accessibleChannels.map((c) => c._id);
    const matchedChannels = accessibleChannels.filter((c) => regex.test(c.name));

    const matchedMessages = await ChatMessage.find({
      channel: { $in: channelIds },
      text: regex,
    })
      .populate('sender', 'name avatarColor')
      .populate('channel', 'name type')
      .sort({ createdAt: -1 })
      .limit(8);

    res.json({ channels: matchedChannels.slice(0, 6), messages: matchedMessages });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// List channels & DMs for a workspace
router.get('/channels', async (req, res) => {
  try {
    const { workspaceId } = req.query;
    if (!workspaceId) return res.status(400).json({ error: 'workspaceId is required' });

    let channels = await ChatChannel.find({
      workspace: workspaceId,
      $or: [{ type: 'channel' }, { type: 'dm', participants: req.user._id }],
    })
      .populate('participants', 'name email avatarColor title')
      .sort({ type: 1, createdAt: 1 });

    // Ensure at least a #general channel exists for this workspace
    if (!channels.some((c) => c.type === 'channel')) {
      const general = await ChatChannel.create({
        workspace: workspaceId,
        name: 'general',
        description: 'Workspace-wide team discussion',
        type: 'channel',
        createdBy: req.user._id,
      });
      channels = [general, ...channels];
    }

    res.json({ channels });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create a channel or open/create a DM
router.post('/channels', async (req, res) => {
  try {
    const { workspace, name, description, type = 'channel', participantId } = req.body;
    if (!workspace) return res.status(400).json({ error: 'workspace is required' });

    if (type === 'dm' && participantId) {
      const existingDm = await ChatChannel.findOne({
        workspace,
        type: 'dm',
        participants: { $all: [req.user._id, participantId], $size: 2 },
      }).populate('participants', 'name email avatarColor title');

      if (existingDm) {
        return res.json({ channel: existingDm });
      }

      const dm = await ChatChannel.create({
        workspace,
        name: name || 'Direct Message',
        type: 'dm',
        participants: [req.user._id, participantId],
        createdBy: req.user._id,
      });
      const populated = await ChatChannel.findById(dm._id).populate(
        'participants',
        'name email avatarColor title'
      );
      return res.status(201).json({ channel: populated });
    }

    if (!name?.trim()) return res.status(400).json({ error: 'Channel name is required' });

    const cleanName = name.trim().toLowerCase().replace(/\s+/g, '-');
    const channel = await ChatChannel.create({
      workspace,
      name: cleanName,
      description: description || '',
      type: 'channel',
      createdBy: req.user._id,
    });

    res.status(201).json({ channel });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/channels/:id', async (req, res) => {
  try {
    const { name, description } = req.body;
    const channel = await ChatChannel.findById(req.params.id);
    if (!channel) return res.status(404).json({ error: 'Channel not found' });

    if (name !== undefined) {
      channel.name = name.trim().toLowerCase().replace(/\s+/g, '-');
    }
    if (description !== undefined) channel.description = description;
    await channel.save();

    res.json({ channel });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/channels/:id', async (req, res) => {
  try {
    const channel = await ChatChannel.findByIdAndDelete(req.params.id);
    if (!channel) return res.status(404).json({ error: 'Channel not found' });
    await ChatMessage.deleteMany({ channel: channel._id });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get messages for a channel (and mark incoming messages as viewed)
router.get('/channels/:channelId/messages', async (req, res) => {
  try {
    const channelId = req.params.channelId;
    const readUpdate = await ChatMessage.updateMany(
      {
        channel: channelId,
        sender: { $ne: req.user._id },
        readBy: { $ne: req.user._id },
      },
      { $addToSet: { readBy: req.user._id } }
    );

    if (readUpdate.modifiedCount > 0) {
      req.app.get('io')?.to(`channel:${channelId}`).emit('chat:messages_read', {
        channelId,
        user: {
          _id: req.user._id,
          name: req.user.name,
          avatarColor: req.user.avatarColor,
        },
      });
    }

    const [messages, pinnedMessages] = await Promise.all([
      populateMessage(
        ChatMessage.find({ channel: channelId, parentMessage: null })
          .sort({ createdAt: 1 })
          .limit(200)
      ),
      populateMessage(
        ChatMessage.find({ channel: channelId, parentMessage: null, pinned: true }).sort({
          pinnedAt: -1,
        })
      ),
    ]);
    res.json({ messages, pinnedMessages });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get threaded replies for a parent message
router.get('/messages/:id/replies', async (req, res) => {
  try {
    const parent = await populateMessage(ChatMessage.findById(req.params.id));
    if (!parent) return res.status(404).json({ error: 'Parent message not found' });

    const replies = await populateMessage(
      ChatMessage.find({ parentMessage: parent._id }).sort({ createdAt: 1 })
    );
    res.json({ parent, replies });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Toggle pinned state on a message
router.post('/messages/:id/pin', async (req, res) => {
  try {
    const msg = await ChatMessage.findById(req.params.id);
    if (!msg) return res.status(404).json({ error: 'Message not found' });

    msg.pinned = !msg.pinned;
    msg.pinnedBy = msg.pinned ? req.user._id : null;
    msg.pinnedAt = msg.pinned ? new Date() : null;
    await msg.save();

    const populated = await populateMessage(ChatMessage.findById(msg._id));
    req.app.get('io')?.to(`channel:${msg.channel}`).emit('chat:message_updated', populated);
    res.json({ message: populated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mark all messages in a channel as viewed by current user
router.post('/channels/:channelId/read', async (req, res) => {
  try {
    const channelId = req.params.channelId;
    const readUpdate = await ChatMessage.updateMany(
      {
        channel: channelId,
        sender: { $ne: req.user._id },
        readBy: { $ne: req.user._id },
      },
      { $addToSet: { readBy: req.user._id } }
    );

    if (readUpdate.modifiedCount > 0) {
      req.app.get('io')?.to(`channel:${channelId}`).emit('chat:messages_read', {
        channelId,
        user: {
          _id: req.user._id,
          name: req.user.name,
          avatarColor: req.user.avatarColor,
        },
      });
    }

    res.json({ updated: readUpdate.modifiedCount || 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Send a message (supports text, attachments/voice notes, code snippets, @mentions, and thread replies)
router.post('/channels/:channelId/messages', async (req, res) => {
  try {
    const {
      text = '',
      attachments = [],
      parentMessage = null,
      linkedTaskId = null,
      linkedCanvasId = null,
    } = req.body;

    const trimmedText = String(text || '').trim();
    const safeAttachments = Array.isArray(attachments)
      ? attachments
          .filter((a) => a && a.kind && a.data)
          .slice(0, 6)
          .map((a) => ({
            kind: a.kind,
            name: String(a.name || ''),
            mimeType: String(a.mimeType || ''),
            size: Number(a.size || 0),
            data: String(a.data),
            duration: Number(a.duration || 0),
            language: String(a.language || ''),
          }))
      : [];

    if (!trimmedText && safeAttachments.length === 0) {
      return res.status(400).json({ error: 'Message text or attachment is required' });
    }

    const channel = await ChatChannel.findById(req.params.channelId);
    if (!channel) return res.status(404).json({ error: 'Channel not found' });

    let parentDoc = null;
    if (parentMessage) {
      parentDoc = await ChatMessage.findById(parentMessage);
      if (!parentDoc) return res.status(404).json({ error: 'Parent thread message not found' });
    }

    const ws = await Workspace.findById(channel.workspace).populate('members.user', 'name email');
    const mentionedIds = extractMentionedUserIds(trimmedText, ws?.members || []);

    const msg = await ChatMessage.create({
      channel: channel._id,
      workspace: channel.workspace,
      sender: req.user._id,
      text: trimmedText,
      attachments: safeAttachments,
      mentions: mentionedIds,
      parentMessage: parentDoc ? parentDoc._id : null,
      linkedTaskId: linkedTaskId || null,
      linkedCanvasId: linkedCanvasId || null,
    });

    const populated = await populateMessage(ChatMessage.findById(msg._id));
    const io = req.app.get('io');

    if (parentDoc) {
      parentDoc.replyCount = (parentDoc.replyCount || 0) + 1;
      parentDoc.lastReplyAt = new Date();
      await parentDoc.save();
      const populatedParent = await populateMessage(ChatMessage.findById(parentDoc._id));
      io?.to(`channel:${channel._id}`).emit('chat:thread_reply', {
        parentId: String(parentDoc._id),
        reply: populated,
        parent: populatedParent,
      });
      io?.to(`channel:${channel._id}`).emit('chat:message_updated', populatedParent);
    } else {
      io?.to(`channel:${channel._id}`).emit('chat:message', populated);
    }

    io?.to(`workspace:${channel.workspace}`).emit('chat:notification', {
      channelId: channel._id,
      channelType: channel.type,
      channelName: channel.name,
      participants: channel.participants,
      message: populated,
    });

    const previewText =
      trimmedText.slice(0, 140) ||
      (safeAttachments[0]?.kind === 'voice'
        ? 'Sent a voice note'
        : safeAttachments[0]?.kind === 'code'
        ? `Shared code snippet: ${safeAttachments[0].name || safeAttachments[0].language || 'code'}`
        : safeAttachments[0]?.name
        ? `Shared ${safeAttachments[0].name}`
        : 'Sent an attachment');

    if (mentionedIds.length > 0) {
      await notifyMany({
        io,
        recipients: mentionedIds,
        actor: req.user._id,
        workspace: channel.workspace,
        type: 'mention',
        title: `mentioned you in ${channel.type === 'dm' ? 'a DM' : `#${channel.name}`}`,
        message: previewText,
        entityType: 'chat',
        entityId: channel._id,
      });
    }

    const mentionSet = new Set(mentionedIds.map(String));
    if (channel.type === 'dm') {
      const dmRecipients = (channel.participants || []).filter(
        (id) => !mentionSet.has(String(id._id || id))
      );
      await notifyMany({
        io,
        recipients: dmRecipients,
        actor: req.user._id,
        workspace: channel.workspace,
        type: 'chat_message',
        title: 'sent you a direct message',
        message: previewText,
        entityType: 'chat',
        entityId: channel._id,
      });
    } else {
      const wsRecipients = (ws?.members || [])
        .map((m) => m.user?._id || m.user)
        .filter((id) => !mentionSet.has(String(id)));
      await notifyMany({
        io,
        recipients: wsRecipients,
        actor: req.user._id,
        workspace: channel.workspace,
        type: 'chat_message',
        title: parentDoc ? `replied in #${channel.name}` : `posted in #${channel.name}`,
        message: previewText,
        entityType: 'chat',
        entityId: channel._id,
      });
    }

    res.status(201).json({ message: populated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Edit a message
router.put('/messages/:id', async (req, res) => {
  try {
    const { text } = req.body;
    if (!text?.trim()) return res.status(400).json({ error: 'Message text is required' });

    const msg = await ChatMessage.findById(req.params.id);
    if (!msg) return res.status(404).json({ error: 'Message not found' });
    if (msg.sender.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'You can only edit your own messages' });
    }

    msg.text = text.trim();
    msg.edited = true;
    await msg.save();

    const populated = await populateMessage(ChatMessage.findById(msg._id));
    req.app.get('io')?.to(`channel:${msg.channel}`).emit('chat:message_updated', populated);
    res.json({ message: populated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Toggle reaction emoji
router.post('/messages/:id/react', async (req, res) => {
  try {
    const { emoji } = req.body;
    if (!emoji) return res.status(400).json({ error: 'Emoji is required' });

    const msg = await ChatMessage.findById(req.params.id);
    if (!msg) return res.status(404).json({ error: 'Message not found' });

    const existing = msg.reactions.find((r) => r.emoji === emoji);
    if (existing) {
      const hasReacted = existing.users.some((u) => u.toString() === req.user._id.toString());
      if (hasReacted) {
        existing.users = existing.users.filter((u) => u.toString() !== req.user._id.toString());
        if (existing.users.length === 0) {
          msg.reactions = msg.reactions.filter((r) => r.emoji !== emoji);
        }
      } else {
        existing.users.push(req.user._id);
      }
    } else {
      msg.reactions.push({ emoji, users: [req.user._id] });
    }

    await msg.save();
    const populated = await populateMessage(ChatMessage.findById(msg._id));
    req.app.get('io')?.to(`channel:${msg.channel}`).emit('chat:message_updated', populated);
    res.json({ message: populated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete a message
router.delete('/messages/:id', async (req, res) => {
  try {
    const msg = await ChatMessage.findById(req.params.id);
    if (!msg) return res.status(404).json({ error: 'Message not found' });
    if (msg.sender.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'You can only delete your own messages' });
    }

    const channelId = msg.channel;
    const parentId = msg.parentMessage;
    await ChatMessage.findByIdAndDelete(msg._id);
    if (!parentId) {
      await ChatMessage.deleteMany({ parentMessage: msg._id });
    } else {
      const parentDoc = await ChatMessage.findById(parentId);
      if (parentDoc) {
        parentDoc.replyCount = Math.max(0, (parentDoc.replyCount || 1) - 1);
        await parentDoc.save();
        const populatedParent = await populateMessage(ChatMessage.findById(parentDoc._id));
        req.app.get('io')?.to(`channel:${channelId}`).emit('chat:message_updated', populatedParent);
      }
    }
    req.app.get('io')?.to(`channel:${channelId}`).emit('chat:message_deleted', {
      messageId: msg._id,
      parentMessage: parentId || null,
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
