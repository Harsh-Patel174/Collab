import { Notification } from '../models/Notification.js';

export async function createNotification({
  io,
  recipient,
  actor,
  workspace = null,
  project = null,
  type,
  title,
  message = '',
  entityType = 'task',
  entityId = null,
}) {
  try {
    if (!recipient) return null;
    if (actor && String(recipient) === String(actor)) return null;

    const created = await Notification.create({
      recipient,
      actor: actor || null,
      workspace,
      project,
      type,
      title,
      message,
      entityType,
      entityId: entityId ? String(entityId) : null,
    });

    const populated = await Notification.findById(created._id)
      .populate('actor', 'name email avatarColor title')
      .populate('project', 'name color icon')
      .populate('workspace', 'name color');

    io?.to(`user:${String(recipient)}`).emit('notification:new', populated);
    return populated;
  } catch (err) {
    console.error('Notification error:', err.message);
    return null;
  }
}

export async function notifyMany({ io, recipients = [], actor, ...rest }) {
  const uniqueIds = Array.from(
    new Set(recipients.map((r) => (r ? String(r._id || r) : '')).filter(Boolean))
  ).filter((id) => !actor || id !== String(actor));

  if (uniqueIds.length === 0) return [];
  return Promise.all(
    uniqueIds.map((recipient) => createNotification({ io, recipient, actor, ...rest }))
  );
}
