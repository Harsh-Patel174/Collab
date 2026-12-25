// Built-in templates, rich formatting helpers, tree builders, and version diff utilities for Team Docs.

export const DOC_TEMPLATES = [
  {
    id: 'blank',
    label: 'Blank Document',
    description: 'Start fresh with a clean markdown page',
    defaultTitle: 'Untitled Spec Doc',
    content: '# New Document\n\nStart writing...\n',
  },
  {
    id: 'meeting',
    label: 'Meeting Notes',
    description: 'Agenda, attendees, discussion notes & action items',
    defaultTitle: 'Weekly Sync — Meeting Notes',
    content: `# Weekly Sync — Meeting Notes

**Date:** ${new Date().toLocaleDateString()}
**Attendees:** @team

## Agenda
- Review active sprint deliverables
- Unblock open design & engineering questions
- Confirm next milestones

## Discussion Notes
> Capture key decisions, trade-offs, and context here.

## Action Items
- [ ] Share updated Figma / Design Canvas specs
- [ ] Finalize API contract and edge cases
- [ ] Schedule follow-up review
`,
  },
  {
    id: 'prd',
    label: 'Product Requirements (PRD)',
    description: 'Problem statement, goals, specs table & launch checklist',
    defaultTitle: 'Feature PRD',
    content: `# Feature Name — PRD

## 1. Overview
Briefly describe the problem this feature solves and why it matters for users.

## 2. Goals & Non-Goals
- **Goal:** Deliver measurable value quickly
- **Non-Goal:** Avoid unnecessary scope expansion in v1

## 3. Requirements
| Requirement | Priority | Owner | Status |
| --- | --- | --- | --- |
| Core user workflow | P0 | Engineering | In Progress |
| Design specs & states | P0 | Design | Review |
| Analytics & QA | P1 | Product | Planned |

## 4. Technical Notes
\`\`\`ts
// Add API payloads, schema changes, or architecture notes here
\`\`\`

## 5. Launch Checklist
- [ ] Design review approved
- [ ] Security & permissions verified
- [ ] Documentation updated
`,
  },
  {
    id: 'retro',
    label: 'Sprint Retrospective',
    description: 'What went well, bottlenecks & team improvements',
    defaultTitle: 'Sprint Retrospective',
    content: `# Sprint Retrospective

## Summary Metrics
| Area | Rating | Notes |
| --- | --- | --- |
| Velocity | Good | Delivered core milestones |
| Collaboration | Great | Smooth design-to-dev handoff |

## What Went Well
- Shipped key features without major regressions
- Clear async communication across Spaces

## What Could Be Improved
- Earlier QA testing on edge cases
- Tighter scoping for mid-sprint requests

## Action Items
- [ ] Assign retro owner for top 2 improvements
- [ ] Update sprint checklist template
`,
  },
];

