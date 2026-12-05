import { ActivityLog } from '../models/ActivityLog.js';

export async function logActivity({ workspace, project, actor, actorName, action, entityType, entityTitle, details = '' }) {
  try {
    await ActivityLog.create({
      workspace,
      project,
      actor,
      actorName,
      action,
      entityType,
      entityTitle,
      details,
    });
  } catch (err) {
    console.error('Activity log error:', err.message);
  }
}
