export const GRID_SIZE = 24;

export function normalizeDegrees(deg) {
  const n = Math.round(((Number(deg) || 0) % 360 + 360) % 360);
  return n === 360 ? 0 : n;
}

export function getPointsBounds(el) {
  const pts =
    el.points && el.points.length > 0
      ? el.points
      : [
          { x: 0, y: 0 },
          { x: el.width || 100, y: el.height || 40 },
        ];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const width = Math.max(24, maxX - minX);
  const height = Math.max(24, maxY - minY);
  const padX = Math.max(0, (24 - (maxX - minX)) / 2);
  const padY = Math.max(0, (24 - (maxY - minY)) / 2);
  return {
    minX: minX - padX,
    minY: minY - padY,
    width,
    height,
    cx: minX - padX + width / 2,
    cy: minY - padY + height / 2,
  };
}

export function getBoxBounds(el) {
  if (el.type === 'pen' || el.type === 'arrow') {
    const b = getPointsBounds(el);
    const left = (el.x || 0) + b.minX;
    const top = (el.y || 0) + b.minY;
    return {
      left,
      top,
      right: left + b.width,
      bottom: top + b.height,
      width: b.width,
      height: b.height,
      cx: left + b.width / 2,
      cy: top + b.height / 2,
    };
  }
  const left = el.x || 0;
  const top = el.y || 0;
  const width = el.width || 120;
  const height = el.height || 80;
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    cx: left + width / 2,
    cy: top + height / 2,
  };
}

function pickAnchorTowards(box, targetX, targetY) {
  const dx = targetX - box.cx;
  const dy = targetY - box.cy;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? { x: box.right, y: box.cy, side: 'right' }
      : { x: box.left, y: box.cy, side: 'left' };
  }
  return dy >= 0
    ? { x: box.cx, y: box.bottom, side: 'bottom' }
    : { x: box.cx, y: box.top, side: 'top' };
}