export function applyEditorFormat(textarea, value = '', action) {
  const start = textarea ? textarea.selectionStart : value.length;
  const end = textarea ? textarea.selectionEnd : value.length;
  const selected = value.slice(start, end);
  const before = value.slice(0, start);
  const after = value.slice(end);

  const wrap = (prefix, suffix, placeholder) => {
    const inner = selected || placeholder;
    const nextValue = `${before}${prefix}${inner}${suffix}${after}`;
    return {
      nextValue,
      selectionStart: start + prefix.length,
      selectionEnd: start + prefix.length + inner.length,
    };
  };

  const prefixLine = (prefix) => {
    const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const lineEndIdx = value.indexOf('\n', end);
    const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
    const block = value.slice(lineStart, lineEnd);
    const lines = block.split('\n');
    const updated = lines
      .map((l, idx) => {
        if (action === 'ol') return `${idx + 1}. ${l.replace(/^\d+\.\s+/, '')}`;
        const cleaned = l.replace(/^(#{1,3}\s+|-\s+\[[ xX]\]\s+|-\s+|>\s+)/, '');
        return `${prefix}${cleaned}`;
      })
      .join('\n');
    const nextValue = `${value.slice(0, lineStart)}${updated}${value.slice(lineEnd)}`;
    return {
      nextValue,
      selectionStart: lineStart,
      selectionEnd: lineStart + updated.length,
    };
  };

  switch (action) {
    case 'bold':
      return wrap('**', '**', 'bold text');
    case 'italic':
      return wrap('*', '*', 'italic text');
    case 'inlineCode':
      return wrap('`', '`', 'code');
    case 'h1':
      return prefixLine('# ');
    case 'h2':
      return prefixLine('## ');
    case 'h3':
      return prefixLine('### ');
    case 'ul':
      return prefixLine('- ');
    case 'ol':
      return prefixLine('1. ');
    case 'checklist':
      return prefixLine('- [ ] ');
    case 'quote':
      return prefixLine('> ');
    case 'codeblock': {
      const inner = selected || '// Write code here';
      const padBefore = before && !before.endsWith('\n') ? '\n' : '';
      const padAfter = after && !after.startsWith('\n') ? '\n' : '';
      const block = `${padBefore}\`\`\`js\n${inner}\n\`\`\`${padAfter}`;
      const nextValue = `${before}${block}${after}`;
      const innerStart = start + padBefore.length + 6;
      return {
        nextValue,
        selectionStart: innerStart,
        selectionEnd: innerStart + inner.length,
      };
    }
    case 'table': {
      const padBefore = before && !before.endsWith('\n') ? '\n\n' : '';
      const table = `${padBefore}| Column 1 | Column 2 | Column 3 |\n| --- | --- | --- |\n| Item A | Details | Status |\n| Item B | Details | Status |\n`;
      const nextValue = `${before}${table}${after}`;
      const cursor = start + table.length;
      return { nextValue, selectionStart: cursor, selectionEnd: cursor };
    }
    case 'link': {
      const label = selected || 'Link text';
      const nextValue = `${before}[${label}](https://example.com)${after}`;
      const urlStart = start + label.length + 3;
      return {
        nextValue,
        selectionStart: urlStart,
        selectionEnd: urlStart + 'https://example.com'.length,
      };
    }
    case 'hr': {
      const padBefore = before && !before.endsWith('\n') ? '\n\n' : '\n';
      const snippet = `${padBefore}---\n\n`;
      const nextValue = `${before}${snippet}${after}`;
      const cursor = start + snippet.length;
      return { nextValue, selectionStart: cursor, selectionEnd: cursor };
    }
    default:
      return { nextValue: value, selectionStart: start, selectionEnd: end };
  }
}

export function toggleChecklistAtLine(markdown = '', lineIndex) {
  const lines = String(markdown).split('\n');
  if (lineIndex < 0 || lineIndex >= lines.length) return markdown;
  const line = lines[lineIndex];
  if (/^(\s*[-*]\s+)\[ \](\s*.*)$/.test(line)) {
    lines[lineIndex] = line.replace(/^(\s*[-*]\s+)\[ \](\s*.*)$/, '$1[x]$2');
  } else if (/^(\s*[-*]\s+)\[[xX]\](\s*.*)$/.test(line)) {
    lines[lineIndex] = line.replace(/^(\s*[-*]\s+)\[[xX]\](\s*.*)$/, '$1[ ]$2');
  }
  return lines.join('\n');
}

export function buildDocTree(docs = []) {
  const byId = new Map();
  const nodes = docs.map((d) => {
    const node = { ...d, children: [] };
    byId.set(String(d._id), node);
    return node;
  });

  const roots = [];
  for (const node of nodes) {
    const pid = node.parentId ? String(node.parentId) : null;
    if (pid && pid !== String(node._id) && byId.has(pid)) {
      byId.get(pid).children.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortNodes = (list) => {
    list.sort((a, b) => {
      const aFolder = a.docType === 'folder' ? 0 : 1;
      const bFolder = b.docType === 'folder' ? 0 : 1;
      if (aFolder !== bFolder) return aFolder - bFolder;
      return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();
    });
    for (const item of list) {
      if (item.children.length > 0) sortNodes(item.children);
    }
  };
  sortNodes(roots);
  return roots;
}

export function getDescendantIds(docs = [], rootId) {
  const result = new Set();
  if (!rootId) return result;
  const queue = [String(rootId)];
  while (queue.length > 0) {
    const current = queue.shift();
    for (const d of docs) {
      if (d.parentId && String(d.parentId) === current && !result.has(String(d._id))) {
        result.add(String(d._id));
        queue.push(String(d._id));
      }
    }
  }
  return result;
}

export function getDocAncestors(docs = [], docId) {
  const map = new Map(docs.map((d) => [String(d._id), d]));
  const chain = [];
  const seen = new Set();
  let current = map.get(String(docId));
  while (current && current.parentId && !seen.has(String(current.parentId))) {
    seen.add(String(current.parentId));
    const parent = map.get(String(current.parentId));
    if (!parent) break;
    chain.unshift(parent);
    current = parent;
  }
  return chain;
}

export function computeLineDiff(oldText = '', newText = '') {
  const a = String(oldText).split('\n');
  const b = String(newText).split('\n');
  const n = a.length;
  const m = b.length;

  // Fallback for very large files to keep UI snappy
  if (n * m > 120000) {
    const lines = [];
    const max = Math.max(n, m);
    let addedCount = 0;
    let removedCount = 0;
    for (let i = 0; i < max; i += 1) {
      if (i < n && i < m && a[i] === b[i]) {
        lines.push({ type: 'same', text: a[i] });
      } else {
        if (i < n) {
          lines.push({ type: 'removed', text: a[i] });
          removedCount += 1;
        }
        if (i < m) {
          lines.push({ type: 'added', text: b[i] });
          addedCount += 1;
        }
      }
    }
    return { lines, addedCount, removedCount };
  }

  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
    }
  }

  const lines = [];
  let i = 0;
  let j = 0;
  let addedCount = 0;
  let removedCount = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      lines.push({ type: 'same', text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: 'removed', text: a[i] });
      removedCount += 1;
      i += 1;
    } else {
      lines.push({ type: 'added', text: b[j] });
      addedCount += 1;
      j += 1;
    }
  }
  while (i < n) {
    lines.push({ type: 'removed', text: a[i] });
    removedCount += 1;
    i += 1;
  }
  while (j < m) {
    lines.push({ type: 'added', text: b[j] });
    addedCount += 1;
    j += 1;
  }
  return { lines, addedCount, removedCount };
}
