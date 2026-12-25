// Extract @mentioned user IDs from message/comment text against workspace members.

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function extractMentionedUserIds(text = '', members = []) {
  if (!text || !text.includes('@')) return [];
  const lower = text.toLowerCase();
  const matchedIds = new Set();

  // Broadcast mentions (@channel or @everyone)
  const isAll = /(^|\s)@(channel|everyone)\b/i.test(text);

  for (const m of members) {
    const user = m?.user || m;
    if (!user?._id) continue;
    const id = String(user._id);

    if (isAll) {
      matchedIds.add(id);
      continue;
    }

    const fullName = String(user.name || '').trim();
    const firstName = fullName.split(/\s+/)[0] || '';
    const emailHandle = String(user.email || '').split('@')[0] || '';
    const slugName = fullName.replace(/\s+/g, '');

    const candidates = [fullName, slugName, firstName, emailHandle]
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);

    const hit = candidates.some((cand) => {
      if (!lower.includes(`@${cand.toLowerCase()}`)) return false;
      const re = new RegExp(`(^|[\\s([{"'])@${escapeRegExp(cand)}(?=$|[\\s.,!?:;)\\]}"'])`, 'i');
      return re.test(text);
    });

    if (hit) matchedIds.add(id);
  }

  return Array.from(matchedIds);
}