export function computeConnectorGeometry(el, allElements = []) {
  const p0 = el.points?.[0] || { x: 0, y: 0 };
  const p1 = el.points?.[1] || { x: el.width || 140, y: el.height || 40 };
  let x1 = (el.x || 0) + p0.x;
  let y1 = (el.y || 0) + p0.y;
  let x2 = (el.x || 0) + p1.x;
  let y2 = (el.y || 0) + p1.y;
  let srcSide = 'right';
  let tgtSide = 'left';

  const src = el.sourceId ? allElements.find((item) => item.id === el.sourceId) : null;
  const tgt = el.targetId ? allElements.find((item) => item.id === el.targetId) : null;

  if (src && tgt && src.id !== tgt.id) {
    const sb = getBoxBounds(src);
    const tb = getBoxBounds(tgt);
    const a1 = pickAnchorTowards(sb, tb.cx, tb.cy);
    const a2 = pickAnchorTowards(tb, sb.cx, sb.cy);
    x1 = a1.x;
    y1 = a1.y;
    srcSide = a1.side;
    x2 = a2.x;
    y2 = a2.y;
    tgtSide = a2.side;
  } else if (src) {
    const sb = getBoxBounds(src);
    const a1 = pickAnchorTowards(sb, x2, y2);
    x1 = a1.x;
    y1 = a1.y;
    srcSide = a1.side;
    tgtSide = Math.abs(x2 - x1) >= Math.abs(y2 - y1) ? (x2 >= x1 ? 'left' : 'right') : y2 >= y1 ? 'top' : 'bottom';
  } else if (tgt) {
    const tb = getBoxBounds(tgt);
    const a2 = pickAnchorTowards(tb, x1, y1);
    x2 = a2.x;
    y2 = a2.y;
    tgtSide = a2.side;
  }

  const style = el.connectorStyle || 'curved';
  let pathD = `M ${x1} ${y1} L ${x2} ${y2}`;

  if (style === 'curved') {
    const dist = Math.max(40, Math.hypot(x2 - x1, y2 - y1) * 0.42);
    const offsetFor = (side) => {
      if (side === 'right') return { dx: dist, dy: 0 };
      if (side === 'left') return { dx: -dist, dy: 0 };
      if (side === 'bottom') return { dx: 0, dy: dist };
      return { dx: 0, dy: -dist };
    };
    const o1 = offsetFor(srcSide);
    const o2 = offsetFor(tgtSide);
    pathD = `M ${x1} ${y1} C ${x1 + o1.dx} ${y1 + o1.dy}, ${x2 + o2.dx} ${y2 + o2.dy}, ${x2} ${y2}`;
  } else if (style === 'elbow') {
    const horizStart = srcSide === 'left' || srcSide === 'right';
    const horizEnd = tgtSide === 'left' || tgtSide === 'right';
    if (horizStart && horizEnd) {
      const midX = Math.round((x1 + x2) / 2);
      pathD = `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
    } else if (!horizStart && !horizEnd) {
      const midY = Math.round((y1 + y2) / 2);
      pathD = `M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`;
    } else if (horizStart) {
      pathD = `M ${x1} ${y1} L ${x2} ${y1} L ${x2} ${y2}`;
    } else {
      pathD = `M ${x1} ${y1} L ${x1} ${y2} L ${x2} ${y2}`;
    }
  }

  return { x1, y1, x2, y2, pathD, minX: Math.min(x1, x2), minY: Math.min(y1, y2), maxX: Math.max(x1, x2), maxY: Math.max(y1, y2) };
}

export function getElementBounds(el, allElements = []) {
  if (el.type === 'connector') {
    const g = computeConnectorGeometry(el, allElements);
    const width = Math.max(24, g.maxX - g.minX);
    const height = Math.max(24, g.maxY - g.minY);
    return {
      left: g.minX,
      top: g.minY,
      right: g.minX + width,
      bottom: g.minY + height,
      width,
      height,
      cx: g.minX + width / 2,
      cy: g.minY + height / 2,
    };
  }
  return getBoxBounds(el);
}

export function getElementCenter(el, allElements = []) {
  const b = getElementBounds(el, allElements);
  return { x: b.cx, y: b.cy };
}

export function getGroupBounds(items, allElements = []) {
  if (!items || items.length === 0) return null;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const el of items) {
    const b = getElementBounds(el, allElements);
    if (b.left < left) left = b.left;
    if (b.top < top) top = b.top;
    if (b.right > right) right = b.right;
    if (b.bottom > bottom) bottom = b.bottom;
  }
  const width = Math.max(20, right - left);
  const height = Math.max(20, bottom - top);
  return {
    left,
    top,
    right,
    bottom,
    width,
    height,
    cx: left + width / 2,
    cy: top + height / 2,
  };
}

export function computeSnapAndGuides({
  movingOrigElements,
  rawDx,
  rawDy,
  allElements,
  zoom = 1,
  snapToGrid = false,
}) {
  if (!movingOrigElements || movingOrigElements.length === 0) {
    return { dx: rawDx, dy: rawDy, guides: { vertical: [], horizontal: [] } };
  }

  const movingIds = new Set(movingOrigElements.map((m) => m.id));
  const staticEls = allElements.filter(
    (el) => !movingIds.has(el.id) && el.type !== 'connector'
  );

  // Compute group bounds of moving elements at proposed rawDx, rawDy
  const shiftedOrig = movingOrigElements.map((el) => ({
    ...el,
    x: (el.x || 0) + rawDx,
    y: (el.y || 0) + rawDy,
  }));
  const mb = getGroupBounds(shiftedOrig, allElements);
  if (!mb) return { dx: rawDx, dy: rawDy, guides: { vertical: [], horizontal: [] } };

  const threshold = Math.max(4, 6 / zoom);
  let bestSnapX = null;
  let bestDistX = threshold + 1;
  let bestSnapY = null;
  let bestDistY = threshold + 1;

  const myXs = [mb.left, mb.cx, mb.right];
  const myYs = [mb.top, mb.cy, mb.bottom];

  for (const other of staticEls) {
    const ob = getElementBounds(other, allElements);
    const otherXs = [ob.left, ob.cx, ob.right];
    const otherYs = [ob.top, ob.cy, ob.bottom];

    for (const mx of myXs) {
      for (const ox of otherXs) {
        const d = Math.abs(ox - mx);
        if (d < bestDistX) {
          bestDistX = d;
          bestSnapX = {
            delta: ox - mx,
            x: ox,
            y1: Math.min(mb.top, ob.top) - 18,
            y2: Math.max(mb.bottom, ob.bottom) + 18,
          };
        }
      }
    }

    for (const my of myYs) {
      for (const oy of otherYs) {
        const d = Math.abs(oy - my);
        if (d < bestDistY) {
          bestDistY = d;
          bestSnapY = {
            delta: oy - my,
            y: oy,
            x1: Math.min(mb.left, ob.left) - 18,
            x2: Math.max(mb.right, ob.right) + 18,
          };
        }
      }
    }
  }

  let dx = rawDx;
  let dy = rawDy;
  const vertical = [];
  const horizontal = [];

  if (bestSnapX) {
    dx += bestSnapX.delta;
    vertical.push({
      x: bestSnapX.x,
      y1: bestSnapX.y1,
      y2: bestSnapX.y2,
    });
  } else if (snapToGrid && movingOrigElements.length === 1) {
    const o = movingOrigElements[0];
    const snappedX = Math.round(((o.x || 0) + rawDx) / GRID_SIZE) * GRID_SIZE;
    dx = snappedX - (o.x || 0);
  } else if (snapToGrid) {
    const origBox = getGroupBounds(movingOrigElements, allElements);
    if (origBox) {
      const snappedLeft = Math.round((origBox.left + rawDx) / GRID_SIZE) * GRID_SIZE;
      dx = snappedLeft - origBox.left;
    }
  }

  if (bestSnapY) {
    dy += bestSnapY.delta;
    horizontal.push({
      y: bestSnapY.y,
      x1: bestSnapY.x1,
      x2: bestSnapY.x2,
    });
  } else if (snapToGrid && movingOrigElements.length === 1) {
    const o = movingOrigElements[0];
    const snappedY = Math.round(((o.y || 0) + rawDy) / GRID_SIZE) * GRID_SIZE;
    dy = snappedY - (o.y || 0);
  } else if (snapToGrid) {
    const origBox = getGroupBounds(movingOrigElements, allElements);
    if (origBox) {
      const snappedTop = Math.round((origBox.top + rawDy) / GRID_SIZE) * GRID_SIZE;
      dy = snappedTop - origBox.top;
    }
  }

  return { dx, dy, guides: { vertical, horizontal } };
}

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function resolveCssColor(val, fallback = '#ECECEF') {
  if (!val) return fallback;
  if (val.startsWith('var(')) return fallback;
  return val;
}

export function buildBoardSvgString({ elements = [], isDark = true }) {
  const defaultBg = isDark ? '#1E1E1E' : '#F5F5F7';
  const defaultText = isDark ? '#ECECEF' : '#18181B';
  const pad = 48;

  if (elements.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500"><rect width="800" height="500" fill="${defaultBg}" /></svg>`;
  }

  const gb = getGroupBounds(elements, elements);
  const minX = Math.floor(gb.left - pad);
  const minY = Math.floor(gb.top - pad);
  const width = Math.max(300, Math.ceil(gb.width + pad * 2));
  const height = Math.max(200, Math.ceil(gb.height + pad * 2));

  const sorted = [...elements].sort((a, b) => (a.zIndex || 1) - (b.zIndex || 1));
  const defs = [];
  const body = [];

  for (const el of sorted) {
    const opacity = el.opacity ?? 1;
    const stroke = resolveCssColor(el.stroke, '#E5A93C');
    const fill = el.fill === 'transparent' ? 'none' : resolveCssColor(el.fill, '#2A2A2D');
    const textColor = resolveCssColor(el.textColor, defaultText);
    const sw = el.strokeWidth ?? 1;
    const rot = el.rotation || 0;

    if (el.type === 'pen') {
      const b = getPointsBounds(el);
      const pathD = (el.points || []).map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
      const cx = (el.x || 0) + b.cx;
      const cy = (el.y || 0) + b.cy;
      const tf = rot
        ? `translate(${el.x || 0}, ${el.y || 0}) rotate(${rot}, ${b.cx}, ${b.cy})`
        : `translate(${el.x || 0}, ${el.y || 0})`;
      body.push(
        `<g transform="${tf}" opacity="${opacity}"><path d="${pathD}" fill="none" stroke="${escapeXml(
          stroke
        )}" stroke-width="${el.strokeWidth || 3}" stroke-linecap="round" stroke-linejoin="round" /></g>`
      );
      void cx;
      void cy;
      continue;
    }

    if (el.type === 'arrow') {
      const b = getPointsBounds(el);
      const p0 = el.points?.[0] || { x: 0, y: 0 };
      const p1 = el.points?.[1] || { x: el.width || 100, y: 0 };
      const markerId = `m-${escapeXml(el.id)}`;
      defs.push(
        `<marker id="${markerId}" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="${escapeXml(
          stroke
        )}" /></marker>`
      );
      const tf = rot
        ? `translate(${el.x || 0}, ${el.y || 0}) rotate(${rot}, ${b.cx}, ${b.cy})`
        : `translate(${el.x || 0}, ${el.y || 0})`;
      body.push(
        `<g transform="${tf}" opacity="${opacity}"><line x1="${p0.x}" y1="${p0.y}" x2="${p1.x}" y2="${p1.y}" stroke="${escapeXml(
          stroke
        )}" stroke-width="${el.strokeWidth || 2.5}" marker-end="url(#${markerId})" /></g>`
      );
      continue;
    }

    if (el.type === 'connector') {
      const g = computeConnectorGeometry(el, elements);
      const markerId = `mc-${escapeXml(el.id)}`;
      defs.push(
        `<marker id="${markerId}" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="${escapeXml(
          stroke
        )}" /></marker>`
      );
      body.push(
        `<path d="${g.pathD}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="${
          el.strokeWidth || 2.5
        }" opacity="${opacity}" marker-end="url(#${markerId})" />`
      );
      continue;
    }

    const x = el.x || 0;
    const y = el.y || 0;
    const w = el.width || 120;
    const h = el.height || 80;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const tf = rot ? `rotate(${rot}, ${cx}, ${cy})` : '';
    const tfAttr = tf ? ` transform="${tf}"` : '';

    if (el.type === 'image' && el.mediaUrl) {
      body.push(
        `<image href="${escapeXml(el.mediaUrl)}" x="${x}" y="${y}" width="${w}" height="${h}" opacity="${opacity}" preserveAspectRatio="xMidYMid meet"${tfAttr} />`
      );
      continue;
    }

    if (el.type === 'ellipse') {
      body.push(
        `<ellipse cx="${cx}" cy="${cy}" rx="${w / 2}" ry="${h / 2}" fill="${escapeXml(
          fill
        )}" stroke="${escapeXml(stroke)}" stroke-width="${sw}" opacity="${opacity}"${tfAttr} />`
      );
    } else if (el.type === 'diamond') {
      const pts = `${cx},${y} ${x + w},${cy} ${cx},${y + h} ${x},${cy}`;
      body.push(
        `<polygon points="${pts}" fill="${escapeXml(fill)}" stroke="${escapeXml(
          stroke
        )}" stroke-width="${sw}" opacity="${opacity}"${tfAttr} />`
      );
    } else {
      const rx = el.borderRadius ?? 8;
      body.push(
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${escapeXml(
          fill
        )}" stroke="${escapeXml(stroke)}" stroke-width="${sw}" opacity="${opacity}"${tfAttr} />`
      );
    }

    if (el.text) {
      const fs = el.fontSize || 14;
      const lines = String(el.text).split('\n').slice(0, 8);
      const tx = el.type === 'diamond' ? cx : x + 12;
      const anchor = el.type === 'diamond' ? 'middle' : 'start';
      const baseTop = el.type === 'diamond' ? cy - ((lines.length - 1) * (fs + 4)) / 2 : y + 14 + fs;
      const tspans = lines
        .map(
          (line, idx) =>
            `<tspan x="${tx}" dy="${idx === 0 ? 0 : fs + 4}">${escapeXml(line)}</tspan>`
        )
        .join('');
      body.push(
        `<text x="${tx}" y="${baseTop}" fill="${escapeXml(
          textColor
        )}" font-family="Inter, system-ui, sans-serif" font-size="${fs}" text-anchor="${anchor}" opacity="${opacity}"${tfAttr}>${tspans}</text>`
      );
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${minX} ${minY} ${width} ${height}"><defs>${defs.join(
    ''
  )}</defs><rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="${defaultBg}" />${body.join(
    ''
  )}</svg>`;
}

export function triggerFileDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function exportBoardAsPng({ title, elements, isDark }) {
  const svgStr = buildBoardSvgString({ elements, isDark });
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Failed to render PNG'));
      i.src = svgUrl;
    });
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, img.width * scale);
    canvas.height = Math.max(1, img.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0);

    const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (pngBlob) {
      const slug = (title || 'design-board').replace(/\s+/g, '-').toLowerCase();
      triggerFileDownload(pngBlob, `${slug}.png`);
    }
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
