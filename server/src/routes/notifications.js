import express from 'express';
import { Notification } from '../models/Notification.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth);

const TEN_DAYS_MS = 10 * 24 * 60 * 60 * 1000;

router.get('/', async (req, res) => {
  try {
    const cutoff = new Date(Date.now() - TEN_DAYS_MS);
    await Notification.deleteMany({ recipient: req.user._id, createdAt: { $lt: cutoff } });

    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ recipient: req.user._id, createdAt: { $gte: cutoff } })
        .populate('actor', 'name email avatarColor title')
        .populate('project', 'name color icon')
        .populate('workspace', 'name color')
        .sort({ createdAt: -1 })
        .limit(40),
      Notification.countDocuments({
        recipient: req.user._id,
        read: false,
        createdAt: { $gte: cutoff },
      }),
    ]);

    res.json({ notifications, unreadCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/read-all', async (req, res) => {
  try {
    await Notification.updateMany(
      { recipient: req.user._id, read: false },
      { $set: { read: true } }
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id/read', async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipient: req.user._id },
      { $set: { read: true } },
      { new: true }
    )
      .populate('actor', 'name email avatarColor title')
      .populate('project', 'name color icon')
      .populate('workspace', 'name color');

    if (!notification) {
      return res.status(404).json({ error: 'Notification not found' });
    }
    res.json({ notification });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const deleted = await Notification.findOneAndDelete({
      _id: req.params.id,
      recipient: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({ error: 'Notification not found' });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/', async (req, res) => {
  try {
    await Notification.deleteMany({ recipient: req.user._id });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
