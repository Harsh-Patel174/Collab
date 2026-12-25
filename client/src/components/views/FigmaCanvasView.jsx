import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  MousePointer2,
  Hand,
  Square,
  Circle,
  Diamond,
  StickyNote,
  Type,
  Pencil,
  ArrowUpRight,
  MessageCircle,
  Frame,
  Plus,
  Trash2,
  Copy,
  Lock,
  Unlock,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Grid,
  CheckCircle2,
  Sparkles,
  Layers,
  Kanban,
  ArrowUp,
  ArrowDown,
  Download,
  X,
  Edit3,
  ImagePlus,
  Video,
  RotateCw,
  RotateCcw,
  Pipette,
  Ban,
  Spline,
  Magnet,
  Group,
  Ungroup,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  ChevronDown,
  FileImage,
  FileCode2,
} from 'lucide-react';
import { getSocket } from '../../lib/socket';
import {
  normalizeDegrees,
  getPointsBounds,
  getElementBounds,
  getElementCenter,
  getGroupBounds,
  computeConnectorGeometry,
  computeSnapAndGuides,
  buildBoardSvgString,
  triggerFileDownload,
  exportBoardAsPng,
} from './canvasUtils';

const MAX_MEDIA_BYTES = 10 * 1024 * 1024; // 10 MB per media item

const TOOLS = [
  { id: 'select', label: 'Select (V)', icon: MousePointer2 },
  { id: 'hand', label: 'Hand / Pan (H)', icon: Hand },
  { id: 'frame', label: 'Frame (F)', icon: Frame },
  { id: 'rect', label: 'Rectangle (R)', icon: Square },
  { id: 'ellipse', label: 'Ellipse (O)', icon: Circle },
  { id: 'diamond', label: 'Diamond (D)', icon: Diamond },
  { id: 'sticky', label: 'Sticky Note (S)', icon: StickyNote },
  { id: 'text', label: 'Text (T)', icon: Type },
  { id: 'pen', label: 'Freehand Pen (P)', icon: Pencil },
  { id: 'arrow', label: 'Arrow (A)', icon: ArrowUpRight },
  { id: 'connector', label: 'Smart Connector (K)', icon: Spline },
  { id: 'pin', label: 'Comment Pin (C)', icon: MessageCircle },
];

const SWATCHES = [
  '#1E293B',
  '#0F172A',
  '#7C3AED',
  '#6366F1',
  '#06B6D4',
  '#10B981',
  '#EC4899',
  '#FEF08A',
  '#FBCFE8',
  '#BAE6FD',
  '#BBF7D0',
  '#FFFFFF',
];

function uid() {
  return 'el-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export default function FigmaCanvasView({
  user,
  canvases = [],
  activeCanvasId,
  highlightElementId,
  tasks = [],
  statuses = [],
  onSelectCanvas,
  onCreateCanvas,
  onSaveCanvas,
  onDeleteCanvas,
  onConvertElementToTask,
  onOpenTask,
  onPresenceChange,
}) {
  const activeBoard = canvases.find((c) => c._id === activeCanvasId) || canvases[0] || null;

  const [elements, setElements] = useState([]);
  const [pins, setPins] = useState([]);
  const [tool, setTool] = useState('select');
  const [selectedIds, setSelectedIds] = useState([]);
  const selectedId = selectedIds.length === 1 ? selectedIds[0] : null;
  const setSelectedId = useCallback((id) => {
    setSelectedIds(id ? [id] : []);
  }, []);
  const [editingId, setEditingId] = useState(null);
  const [rotatingId, setRotatingId] = useState(null);
  const [activeColor, setActiveColor] = useState('#E5A93C');
  const [recentColors, setRecentColors] = useState([]);
  const [eyedropperProp, setEyedropperProp] = useState(null);
  const [activePinId, setActivePinId] = useState(null);
  const [showGrid, setShowGrid] = useState(true);
  const [snapToGrid, setSnapToGrid] = useState(false);
  const [alignGuides, setAlignGuides] = useState({ vertical: [], horizontal: [] });
  const [marqueeRect, setMarqueeRect] = useState(null);
  const [hoverConnectId, setHoverConnectId] = useState(null);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef(null);
  const [showLayers, setShowLayers] = useState(false);
  const [showTaskPicker, setShowTaskPicker] = useState(false);
  const [newBoardModal, setNewBoardModal] = useState(false);
  const [newBoardTitle, setNewBoardTitle] = useState('');
  const [boardMenu, setBoardMenu] = useState(null);
  const [renameBoardModal, setRenameBoardModal] = useState({ open: false, board: null, title: '' });
  const [saveState, setSaveState] = useState('Saved');

  // Viewport transform
  const [pan, setPan] = useState({ x: 80, y: 60 });
  const [zoom, setZoom] = useState(1);

  // Undo / Redo stacks
  const [history, setHistory] = useState([]);
  const [redoStack, setRedoStack] = useState([]);

  // Remote collaborator cursors
  const [remoteCursors, setRemoteCursors] = useState({});

  // Draft comment pin dialog
  const [pendingPinPos, setPendingPinPos] = useState(null);
  const [pinText, setPinText] = useState('');

  // Interaction state refs
  const containerRef = useRef(null);
  const interactionRef = useRef(null);
  const saveTimerRef = useRef(null);
  const lastLoadedBoardIdRef = useRef(null);
  const spaceDownRef = useRef(false);
  const mediaInputRef = useRef(null);
  const replaceMediaElIdRef = useRef(null);
  const [mediaError, setMediaError] = useState('');

  // Dismiss board right-click menu and export dropdown on outside click or Escape
  useEffect(() => {
    if (!boardMenu && !showExportMenu) return;
    const close = (e) => {
      setBoardMenu(null);
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target)) {
        setShowExportMenu(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setBoardMenu(null);
        setShowExportMenu(false);
      }
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [boardMenu, showExportMenu]);

  // Sync local elements/pins when switching boards
  useEffect(() => {
    if (activeBoard && activeBoard._id !== lastLoadedBoardIdRef.current) {
      lastLoadedBoardIdRef.current = activeBoard._id;
      setElements(activeBoard.elements || []);
      setPins(activeBoard.pins || []);
      setSelectedId(highlightElementId || null);
      setHistory([]);
      setRedoStack([]);
      setSaveState('Saved');
    } else if (!activeBoard) {
      lastLoadedBoardIdRef.current = null;
      setElements([]);
      setPins([]);
    }
  }, [activeBoard, highlightElementId]);

  useEffect(() => {
    if (highlightElementId) {
      setSelectedId(highlightElementId);
    }
  }, [highlightElementId]);

  // Socket.IO live room + cursors + element sync
  useEffect(() => {
    if (!activeBoard?._id || !user) return;
    const socket = getSocket();

    socket.emit('board:join', {
      boardId: activeBoard._id,
      user: {
        id: user.id || user._id,
        name: user.name,
        avatarColor: user.avatarColor || '#7C3AED',
      },
    });

    const onPresence = (users) => {
      onPresenceChange?.(users);
    };

    const onCursor = ({ socketId, x, y, user: remoteUser }) => {
      setRemoteCursors((prev) => ({
        ...prev,
        [socketId]: { x, y, user: remoteUser, updatedAt: Date.now() },
      }));
    };

    const onRemoteElements = ({ elements: nextEls, pins: nextPins }) => {
      if (nextEls) setElements(nextEls);
      if (nextPins) setPins(nextPins);
    };

    socket.on('board:presence', onPresence);
    socket.on('board:cursor', onCursor);
    socket.on('board:elements', onRemoteElements);

    return () => {
      socket.emit('board:leave', activeBoard._id);
      socket.off('board:presence', onPresence);
      socket.off('board:cursor', onCursor);
      socket.off('board:elements', onRemoteElements);
      setRemoteCursors({});
      onPresenceChange?.([]);
    };
  }, [activeBoard?._id, user, onPresenceChange]);

  // Persist to MongoDB (debounced) & emit over Socket.IO
  const commitChanges = useCallback(
    (nextElements, nextPins = pins, recordUndo = true) => {
      if (recordUndo) {
        setHistory((h) => [...h.slice(-25), { elements, pins }]);
        setRedoStack([]);
      }
      setElements(nextElements);
      setPins(nextPins);

      if (!activeBoard?._id) return;

      const socket = getSocket();
      socket.emit('board:elements', {
        boardId: activeBoard._id,
        elements: nextElements,
        pins: nextPins,
      });

      setSaveState('Saving...');
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(async () => {
        try {
          await onSaveCanvas(activeBoard._id, {
            elements: nextElements,
            pins: nextPins,
          });
          setSaveState('Saved');
        } catch {
          setSaveState('Sync error');
        }
      }, 500);
    },
    [activeBoard?._id, elements, pins, onSaveCanvas]
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setRedoStack((r) => [...r, { elements, pins }]);
    setHistory((h) => h.slice(0, -1));
    commitChanges(prev.elements, prev.pins, false);
  }, [history, elements, pins, commitChanges]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setHistory((h) => [...h, { elements, pins }]);
    setRedoStack((r) => r.slice(0, -1));
    commitChanges(next.elements, next.pins, false);
  }, [redoStack, elements, pins, commitChanges]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      if (editingId || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        return;
      }
      if (e.code === 'Space') {
        spaceDownRef.current = true;
      }
      if (e.key === 'Escape') {
        setEyedropperProp(null);
      }
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'd' && selectedIds.length > 0) {
        e.preventDefault();
        duplicateSelected();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'g') {
        e.preventDefault();
        if (e.shiftKey) ungroupSelected();
        else if (selectedIds.length >= 2) groupSelected();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === ']') {
        e.preventDefault();
        bringToFront();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '[') {
        e.preventDefault();
        sendToBack();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0) {
        e.preventDefault();
        deleteSelected();
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && selectedIds.length > 0) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const selSet = new Set(selectedIds);
        const next = elements.map((el) =>
          selSet.has(el.id) && !el.locked
            ? { ...el, x: Math.round((el.x || 0) + dx), y: Math.round((el.y || 0) + dy) }
            : el
        );
        commitChanges(next, pins, true);
        return;
      }
      const shortcutMap = {
        v: 'select',
        h: 'hand',
        f: 'frame',
        r: 'rect',
        o: 'ellipse',
        d: 'diamond',
        s: 'sticky',
        t: 'text',
        p: 'pen',
        a: 'arrow',
        k: 'connector',
        c: 'pin',
      };
      if (!e.ctrlKey && !e.metaKey && shortcutMap[key]) {
        setTool(shortcutMap[key]);
      }
    };

    const onKeyUp = (e) => {
      if (e.code === 'Space') {
        spaceDownRef.current = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

  // Convert screen client coordinates to world canvas coordinates
  const toWorld = (clientX, clientY) => {
    const rect = containerRef.current.getBoundingClientRect();
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top - pan.y) / zoom,
    };
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const rect = containerRef.current.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.09 : 0.92;
    const nextZoom = Math.min(2.5, Math.max(0.25, zoom * factor));
    const wx = (mouseX - pan.x) / zoom;
    const wy = (mouseY - pan.y) / zoom;
    setPan({
      x: mouseX - wx * nextZoom,
      y: mouseY - wy * nextZoom,
    });
    setZoom(nextZoom);
  };

  const handleCanvasPointerDown = (e) => {
    if (!activeBoard || e.button === 2) return;
    if (e.target.closest('[data-pin-popover]')) return;

    const pt = toWorld(e.clientX, e.clientY);

    // Pan with Hand tool, Middle button, or Spacebar
    if (tool === 'hand' || e.button === 1 || spaceDownRef.current) {
      interactionRef.current = {
        mode: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origPan: { ...pan },
      };
      return;
    }

    if (tool === 'pin') {
      setPendingPinPos({ x: pt.x, y: pt.y });
      setPinText('');
      return;
    }

    if (tool === 'select') {
      if (e.target === e.currentTarget || e.target.dataset.canvasBg === 'true') {
        if (!e.shiftKey) {
          setSelectedIds([]);
        }
        setEditingId(null);
        setActivePinId(null);
        interactionRef.current = {
          mode: 'marquee',
          startPt: pt,
          additive: e.shiftKey,
          baseSelection: e.shiftKey ? [...selectedIds] : [],
        };
        setMarqueeRect({ left: pt.x, top: pt.y, width: 0, height: 0 });
      }
      return;
    }

    // Creating a new element
    const id = uid();
    const maxZ = elements.reduce((m, el) => Math.max(m, el.zIndex || 1), 1) + 1;

    if (tool === 'connector') {
      const findConnectableAt = (p) =>
        [...elements]
          .sort((a, b) => (b.zIndex || 1) - (a.zIndex || 1))
          .find((cand) => {
            if (['pen', 'arrow', 'connector'].includes(cand.type)) return false;
            const b = getElementBounds(cand, elements);
            return p.x >= b.left - 8 && p.x <= b.right + 8 && p.y >= b.top - 8 && p.y <= b.bottom + 8;
          });
      const srcEl = findConnectableAt(pt);
      const connEl = {
        id,
        type: 'connector',
        x: pt.x,
        y: pt.y,
        width: 1,
        height: 1,
        stroke: activeColor || '#E5A93C',
        strokeWidth: 2.5,
        fill: 'transparent',
        opacity: 1,
        sourceId: srcEl?.id || null,
        targetId: null,
        connectorStyle: 'curved',
        points: [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
        zIndex: maxZ,
      };
      interactionRef.current = {
        mode: 'create_connector',
        elementId: id,
        origin: pt,
        sourceId: srcEl?.id || null,
      };
      setElements([...elements, connEl]);
      setSelectedId(id);
      return;
    }

    if (tool === 'pen') {
      const penEl = {
        id,
        type: 'pen',
        x: pt.x,
        y: pt.y,
        width: 1,
        height: 1,
        stroke: activeColor || '#38BDF8',
        strokeWidth: 3,
        fill: 'transparent',
        opacity: 1,
        points: [{ x: 0, y: 0 }],
        zIndex: maxZ,
      };
      interactionRef.current = {
        mode: 'draw_pen',
        elementId: id,
        origin: pt,
        draftList: [...elements, penEl],
      };
      setElements([...elements, penEl]);
      setSelectedId(id);
      return;
    }

    const defaultsByType = {
      frame: {
        width: 360,
        height: 260,
        fill: '#232325',
        stroke: '#E5A93C',
        strokeWidth: 2,
        borderRadius: 16,
        text: 'New Frame',
        textColor: '#E5A93C',
        fontSize: 13,
      },
      rect: {
        width: 180,
        height: 110,
        fill: '#2A2A2D',
        stroke: '#E5A93C',
        strokeWidth: 2,
        borderRadius: 12,
        text: '',
        textColor: '#ECECEF',
        fontSize: 14,
      },
      ellipse: {
        width: 140,
        height: 140,
        fill: '#2A2A2D',
        stroke: '#3B82F6',
        strokeWidth: 2,
        borderRadius: 999,
        text: '',
        textColor: '#ECECEF',
        fontSize: 14,
      },
      diamond: {
        width: 160,
        height: 110,
        fill: '#2A2A2D',
        stroke: '#E5A93C',
        strokeWidth: 2,
        borderRadius: 0,
        text: 'Decision',
        textColor: '#ECECEF',
        fontSize: 13,
      },
      sticky: {
        width: 210,
        height: 170,
        fill: '#FEF08A',
        stroke: '#EAB308',
        strokeWidth: 1,
        borderRadius: 8,
        text: 'Double-click to edit note...',
        textColor: '#18181B',
        fontSize: 14,
      },
      text: {
        width: 200,
        height: 44,
        fill: 'transparent',
        stroke: 'transparent',
        strokeWidth: 0,
        borderRadius: 4,
        text: 'Double-click text',
        textColor: 'var(--text-primary)',
        fontSize: 18,
      },
      arrow: {
        width: 120,
        height: 40,
        fill: 'transparent',
        stroke: activeColor || '#E5A93C',
        strokeWidth: 2.5,
        borderRadius: 0,
        points: [
          { x: 0, y: 0 },
          { x: 10, y: 10 },
        ],
      },
    };

    const preset = defaultsByType[tool] || defaultsByType.rect;
    const newEl = {
      id,
      type: tool,
      x: pt.x,
      y: pt.y,
      opacity: 1,
      zIndex: maxZ,
      ...preset,
    };

    interactionRef.current = {
      mode: 'create_drag',
      elementId: id,
      origin: pt,
      preset,
      draftList: [...elements, newEl],
    };
    setElements([...elements, newEl]);
    setSelectedId(id);
  };

  const handleElementPointerDown = (e, el) => {
    e.stopPropagation();
    if (eyedropperProp) {
      const sampled =
        (el.fill && el.fill !== 'transparent' ? el.fill : null) ||
        (el.stroke && el.stroke !== 'transparent' ? el.stroke : null) ||
        (el.textColor && el.textColor.startsWith('#') ? el.textColor : null);
      if (sampled) {
        if (eyedropperProp === 'active') {
          setActiveColor(sampled);
        } else if (selectedId) {
          updateSelectedProp({ [eyedropperProp]: sampled });
        }
        recordRecentColor(sampled);
      }
      setEyedropperProp(null);
      return;
    }
    if (e.button === 2) {
      if (!selectedIds.includes(el.id)) {
        setSelectedId(el.id);
      }
      return;
    }
    if (tool === 'hand' || spaceDownRef.current) {
      interactionRef.current = {
        mode: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origPan: { ...pan },
      };
      return;
    }

    if (tool === 'connector') {
      const pt = toWorld(e.clientX, e.clientY);
      const id = uid();
      const maxZ = elements.reduce((m, item) => Math.max(m, item.zIndex || 1), 1) + 1;
      const isConnectable = !['pen', 'arrow', 'connector'].includes(el.type);
      const connEl = {
        id,
        type: 'connector',
        x: pt.x,
        y: pt.y,
        width: 1,
        height: 1,
        stroke: activeColor || '#E5A93C',
        strokeWidth: 2.5,
        fill: 'transparent',
        opacity: 1,
        sourceId: isConnectable ? el.id : null,
        targetId: null,
        connectorStyle: 'curved',
        points: [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
        zIndex: maxZ,
      };
      interactionRef.current = {
        mode: 'create_connector',
        elementId: id,
        origin: pt,
        sourceId: isConnectable ? el.id : null,
      };
      setElements([...elements, connEl]);
      setSelectedId(id);
      return;
    }

    // Multi-select (Shift+Click) or Group selection
    let nextSelected = selectedIds;
    if (e.shiftKey) {
      nextSelected = selectedIds.includes(el.id)
        ? selectedIds.filter((id) => id !== el.id)
        : [...selectedIds, el.id];
      setSelectedIds(nextSelected);
    } else if (!selectedIds.includes(el.id)) {
      if (el.groupId) {
        nextSelected = elements.filter((item) => item.groupId === el.groupId).map((item) => item.id);
      } else {
        nextSelected = [el.id];
      }
      setSelectedIds(nextSelected);
    }

    setActivePinId(null);
    if (el.locked || editingId === el.id) return;

    const pt = toWorld(e.clientX, e.clientY);
    const moveTargets = elements.filter((item) => nextSelected.includes(item.id) && !item.locked);
    if (moveTargets.length === 0) return;

    interactionRef.current = {
      mode: 'move',
      elementId: el.id,
      startPt: pt,
      origElements: moveTargets.map((m) => ({ ...m })),
    };
  };

  const handleGroupRotatePointerDown = (e, bounds) => {
    e.stopPropagation();
    const selEls = elements.filter((el) => selectedIds.includes(el.id) && !el.locked);
    if (selEls.length < 2 || !bounds) return;
    const pt = toWorld(e.clientX, e.clientY);
    const center = { x: bounds.cx, y: bounds.cy };
    const startPointerAngle = Math.atan2(pt.y - center.y, pt.x - center.x) * (180 / Math.PI);
    setRotatingId('group');
    interactionRef.current = {
      mode: 'rotate_group',
      center,
      startPointerAngle,
      origElements: selEls.map((el) => ({ ...el })),
    };
  };

  const handleResizePointerDown = (e, el, handle) => {
    e.stopPropagation();
    if (el.locked) return;
    const pt = toWorld(e.clientX, e.clientY);
    interactionRef.current = {
      mode: 'resize',
      elementId: el.id,
      handle,
      startPt: pt,
      origEl: { ...el },
    };
  };

  const handleRotatePointerDown = (e, el) => {
    e.stopPropagation();
    if (el.locked) return;
    const pt = toWorld(e.clientX, e.clientY);
    const center = getElementCenter(el);
    const startPointerAngle = Math.atan2(pt.y - center.y, pt.x - center.x) * (180 / Math.PI);
    setRotatingId(el.id);
    interactionRef.current = {
      mode: 'rotate',
      elementId: el.id,
      center,
      startPointerAngle,
      startRotation: el.rotation || 0,
    };
  };

  const handlePointerMove = (e) => {
    if (!containerRef.current || !activeBoard) return;
    const pt = toWorld(e.clientX, e.clientY);

    // Emit live cursor over Socket.IO
    const socket = getSocket();
    socket.emit('board:cursor', {
      boardId: activeBoard._id,
      x: pt.x,
      y: pt.y,
      user: {
        name: user?.name,
        avatarColor: user?.avatarColor || '#7C3AED',
      },
    });

    const inter = interactionRef.current;
    if (!inter) return;

    if (inter.mode === 'pan') {
      setPan({
        x: inter.origPan.x + (e.clientX - inter.startX),
        y: inter.origPan.y + (e.clientY - inter.startY),
      });
      return;
    }

    if (inter.mode === 'marquee') {
      const left = Math.min(inter.startPt.x, pt.x);
      const top = Math.min(inter.startPt.y, pt.y);
      const width = Math.abs(pt.x - inter.startPt.x);
      const height = Math.abs(pt.y - inter.startPt.y);
      setMarqueeRect({ left, top, width, height });

      if (width > 3 || height > 3) {
        const right = left + width;
        const bottom = top + height;
        const hits = elements
          .filter((el) => {
            const b = getElementBounds(el, elements);
            return b.left <= right && b.right >= left && b.top <= bottom && b.bottom >= top;
          })
          .map((el) => el.id);
        const merged = inter.additive
          ? Array.from(new Set([...inter.baseSelection, ...hits]))
          : hits;
        setSelectedIds(merged);
      }
      return;
    }

    if (inter.mode === 'move') {
      const rawDx = pt.x - inter.startPt.x;
      const rawDy = pt.y - inter.startPt.y;
      const snapped = computeSnapAndGuides({
        movingOrigElements: inter.origElements,
        rawDx,
        rawDy,
        allElements: elements,
        zoom,
        snapToGrid,
      });
      setAlignGuides(snapped.guides);
      const origById = new Map(inter.origElements.map((o) => [o.id, o]));
      setElements((prev) =>
        prev.map((item) => {
          const o = origById.get(item.id);
          if (!o) return item;
          return {
            ...item,
            x: Math.round((o.x || 0) + snapped.dx),
            y: Math.round((o.y || 0) + snapped.dy),
          };
        })
      );
      return;
    }

    if (inter.mode === 'rotate_group') {
      const curAngle = Math.atan2(pt.y - inter.center.y, pt.x - inter.center.x) * (180 / Math.PI);
      let deltaDeg = curAngle - inter.startPointerAngle;
      if (e.shiftKey) {
        deltaDeg = Math.round(deltaDeg / 15) * 15;
      }
      const rad = (deltaDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const origById = new Map(inter.origElements.map((o) => [o.id, o]));
      setElements((prev) =>
        prev.map((item) => {
          const o = origById.get(item.id);
          if (!o) return item;
          const oc = getElementCenter(o, prev);
          const rx = oc.x - inter.center.x;
          const ry = oc.y - inter.center.y;
          const ncx = inter.center.x + rx * cos - ry * sin;
          const ncy = inter.center.y + rx * sin + ry * cos;
          const dx = ncx - oc.x;
          const dy = ncy - oc.y;
          return {
            ...item,
            x: Math.round((o.x || 0) + dx),
            y: Math.round((o.y || 0) + dy),
            rotation: normalizeDegrees((o.rotation || 0) + deltaDeg),
          };
        })
      );
      return;
    }

    if (inter.mode === 'create_connector') {
      const targetCand = [...elements]
        .sort((a, b) => (b.zIndex || 1) - (a.zIndex || 1))
        .find((cand) => {
          if (cand.id === inter.elementId || cand.id === inter.sourceId) return false;
          if (['pen', 'arrow', 'connector'].includes(cand.type)) return false;
          const b = getElementBounds(cand, elements);
          return pt.x >= b.left - 10 && pt.x <= b.right + 10 && pt.y >= b.top - 10 && pt.y <= b.bottom + 10;
        });
      setHoverConnectId(targetCand?.id || null);
      const dx = pt.x - inter.origin.x;
      const dy = pt.y - inter.origin.y;
      setElements((prev) =>
        prev.map((item) =>
          item.id === inter.elementId
            ? {
                ...item,
                targetId: targetCand?.id || null,
                points: [
                  { x: 0, y: 0 },
                  { x: dx, y: dy },
                ],
              }
            : item
        )
      );
      return;
    }

    if (inter.mode === 'rotate') {
      const curAngle = Math.atan2(pt.y - inter.center.y, pt.x - inter.center.x) * (180 / Math.PI);
      let rawDeg = inter.startRotation + (curAngle - inter.startPointerAngle);
      if (e.shiftKey) {
        rawDeg = Math.round(rawDeg / 15) * 15;
      } else {
        // Gentle magnetic snap to 0/90/180/270 when within 3 degrees
        const nearest90 = Math.round(rawDeg / 90) * 90;
        if (Math.abs(rawDeg - nearest90) <= 3) rawDeg = nearest90;
      }
      const nextRot = normalizeDegrees(rawDeg);
      setElements((prev) =>
        prev.map((item) => (item.id === inter.elementId ? { ...item, rotation: nextRot } : item))
      );
      return;
    }

    if (inter.mode === 'resize') {
      const worldDx = pt.x - inter.startPt.x;
      const worldDy = pt.y - inter.startPt.y;
      const o = inter.origEl;
      const theta = ((o.rotation || 0) * Math.PI) / 180;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      // Project world drag delta into element's local rotated axes
      const dx = worldDx * cos + worldDy * sin;
      const dy = -worldDx * sin + worldDy * cos;

      let nw = o.width;
      let nh = o.height;
      let localShiftX = 0;
      let localShiftY = 0;

      if (inter.handle.includes('e')) {
        nw = Math.max(40, o.width + dx);
        localShiftX = (nw - o.width) / 2;
      } else if (inter.handle.includes('w')) {
        nw = Math.max(40, o.width - dx);
        localShiftX = -(nw - o.width) / 2;
      }

      if (inter.handle.includes('s')) {
        nh = Math.max(30, o.height + dy);
        localShiftY = (nh - o.height) / 2;
      } else if (inter.handle.includes('n')) {
        nh = Math.max(30, o.height - dy);
        localShiftY = -(nh - o.height) / 2;
      }

      const worldCenterX = o.x + o.width / 2 + (localShiftX * cos - localShiftY * sin);
      const worldCenterY = o.y + o.height / 2 + (localShiftX * sin + localShiftY * cos);
      const nx = worldCenterX - nw / 2;
      const ny = worldCenterY - nh / 2;

      setElements((prev) =>
        prev.map((item) =>
          item.id === inter.elementId
            ? { ...item, x: Math.round(nx), y: Math.round(ny), width: Math.round(nw), height: Math.round(nh) }
            : item
        )
      );
      return;
    }

    if (inter.mode === 'draw_pen') {
      const relX = pt.x - inter.origin.x;
      const relY = pt.y - inter.origin.y;
      setElements((prev) =>
        prev.map((item) =>
          item.id === inter.elementId
            ? { ...item, points: [...(item.points || []), { x: relX, y: relY }] }
            : item
        )
      );
      return;
    }

    if (inter.mode === 'create_drag') {
      const dx = pt.x - inter.origin.x;
      const dy = pt.y - inter.origin.y;
      setElements((prev) =>
        prev.map((item) => {
          if (item.id !== inter.elementId) return item;
          if (item.type === 'arrow') {
            return { ...item, points: [{ x: 0, y: 0 }, { x: dx, y: dy }] };
          }
          if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return item;
          return {
            ...item,
            x: dx < 0 ? pt.x : inter.origin.x,
            y: dy < 0 ? pt.y : inter.origin.y,
            width: Math.max(40, Math.abs(dx)),
            height: Math.max(30, Math.abs(dy)),
          };
        })
      );
    }
  };

  const handlePointerUp = () => {
    const inter = interactionRef.current;
    if (!inter) return;
    interactionRef.current = null;
    setRotatingId(null);
    setAlignGuides({ vertical: [], horizontal: [] });
    setMarqueeRect(null);
    setHoverConnectId(null);

    if (
      ['move', 'resize', 'rotate', 'rotate_group', 'draw_pen', 'create_drag', 'create_connector'].includes(
        inter.mode
      )
    ) {
      if (inter.mode === 'create_drag' || inter.mode === 'create_connector') {
        setTool('select');
      }
      commitChanges(elements, pins, true);
    }
  };

  const selectedElement = elements.find((el) => el.id === selectedId);

  const updateSelectedProp = (patch) => {
    if (!selectedId) return;
    const next = elements.map((el) => (el.id === selectedId ? { ...el, ...patch } : el));
    commitChanges(next, pins, true);
  };

  const recordRecentColor = (hex) => {
    if (!hex || typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/i.test(hex)) return;
    const norm = hex.toUpperCase();
    setRecentColors((prev) => [norm, ...prev.filter((c) => c.toUpperCase() !== norm)].slice(0, 6));
  };

  const applyColorChoice = (prop, color) => {
    recordRecentColor(color);
    if (prop === 'active') {
      setActiveColor(color);
      if (selectedElement && (selectedElement.type === 'pen' || selectedElement.type === 'arrow')) {
        updateSelectedProp({ stroke: color });
      }
      return;
    }
    updateSelectedProp({ [prop]: color });
  };

  const handleEyedropperPick = async (prop) => {
    if (typeof window !== 'undefined' && 'EyeDropper' in window) {
      try {
        const dropper = new window.EyeDropper();
        const result = await dropper.open();
        if (result?.sRGBHex) {
          applyColorChoice(prop, result.sRGBHex);
        }
      } catch {
        // user cancelled EyeDropper
      }
      return;
    }
    setEyedropperProp((prev) => (prev === prop ? null : prop));
  };

  const selectedElements = elements.filter((el) => selectedIds.includes(el.id));
  const groupBounds = selectedElements.length > 1 ? getGroupBounds(selectedElements, elements) : null;
  const deleteSelected = () => {
    if (selectedIds.length === 0) return;
    const delSet = new Set(selectedIds);
    const next = elements
      .filter((el) => !delSet.has(el.id))
      .map((el) => {
        if (el.type !== 'connector') return el;
        return {
          ...el,
          sourceId: delSet.has(el.sourceId) ? null : el.sourceId,
          targetId: delSet.has(el.targetId) ? null : el.targetId,
        };
      });
    setSelectedIds([]);
    commitChanges(next, pins, true);
  };

  const duplicateSelected = () => {
    if (selectedElements.length === 0) return;
    let nextZ = elements.reduce((m, el) => Math.max(m, el.zIndex || 1), 1);
    const idMap = new Map();
    const newGroupId = selectedElements.some((el) => el.groupId) ? `grp-${uid()}` : null;
    const copies = selectedElements.map((el) => {
      const newId = uid();
      idMap.set(el.id, newId);
      nextZ += 1;
      return {
        ...el,
        id: newId,
        groupId: el.groupId ? newGroupId : null,
        x: (el.x || 0) + 28,
        y: (el.y || 0) + 28,
        zIndex: nextZ,
      };
    });
    // Remap internal connector endpoints if both ends were duplicated
    const fixedCopies = copies.map((c) =>
      c.type === 'connector'
        ? {
            ...c,
            sourceId: idMap.get(c.sourceId) || c.sourceId,
            targetId: idMap.get(c.targetId) || c.targetId,
          }
        : c
    );
    const next = [...elements, ...fixedCopies];
    setSelectedIds(fixedCopies.map((c) => c.id));
    commitChanges(next, pins, true);
  };

  const bringToFront = (targetId) => {
    const ids = targetId ? [targetId] : selectedIds;
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    let maxZ = elements.reduce((m, el) => Math.max(m, el.zIndex || 1), 1);
    const next = elements.map((el) => {
      if (!idSet.has(el.id)) return el;
      maxZ += 1;
      return { ...el, zIndex: maxZ };
    });
    commitChanges(next, pins, true);
  };

  const sendToBack = (targetId) => {
    const ids = targetId ? [targetId] : selectedIds;
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const targets = [...elements]
      .filter((el) => idSet.has(el.id))
      .sort((a, b) => (a.zIndex || 1) - (b.zIndex || 1));
    const others = [...elements]
      .filter((el) => !idSet.has(el.id))
      .sort((a, b) => (a.zIndex || 1) - (b.zIndex || 1));
    const zMap = new Map();
    targets.forEach((el, idx) => zMap.set(el.id, idx + 1));
    others.forEach((el, idx) => zMap.set(el.id, targets.length + idx + 1));
    const next = elements.map((el) => ({ ...el, zIndex: zMap.get(el.id) ?? 1 }));
    commitChanges(next, pins, true);
  };

  const groupSelected = () => {
    if (selectedIds.length < 2) return;
    const gid = `grp-${uid()}`;
    const selSet = new Set(selectedIds);
    const next = elements.map((el) => (selSet.has(el.id) ? { ...el, groupId: gid } : el));
    commitChanges(next, pins, true);
  };

  const ungroupSelected = () => {
    if (selectedIds.length === 0) return;
    const selSet = new Set(selectedIds);
    const next = elements.map((el) => (selSet.has(el.id) ? { ...el, groupId: null } : el));
    commitChanges(next, pins, true);
  };

  const alignSelected = (mode) => {
    if (selectedElements.length < 2 || !groupBounds) return;
    const selSet = new Set(selectedIds);
    const next = elements.map((el) => {
      if (!selSet.has(el.id) || el.locked) return el;
      const b = getElementBounds(el, elements);
      let dx = 0;
      let dy = 0;
      if (mode === 'left') dx = groupBounds.left - b.left;
      else if (mode === 'center') dx = groupBounds.cx - b.cx;
      else if (mode === 'right') dx = groupBounds.right - b.right;
      else if (mode === 'top') dy = groupBounds.top - b.top;
      else if (mode === 'middle') dy = groupBounds.cy - b.cy;
      else if (mode === 'bottom') dy = groupBounds.bottom - b.bottom;
      return {
        ...el,
        x: Math.round((el.x || 0) + dx),
        y: Math.round((el.y || 0) + dy),
      };
    });
    commitChanges(next, pins, true);
  };

  const rotateGroupBy = (deltaDeg) => {
    if (selectedElements.length === 0) return;
    if (selectedElements.length === 1) {
      rotateElementBy(selectedElements[0].id, deltaDeg);
      return;
    }
    if (!groupBounds) return;
    const rad = (deltaDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const selSet = new Set(selectedIds);
    const next = elements.map((el) => {
      if (!selSet.has(el.id) || el.locked) return el;
      const oc = getElementCenter(el, elements);
      const rx = oc.x - groupBounds.cx;
      const ry = oc.y - groupBounds.cy;
      const ncx = groupBounds.cx + rx * cos - ry * sin;
      const ncy = groupBounds.cy + rx * sin + ry * cos;
      return {
        ...el,
        x: Math.round((el.x || 0) + (ncx - oc.x)),
        y: Math.round((el.y || 0) + (ncy - oc.y)),
        rotation: normalizeDegrees((el.rotation || 0) + deltaDeg),
      };
    });
    commitChanges(next, pins, true);
  };

  const rotateElementBy = (targetId, deltaDeg) => {
    const id = targetId || selectedId;
    if (!id) return;
    const next = elements.map((el) =>
      el.id === id ? { ...el, rotation: normalizeDegrees((el.rotation || 0) + deltaDeg) } : el
    );
    commitChanges(next, pins, true);
  };

  const embedTaskCard = (task) => {
    const maxZ = elements.reduce((m, el) => Math.max(m, el.zIndex || 1), 1) + 1;
    const centerWorld = {
      x: Math.round((-pan.x + 300) / zoom),
      y: Math.round((-pan.y + 200) / zoom),
    };
    const card = {
      id: uid(),
      type: 'task_card',
      x: centerWorld.x,
      y: centerWorld.y,
      width: 260,
      height: 132,
      fill: '#161F33',
      stroke: '#06B6D4',
      strokeWidth: 2,
      borderRadius: 12,
      text: task.title,
      linkedTaskId: task._id,
      zIndex: maxZ,
    };
    const next = [...elements, card];
    setSelectedId(card.id);
    setShowTaskPicker(false);
    commitChanges(next, pins, true);
  };

  const handleConvertSelectedToTask = async () => {
    if (!selectedElement || !activeBoard) return;
    const task = await onConvertElementToTask({
      title: selectedElement.text?.trim() || `${selectedElement.type.toUpperCase()} from ${activeBoard.title}`,
      description: `Created directly from Figma board "${activeBoard.title}" (${selectedElement.type} element).`,
      linkedCanvasId: activeBoard._id,
      linkedElementId: selectedElement.id,
    });
    if (task) {
      updateSelectedProp({ linkedTaskId: task._id });
    }
  };

  const handleMediaFile = async (file, dropPos = null) => {
    if (!file || !activeBoard) return;
    setMediaError('');
    const isVideo = file.type?.startsWith('video/');
    const isImage = file.type?.startsWith('image/');
    if (!isVideo && !isImage) {
      setMediaError('Please select a valid image or video file.');
      return;
    }
    if (file.size > MAX_MEDIA_BYTES) {
      setMediaError('Media file exceeds 10 MB limit.');
      return;
    }

    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Failed to read media file'));
      reader.readAsDataURL(file);
    });

    const replaceId = replaceMediaElIdRef.current;
    replaceMediaElIdRef.current = null;

    if (replaceId) {
      const next = elements.map((el) =>
        el.id === replaceId
          ? {
              ...el,
              type: isVideo ? 'video' : 'image',
              mediaUrl: dataUrl,
              fileName: file.name,
              text: file.name,
            }
          : el
      );
      commitChanges(next, pins, true);
      return;
    }

    // Determine natural dimensions for images
    let width = isVideo ? 360 : 280;
    let height = isVideo ? 220 : 200;
    if (isImage) {
      await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          const ratio = img.width / Math.max(1, img.height);
          width = Math.min(420, Math.max(160, img.width));
          height = Math.round(width / ratio);
          resolve();
        };
        img.onerror = resolve;
        img.src = dataUrl;
      });
    }

    const worldPos = dropPos || {
      x: Math.round((-pan.x + 260) / zoom),
      y: Math.round((-pan.y + 150) / zoom),
    };

    const maxZ = elements.reduce((m, el) => Math.max(m, el.zIndex || 1), 1) + 1;
    const mediaEl = {
      id: uid(),
      type: isVideo ? 'video' : 'image',
      x: Math.round(worldPos.x),
      y: Math.round(worldPos.y),
      width,
      height,
      fill: '#141416',
      stroke: '#323236',
      strokeWidth: 1.5,
      borderRadius: 12,
      opacity: 1,
      text: file.name,
      fileName: file.name,
      mediaUrl: dataUrl,
      zIndex: maxZ,
    };

    const next = [...elements, mediaEl];
    setSelectedId(mediaEl.id);
    setTool('select');
    commitChanges(next, pins, true);
  };

  const triggerMediaUpload = (acceptType = 'image/*,video/*', replaceId = null) => {
    replaceMediaElIdRef.current = replaceId;
    if (mediaInputRef.current) {
      mediaInputRef.current.accept = acceptType;
      mediaInputRef.current.click();
    }
  };

  const submitPin = (e) => {
    e.preventDefault();
    if (!pinText.trim() || !pendingPinPos) return;
    const newPin = {
      id: uid(),
      x: pendingPinPos.x,
      y: pendingPinPos.y,
      author: user?.id || user?._id,
      authorName: user?.name || 'Collaborator',
      authorColor: user?.avatarColor || '#7C3AED',
      text: pinText.trim(),
      resolved: false,
      createdAt: new Date().toISOString(),
    };
    const nextPins = [...pins, newPin];
    setPendingPinPos(null);
    setPinText('');
    setActivePinId(newPin.id);
    setTool('select');
    commitChanges(elements, nextPins, true);
  };

  const togglePinResolved = (pinId) => {
    const nextPins = pins.map((p) => (p.id === pinId ? { ...p, resolved: !p.resolved } : p));
    commitChanges(elements, nextPins, true);
  };

  const deletePin = (pinId) => {
    const nextPins = pins.filter((p) => p.id !== pinId);
    setActivePinId(null);
    commitChanges(elements, nextPins, true);
  };

  const exportBoardJson = () => {
    if (!activeBoard) return;
    const blob = new Blob([JSON.stringify({ title: activeBoard.title, elements, pins }, null, 2)], {
      type: 'application/json',
    });
    triggerFileDownload(blob, `${activeBoard.title.replace(/\s+/g, '-').toLowerCase()}.collab.json`);
  };

  const exportBoardSvg = () => {
    if (!activeBoard) return;
    const isDark = document.documentElement.classList.contains('dark');
    const svgStr = buildBoardSvgString({ elements, isDark });
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    triggerFileDownload(blob, `${activeBoard.title.replace(/\s+/g, '-').toLowerCase()}.svg`);
  };

  const handleExportPng = async () => {
    if (!activeBoard) return;
    const isDark = document.documentElement.classList.contains('dark');
    await exportBoardAsPng({ title: activeBoard.title, elements, isDark });
  };

  const statusMap = Object.fromEntries(statuses.map((s) => [s.id, s]));

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[var(--bg-app)]">
      {/* Hidden Image/Video Upload Input */}
      <input
        ref={mediaInputRef}
        type="file"
        className="hidden"
        accept="image/*,video/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleMediaFile(f);
          e.target.value = '';
        }}
      />

      {/* Board Bar */}
      <div className="h-11 px-4 border-b border-[var(--border-color)] bg-[var(--bg-sidebar)] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 overflow-x-auto">
          {canvases.map((b) => (
            <div
              key={b._id}
              onClick={() => onSelectCanvas(b._id)}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setBoardMenu({ x: e.clientX, y: e.clientY, kind: 'board', board: b });
              }}
              title="Right-click for Rename or Delete"
              className={`group flex items-center gap-2 px-3 py-1 rounded-lg text-xs font-medium cursor-pointer transition shrink-0 ${
                b._id === activeBoard?._id
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
              }`}
            >
              <span>{b.title}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteCanvas(b._id);
                }}
                title="Delete board"
                className="opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-rose-400"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
          <button
            onClick={() => setNewBoardModal(true)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> New Board
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1">
            <CheckCircle2 className={`w-3.5 h-3.5 ${saveState === 'Saved' ? 'text-[var(--badge-green)]' : 'text-[var(--accent)]'}`} />
            {saveState}
          </span>

          <button
            onClick={() => triggerMediaUpload('image/*')}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] text-xs font-medium cursor-pointer"
            title="Upload Image"
          >
            <ImagePlus className="w-3.5 h-3.5 text-[var(--accent)]" /> Image
          </button>

          <button
            onClick={() => triggerMediaUpload('video/*')}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] text-xs font-medium cursor-pointer"
            title="Upload Video"
          >
            <Video className="w-3.5 h-3.5 text-[var(--accent)]" /> Video
          </button>

          <button
            onClick={() => setShowTaskPicker(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] hover:opacity-85 text-xs font-semibold cursor-pointer"
          >
            <Kanban className="w-3.5 h-3.5" /> Embed Task
          </button>

          <button
            onClick={() => setShowLayers(!showLayers)}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer border ${
              showLayers
                ? 'bg-[var(--bg-elevated)] border-[var(--accent-border)] text-[var(--text-primary)]'
                : 'bg-[var(--bg-surface)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" /> Layers
          </button>

          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setShowExportMenu((v) => !v)}
              title="Export board as PNG, SVG, or JSON"
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] text-xs font-medium cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>
            {showExportMenu && (
              <div className="absolute right-0 top-full mt-1.5 w-44 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl py-1.5 text-xs z-50">
                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenu(false);
                    handleExportPng();
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <FileImage className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Export as PNG
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenu(false);
                    exportBoardSvg();
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <FileCode2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Export as SVG
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenu(false);
                    exportBoardJson();
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2 text-left text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export JSON
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Canvas Workspace */}
      {!activeBoard ? (
        <div className="flex-1 flex flex-col items-center justify-center text-[var(--text-secondary)] gap-3 p-6">
          <p className="text-sm">No design boards in this space yet.</p>
          <button
            onClick={() => setNewBoardModal(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Create Design Board
          </button>
        </div>
      ) : (
      <div className="flex-1 flex relative overflow-hidden">
        {/* Left Layers Drawer (Optional) */}
        {showLayers && (
          <div className="w-56 bg-[var(--bg-sidebar)] border-r border-[var(--border-color)] p-3 overflow-y-auto shrink-0 z-20">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
              Layers ({elements.length})
            </div>
            <div className="space-y-1">
              {[...elements]
                .sort((a, b) => (b.zIndex || 0) - (a.zIndex || 0))
                .map((el) => (
                  <button
                    key={el.id}
                    onClick={() => setSelectedId(el.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between cursor-pointer ${
                      selectedIds.includes(el.id)
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--accent-border)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="truncate">
                      <span className="uppercase text-[10px] text-[var(--text-muted)] mr-1.5">{el.type}</span>
                      {el.text || el.id}
                    </span>
                    {el.locked && <Lock className="w-3 h-3 text-[var(--text-muted)] shrink-0" />}
                  </button>
                ))}
            </div>
          </div>
        )}

        {/* Infinite Canvas Viewport */}
        <div
          ref={containerRef}
          onWheel={handleWheel}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer?.files?.[0];
            if (file && (file.type.startsWith('image/') || file.type.startsWith('video/'))) {
              handleMediaFile(file, toWorld(e.clientX, e.clientY));
            }
          }}
          onContextMenu={(e) => {
            if (!activeBoard) return;
            e.preventDefault();
            setBoardMenu({ x: e.clientX, y: e.clientY, kind: 'board', board: activeBoard });
          }}
          data-canvas-bg="true"
          className={`flex-1 relative overflow-hidden select-none ${
            showGrid ? 'canvas-dot-grid' : ''
          }`}
          style={{
            backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
            backgroundPosition: `${pan.x}px ${pan.y}px`,
            cursor:
              tool === 'hand'
                ? 'grab'
                : tool === 'select'
                ? 'default'
                : 'crosshair',
          }}
        >
          {/* Floating Left Tool Dock */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute left-4 top-4 z-30 bg-[var(--bg-surface)]/95 backdrop-blur border border-[var(--border-color)] rounded-2xl p-1.5 shadow-xl flex flex-col gap-1"
          >
            {TOOLS.map((t) => {
              const Icon = t.icon;
              const active = tool === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTool(t.id)}
                  title={t.label}
                  className={`p-2 rounded-xl transition cursor-pointer ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              );
            })}
            <div className="h-px bg-[var(--border-color)] my-0.5" />
            <button
              onClick={() => triggerMediaUpload('image/*')}
              title="Upload Image"
              className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-hover)] transition cursor-pointer"
            >
              <ImagePlus className="w-4 h-4" />
            </button>
            <button
              onClick={() => triggerMediaUpload('video/*')}
              title="Upload Video"
              className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-hover)] transition cursor-pointer"
            >
              <Video className="w-4 h-4" />
            </button>
            <div className="h-px bg-[var(--border-color)] my-0.5" />
            <label
              title={`Color Picker (${activeColor}) — click to pick drawing color`}
              className="p-1.5 rounded-xl hover:bg-[var(--bg-hover)] transition cursor-pointer flex items-center justify-center relative"
            >
              <span
                className="w-5 h-5 rounded-full border-2 border-[var(--border-color)] shadow-sm block"
                style={{ backgroundColor: activeColor }}
              />
              <input
                type="color"
                value={activeColor}
                onChange={(e) => applyColorChoice('active', e.target.value)}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() => handleEyedropperPick('active')}
              title="Eyedropper — sample color from screen/canvas"
              className={`p-2 rounded-xl transition cursor-pointer ${
                eyedropperProp === 'active'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Pipette className="w-4 h-4" />
            </button>
          </div>

          {eyedropperProp && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute top-4 left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--accent-border)] text-xs font-medium text-[var(--text-primary)] shadow-xl flex items-center gap-2"
            >
              <Pipette className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Click any canvas element to pick color</span>
              <button
                type="button"
                onClick={() => setEyedropperProp(null)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {mediaError && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute top-4 left-20 z-40 px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs flex items-center gap-2 shadow-lg"
            >
              <span>{mediaError}</span>
              <button onClick={() => setMediaError('')} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Floating Bottom Zoom & Undo Bar */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute bottom-4 left-4 z-30 bg-[var(--bg-surface)]/95 backdrop-blur border border-[var(--border-color)] rounded-xl px-2.5 py-1.5 shadow-xl flex items-center gap-1.5 text-xs"
          >
            <button
              onClick={handleUndo}
              disabled={history.length === 0}
              title="Undo (Ctrl+Z)"
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-30 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title="Redo (Ctrl+Shift+Z)"
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-30 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <div className="h-4 w-px bg-[var(--border-color)] mx-0.5" />
            <button
              onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.15).toFixed(2)))}
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="w-11 text-center font-semibold text-[var(--text-primary)]">{Math.round(zoom * 100)}%</span>
            <button
              onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.15).toFixed(2)))}
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                setZoom(1);
                setPan({ x: 80, y: 60 });
              }}
              title="Reset view"
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setShowGrid(!showGrid)}
              title="Toggle dot grid"
              className={`p-1.5 rounded-lg cursor-pointer ${
                showGrid ? 'text-[var(--accent)] bg-[var(--accent-soft)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setSnapToGrid((v) => !v)}
              title={snapToGrid ? 'Snap to Grid: ON (24px)' : 'Snap to Grid: OFF'}
              className={`p-1.5 rounded-lg cursor-pointer ${
                snapToGrid ? 'text-[var(--accent)] bg-[var(--accent-soft)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Magnet className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Transformed World Layer */}
          <div
            data-canvas-bg="true"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: '0 0',
            }}
            className="absolute inset-0 pointer-events-none"
          >
            {/* Render Elements */}
            {[...elements]
              .sort((a, b) => (a.zIndex || 1) - (b.zIndex || 1))
              .map((el) => {
                const isSelected = selectedIds.includes(el.id);
                const showSingleHandles = isSelected && selectedIds.length === 1 && !el.locked;
                const isConnectTarget = hoverConnectId === el.id;
                const isEditing = el.id === editingId;
                const isRotating = el.id === rotatingId;
                const rotStyle = el.rotation ? `rotate(${el.rotation}deg)` : undefined;
                const linkedTask = el.linkedTaskId ? tasks.find((t) => t._id === el.linkedTaskId) : null;

                // Smart Connector Between Elements
                if (el.type === 'connector') {
                  const g = computeConnectorGeometry(el, elements);
                  return (
                    <svg
                      key={el.id}
                      onPointerDown={(e) => handleElementPointerDown(e, el)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!selectedIds.includes(el.id)) setSelectedId(el.id);
                        setBoardMenu({ x: e.clientX, y: e.clientY, kind: 'element', element: el });
                      }}
                      style={{
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        width: 1,
                        height: 1,
                        overflow: 'visible',
                        opacity: el.opacity ?? 1,
                        pointerEvents: 'none',
                      }}
                    >
                      <defs>
                        <marker
                          id={`conn-${el.id}`}
                          markerWidth="10"
                          markerHeight="10"
                          refX="8"
                          refY="3"
                          orient="auto"
                        >
                          <path d="M0,0 L0,6 L9,3 z" fill={isSelected ? '#A855F7' : el.stroke || '#E5A93C'} />
                        </marker>
                      </defs>
                      <path
                        d={g.pathD}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={16}
                        style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                      />
                      {isSelected && (
                        <path
                          d={g.pathD}
                          fill="none"
                          stroke="#A855F7"
                          strokeWidth={(el.strokeWidth || 2.5) + 4}
                          strokeOpacity={0.3}
                          style={{ pointerEvents: 'none' }}
                        />
                      )}
                      <path
                        d={g.pathD}
                        fill="none"
                        stroke={isSelected ? '#A855F7' : el.stroke || '#E5A93C'}
                        strokeWidth={el.strokeWidth || 2.5}
                        markerEnd={`url(#conn-${el.id})`}
                        style={{ pointerEvents: 'none' }}
                      />
                      {isSelected && (
                        <>
                          <circle cx={g.x1} cy={g.y1} r={4.5} fill="#fff" stroke="#A855F7" strokeWidth={2} />
                          <circle cx={g.x2} cy={g.y2} r={4.5} fill="#A855F7" stroke="#fff" strokeWidth={1.5} />
                        </>
                      )}
                    </svg>
                  );
                }

                // Freehand Pen SVG
                if (el.type === 'pen') {
                  const pathD = (el.points || [])
                    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
                    .join(' ');
                  const bounds = getPointsBounds(el);
                  return (
                    <React.Fragment key={el.id}>
                      <svg
                        onPointerDown={(e) => handleElementPointerDown(e, el)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setSelectedId(el.id);
                          setBoardMenu({ x: e.clientX, y: e.clientY, kind: 'element', element: el });
                        }}
                        style={{
                          position: 'absolute',
                          left: el.x,
                          top: el.y,
                          overflow: 'visible',
                          opacity: el.opacity ?? 1,
                          transform: rotStyle,
                          transformOrigin: `${bounds.cx}px ${bounds.cy}px`,
                          pointerEvents: 'auto',
                        }}
                        className="cursor-move"
                      >
                        <path
                          d={pathD}
                          fill="none"
                          stroke={el.stroke || '#38BDF8'}
                          strokeWidth={el.strokeWidth || 3}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        {isSelected && (
                          <path
                            d={pathD}
                            fill="none"
                            stroke="#A855F7"
                            strokeWidth={(el.strokeWidth || 3) + 4}
                            strokeOpacity={0.35}
                            strokeLinecap="round"
                          />
                        )}
                      </svg>
                      {showSingleHandles && (
                        <div
                          style={{
                            position: 'absolute',
                            left: el.x + bounds.minX,
                            top: el.y + bounds.minY,
                            width: bounds.width,
                            height: bounds.height,
                            transform: rotStyle,
                            transformOrigin: 'center center',
                            pointerEvents: 'none',
                          }}
                          className="border border-dashed border-violet-500/70 rounded z-30"
                        >
                          <RotationHandle el={el} isRotating={isRotating} onStart={handleRotatePointerDown} />
                        </div>
                      )}
                    </React.Fragment>
                  );
                }

                // Arrow SVG
                if (el.type === 'arrow') {
                  const p0 = el.points?.[0] || { x: 0, y: 0 };
                  const p1 = el.points?.[1] || { x: el.width || 100, y: 0 };
                  const bounds = getPointsBounds(el);
                  return (
                    <React.Fragment key={el.id}>
                      <svg
                        onPointerDown={(e) => handleElementPointerDown(e, el)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setSelectedId(el.id);
                          setBoardMenu({ x: e.clientX, y: e.clientY, kind: 'element', element: el });
                        }}
                        style={{
                          position: 'absolute',
                          left: el.x,
                          top: el.y,
                          overflow: 'visible',
                          opacity: el.opacity ?? 1,
                          transform: rotStyle,
                          transformOrigin: `${bounds.cx}px ${bounds.cy}px`,
                          pointerEvents: 'auto',
                        }}
                        className="cursor-move"
                      >
                        <defs>
                          <marker
                            id={`arrow-${el.id}`}
                            markerWidth="10"
                            markerHeight="10"
                            refX="8"
                            refY="3"
                            orient="auto"
                          >
                            <path d="M0,0 L0,6 L9,3 z" fill={el.stroke || '#38BDF8'} />
                          </marker>
                        </defs>
                        <line
                          x1={p0.x}
                          y1={p0.y}
                          x2={p1.x}
                          y2={p1.y}
                          stroke={el.stroke || '#38BDF8'}
                          strokeWidth={el.strokeWidth || 2.5}
                          markerEnd={`url(#arrow-${el.id})`}
                        />
                        {isSelected && (
                          <circle cx={p1.x} cy={p1.y} r={5} fill="#A855F7" stroke="#fff" strokeWidth={1.5} />
                        )}
                      </svg>
                      {showSingleHandles && (
                        <div
                          style={{
                            position: 'absolute',
                            left: el.x + bounds.minX,
                            top: el.y + bounds.minY,
                            width: bounds.width,
                            height: bounds.height,
                            transform: rotStyle,
                            transformOrigin: 'center center',
                            pointerEvents: 'none',
                          }}
                          className="border border-dashed border-violet-500/70 rounded z-30"
                        >
                          <RotationHandle el={el} isRotating={isRotating} onStart={handleRotatePointerDown} />
                        </div>
                      )}
                    </React.Fragment>
                  );
                }

                // Uploaded Image Element
                if (el.type === 'image') {
                  return (
                    <div
                      key={el.id}
                      onPointerDown={(e) => handleElementPointerDown(e, el)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedId(el.id);
                        setBoardMenu({ x: e.clientX, y: e.clientY, kind: 'element', element: el });
                      }}
                      style={{
                        position: 'absolute',
                        left: el.x,
                        top: el.y,
                        width: el.width,
                        height: el.height,
                        opacity: el.opacity ?? 1,
                        transform: rotStyle,
                        transformOrigin: 'center center',
                        borderRadius: `${el.borderRadius ?? 12}px`,
                        borderColor: isSelected ? '#A855F7' : el.stroke || 'transparent',
                        borderWidth: el.strokeWidth ?? 1,
                        borderStyle: 'solid',
                        pointerEvents: 'auto',
                      }}
                      className={`cursor-move shadow-xl bg-black/20 ${
                        isSelected ? 'ring-2 ring-violet-500/70' : ''
                      }`}
                    >
                      <div className="w-full h-full overflow-hidden" style={{ borderRadius: `${Math.max(0, (el.borderRadius ?? 12) - 1)}px` }}>
                        <img
                          src={el.mediaUrl}
                          alt={el.fileName || 'Uploaded image'}
                          draggable={false}
                          className="w-full h-full object-contain pointer-events-none select-none"
                        />
                      </div>
                      {showSingleHandles && (
                        <ResizeHandles
                          el={el}
                          isRotating={isRotating}
                          onStart={handleResizePointerDown}
                          onRotateStart={handleRotatePointerDown}
                        />
                      )}
                    </div>
                  );
                }

                // Uploaded Video Element
                if (el.type === 'video') {
                  return (
                    <div
                      key={el.id}
                      onPointerDown={(e) => handleElementPointerDown(e, el)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedId(el.id);
                        setBoardMenu({ x: e.clientX, y: e.clientY, kind: 'element', element: el });
                      }}
                      style={{
                        position: 'absolute',
                        left: el.x,
                        top: el.y,
                        width: el.width,
                        height: el.height,
                        opacity: el.opacity ?? 1,
                        transform: rotStyle,
                        transformOrigin: 'center center',
                        borderRadius: `${el.borderRadius ?? 12}px`,
                        borderColor: isSelected ? '#A855F7' : el.stroke || '#323236',
                        borderWidth: el.strokeWidth ?? 1.5,
                        borderStyle: 'solid',
                        pointerEvents: 'auto',
                      }}
                      className={`bg-[#141416] shadow-2xl flex flex-col ${
                        isSelected ? 'ring-2 ring-violet-500/70' : ''
                      }`}
                    >
                      <div className="w-full h-full flex flex-col overflow-hidden" style={{ borderRadius: `${Math.max(0, (el.borderRadius ?? 12) - 1)}px` }}>
                        <div className="h-6 px-2.5 bg-black/50 border-b border-white/10 flex items-center justify-between text-[10px] text-zinc-300 cursor-move shrink-0">
                          <span className="truncate font-medium">{el.fileName || 'Video'}</span>
                          <span className="text-zinc-500">Drag</span>
                        </div>
                        <video
                          src={el.mediaUrl}
                          controls
                          playsInline
                          onPointerDown={(e) => e.stopPropagation()}
                          className="w-full flex-1 min-h-0 bg-black object-contain"
                        />
                      </div>
                      {showSingleHandles && (
                        <ResizeHandles
                          el={el}
                          isRotating={isRotating}
                          onStart={handleResizePointerDown}
                          onRotateStart={handleRotatePointerDown}
                        />
                      )}
                    </div>
                  );
                }

                // Live ClickUp Task Card embedded on Canvas
                if (el.type === 'task_card') {
                  const st = linkedTask ? statusMap[linkedTask.status] : null;
                  return (
                    <div
                      key={el.id}
                      onPointerDown={(e) => handleElementPointerDown(e, el)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedId(el.id);
                        setBoardMenu({ x: e.clientX, y: e.clientY, kind: 'element', element: el });
                      }}
                      style={{
                        position: 'absolute',
                        left: el.x,
                        top: el.y,
                        width: el.width,
                        minHeight: el.height,
                        opacity: el.opacity ?? 1,
                        transform: rotStyle,
                        transformOrigin: 'center center',
                        pointerEvents: 'auto',
                      }}
                      className={`rounded-xl bg-[var(--bg-surface)] border-2 p-3.5 shadow-xl cursor-move flex flex-col justify-between ${
                        isSelected ? 'border-[var(--accent)] ring-2 ring-[var(--accent-soft)]' : 'border-[var(--accent-border)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-bold uppercase text-white"
                          style={{ backgroundColor: st?.color || '#3B82F6' }}
                        >
                          {st?.label || 'Task'}
                        </span>
                        <span className="text-[10px] uppercase font-semibold text-[var(--accent)]">
                          ClickUp Task
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-[var(--text-primary)] leading-snug mb-2">
                        {linkedTask ? linkedTask.title : el.text}
                      </div>
                      {linkedTask && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenTask(linkedTask);
                          }}
                          className="text-[11px] font-medium text-[var(--link-blue)] hover:underline text-left cursor-pointer"
                        >
                          Open Task Details →
                        </button>
                      )}
                      {showSingleHandles && (
                        <RotationHandle el={el} isRotating={isRotating} onStart={handleRotatePointerDown} />
                      )}
                    </div>
                  );
                }

                // Diamond SVG shape
                if (el.type === 'diamond') {
                  return (
                    <div
                      key={el.id}
                      onPointerDown={(e) => handleElementPointerDown(e, el)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedId(el.id);
                        setBoardMenu({ x: e.clientX, y: e.clientY, kind: 'element', element: el });
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setEditingId(el.id);
                      }}
                      style={{
                        position: 'absolute',
                        left: el.x,
                        top: el.y,
                        width: el.width,
                        height: el.height,
                        opacity: el.opacity ?? 1,
                        transform: rotStyle,
                        transformOrigin: 'center center',
                        pointerEvents: 'auto',
                      }}
                      className={`cursor-move flex items-center justify-center ${
                        isSelected ? 'ring-2 ring-violet-500' : ''
                      }`}
                    >
                      <svg
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        className="absolute inset-0 w-full h-full"
                      >
                        <polygon
                          points="50,2 98,50 50,98 2,50"
                          fill={el.fill || '#1E1B4B'}
                          stroke={el.stroke || '#A855F7'}
                          strokeWidth={2}
                        />
                      </svg>
                      <div className="relative z-10 px-4 text-center text-xs font-medium" style={{ color: el.textColor || '#fff' }}>
                        {isEditing ? (
                          <input
                            autoFocus
                            value={el.text || ''}
                            onChange={(e) =>
                              setElements((prev) =>
                                prev.map((it) => (it.id === el.id ? { ...it, text: e.target.value } : it))
                              )
                            }
                            onBlur={() => {
                              setEditingId(null);
                              commitChanges(elements, pins, true);
                            }}
                            className="bg-transparent text-center w-full focus:outline-none"
                          />
                        ) : (
                          el.text
                        )}
                      </div>
                      {showSingleHandles && (
                        <ResizeHandles
                          el={el}
                          isRotating={isRotating}
                          onStart={handleResizePointerDown}
                          onRotateStart={handleRotatePointerDown}
                        />
                      )}
                    </div>
                  );
                }

                // Frame, Rect, Ellipse, Sticky, Text
                return (
                  <div
                    key={el.id}
                    onPointerDown={(e) => handleElementPointerDown(e, el)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setSelectedId(el.id);
                      setBoardMenu({ x: e.clientX, y: e.clientY, kind: 'element', element: el });
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (!el.locked) setEditingId(el.id);
                    }}
                    style={{
                      position: 'absolute',
                      left: el.x,
                      top: el.y,
                      width: el.width,
                      height: el.height,
                      backgroundColor: el.fill,
                      borderColor: isSelected ? '#A855F7' : el.stroke,
                      borderWidth: el.strokeWidth ?? 1,
                      borderStyle: el.type === 'frame' ? 'solid' : 'solid',
                      borderRadius: el.type === 'ellipse' ? '9999px' : `${el.borderRadius ?? 8}px`,
                      opacity: el.opacity ?? 1,
                      transform: rotStyle,
                      transformOrigin: 'center center',
                      color: el.textColor || '#F8FAFC',
                      fontSize: `${el.fontSize || 14}px`,
                      pointerEvents: 'auto',
                    }}
                    className={`cursor-move p-3 flex flex-col transition-shadow ${
                      el.type === 'sticky' ? 'shadow-xl' : ''
                    } ${isSelected ? 'ring-2 ring-violet-500/70' : ''}`}
                  >
                    {el.type === 'frame' && (
                      isEditing ? (
                        <input
                          autoFocus
                          value={el.text || ''}
                          onChange={(e) =>
                            setElements((prev) =>
                              prev.map((it) => (it.id === el.id ? { ...it, text: e.target.value } : it))
                            )
                          }
                          onBlur={() => {
                            setEditingId(null);
                            commitChanges(elements, pins, true);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') e.currentTarget.blur();
                          }}
                          className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] bg-transparent border-b border-[var(--accent)] focus:outline-none mb-1 -mt-1 w-full"
                        />
                      ) : (
                        <div
                          className="text-[11px] font-bold uppercase tracking-wider mb-1 -mt-1"
                          style={{ color: el.textColor || '#E5A93C' }}
                        >
                          {el.text || 'Frame'}
                        </div>
                      )
                    )}

                    {el.type !== 'frame' && (
                      isEditing ? (
                        <textarea
                          autoFocus
                          value={el.text || ''}
                          onChange={(e) =>
                            setElements((prev) =>
                              prev.map((it) => (it.id === el.id ? { ...it, text: e.target.value } : it))
                            )
                          }
                          onBlur={() => {
                            setEditingId(null);
                            commitChanges(elements, pins, true);
                          }}
                          className="w-full h-full bg-transparent resize-none focus:outline-none"
                          style={{ color: el.textColor || '#F8FAFC', fontSize: `${el.fontSize || 14}px` }}
                        />
                      ) : (
                        <div className="w-full h-full overflow-hidden whitespace-pre-wrap break-words leading-snug">
                          {el.text}
                        </div>
                      )
                    )}

                    {el.linkedTaskId && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (linkedTask) onOpenTask(linkedTask);
                        }}
                        className="mt-auto self-start px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-500/40 text-[10px] font-semibold text-cyan-300 cursor-pointer"
                      >
                        Linked Task →
                      </button>
                    )}

                    {showSingleHandles && (
                      <ResizeHandles
                        el={el}
                        isRotating={isRotating}
                        onStart={handleResizePointerDown}
                        onRotateStart={handleRotatePointerDown}
                      />
                    )}
                  </div>
                );
              })}

            {/* Smart Connector Target Ring */}
            {hoverConnectId && (() => {
              const targetEl = elements.find((x) => x.id === hoverConnectId);
              if (!targetEl) return null;
              const tb = getElementBounds(targetEl, elements);
              return (
                <div
                  style={{
                    left: tb.left - 5,
                    top: tb.top - 5,
                    width: tb.width + 10,
                    height: tb.height + 10,
                  }}
                  className="absolute rounded-xl border-2 border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.45)] pointer-events-none z-40"
                />
              );
            })()}

            {/* Multi-Select Group Bounding Box & Group Rotation Handle */}
            {groupBounds && (
              <div
                style={{
                  left: groupBounds.left - 4,
                  top: groupBounds.top - 4,
                  width: groupBounds.width + 8,
                  height: groupBounds.height + 8,
                }}
                className="absolute border-2 border-dashed border-violet-500/80 rounded-lg pointer-events-none z-30"
              >
                <div
                  onPointerDown={(e) => handleGroupRotatePointerDown(e, groupBounds)}
                  title="Drag to rotate selected group (Hold Shift to snap 15°)"
                  className="absolute -top-8 left-1/2 -translate-x-1/2 flex flex-col items-center z-40 cursor-grab active:cursor-grabbing pointer-events-auto"
                >
                  <div className="w-5 h-5 rounded-full bg-white border-2 border-violet-600 shadow-md flex items-center justify-center hover:scale-110 transition">
                    <RotateCw className="w-2.5 h-2.5 text-violet-700" />
                  </div>
                  <div className="w-px h-3 bg-violet-500/80" />
                </div>
              </div>
            )}

            {/* Marquee Selection Box */}
            {marqueeRect && marqueeRect.width > 1 && (
              <div
                style={{
                  left: marqueeRect.left,
                  top: marqueeRect.top,
                  width: marqueeRect.width,
                  height: marqueeRect.height,
                }}
                className="absolute border border-violet-400 bg-violet-500/15 rounded-sm pointer-events-none z-50"
              />
            )}

            {/* Smart Magnetic Alignment Guides */}
            {(alignGuides.vertical.length > 0 || alignGuides.horizontal.length > 0) && (
              <svg
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  width: 1,
                  height: 1,
                  overflow: 'visible',
                  pointerEvents: 'none',
                }}
                className="z-50"
              >
                {alignGuides.vertical.map((g, idx) => (
                  <line
                    key={`vg-${idx}`}
                    x1={g.x}
                    y1={g.y1}
                    x2={g.x}
                    y2={g.y2}
                    stroke="#EC4899"
                    strokeWidth={1.5 / zoom}
                    strokeDasharray={`${4 / zoom} ${3 / zoom}`}
                  />
                ))}
                {alignGuides.horizontal.map((g, idx) => (
                  <line
                    key={`hg-${idx}`}
                    x1={g.x1}
                    y1={g.y}
                    x2={g.x2}
                    y2={g.y}
                    stroke="#EC4899"
                    strokeWidth={1.5 / zoom}
                    strokeDasharray={`${4 / zoom} ${3 / zoom}`}
                  />
                ))}
              </svg>
            )}

            {/* Spatial Comment Pins */}
            {pins.map((pin) => (
              <div
                key={pin.id}
                data-pin-popover="true"
                style={{ left: pin.x, top: pin.y, pointerEvents: 'auto' }}
                className="absolute -translate-x-1/2 -translate-y-full z-40"
              >
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setActivePinId(activePinId === pin.id ? null : pin.id);
                  }}
                  className={`w-7 h-7 rounded-full rounded-bl-none flex items-center justify-center text-white text-xs font-bold shadow-lg border-2 border-white cursor-pointer transition ${
                    pin.resolved ? 'opacity-50 grayscale' : ''
                  }`}
                  style={{ backgroundColor: pin.authorColor || '#7C3AED' }}
                >
                  {pin.authorName?.charAt(0) || 'C'}
                </button>

                {activePinId === pin.id && (
                  <div className="mt-2 w-64 p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl text-xs">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-semibold text-[var(--text-primary)]">{pin.authorName}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => togglePinResolved(pin.id)}
                          className="text-[var(--badge-green)] hover:opacity-80 text-[11px] font-medium cursor-pointer"
                        >
                          {pin.resolved ? 'Reopen' : 'Resolve'}
                        </button>
                        <button
                          onClick={() => deletePin(pin.id)}
                          className="text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <p className="text-[var(--text-secondary)] leading-relaxed">{pin.text}</p>
                  </div>
                )}
              </div>
            ))}

            {/* Pending Pin Popover */}
            {pendingPinPos && (
              <form
                data-pin-popover="true"
                onSubmit={submitPin}
                style={{ left: pendingPinPos.x, top: pendingPinPos.y, pointerEvents: 'auto' }}
                className="absolute z-50 w-64 p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--accent)] shadow-2xl"
              >
                <textarea
                  autoFocus
                  rows={2}
                  value={pinText}
                  onChange={(e) => setPinText(e.target.value)}
                  placeholder="Leave spatial feedback..."
                  className="w-full bg-[var(--bg-input)] border border-[var(--border-color)] rounded-lg p-2 text-xs text-[var(--text-primary)] focus:outline-none mb-2"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPendingPinPos(null)}
                    className="px-2.5 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-semibold cursor-pointer"
                  >
                    Post Pin
                  </button>
                </div>
              </form>
            )}

            {/* Live Remote Cursors */}
            {Object.entries(remoteCursors).map(([sid, cur]) => (
              <div
                key={sid}
                style={{ left: cur.x, top: cur.y }}
                className="absolute pointer-events-none z-50 transition-all duration-75"
              >
                <MousePointer2
                  className="w-4 h-4 -rotate-12"
                  style={{ color: cur.user?.avatarColor || '#06B6D4', fill: cur.user?.avatarColor || '#06B6D4' }}
                />
                <span
                  className="ml-3 -mt-1 inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold text-white shadow"
                  style={{ backgroundColor: cur.user?.avatarColor || '#06B6D4' }}
                >
                  {cur.user?.name || 'Teammate'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Multi-Select Properties Inspector */}
        {selectedElements.length > 1 && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="w-64 bg-[var(--bg-sidebar)] border-l border-[var(--border-color)] p-4 overflow-y-auto shrink-0 z-20 space-y-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                {selectedElements.length} Selected
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={duplicateSelected}
                  title="Duplicate (Ctrl+D)"
                  className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={deleteSelected}
                  title="Delete selected"
                  className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Grouping Actions */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={groupSelected}
                title="Group selected elements (Ctrl+G)"
                className="py-1.5 px-2 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90"
              >
                <Group className="w-3.5 h-3.5" /> Group
              </button>
              <button
                type="button"
                onClick={ungroupSelected}
                disabled={!selectedElements.some((el) => el.groupId)}
                title="Ungroup (Ctrl+Shift+G)"
                className="py-1.5 px-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[var(--bg-hover)] disabled:opacity-40"
              >
                <Ungroup className="w-3.5 h-3.5" /> Ungroup
              </button>
            </div>

            {/* Align Elements */}
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                Align Selection
              </label>
              <div className="grid grid-cols-6 gap-1">
                <button
                  type="button"
                  onClick={() => alignSelected('left')}
                  title="Align Left"
                  className="p-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
                >
                  <AlignLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => alignSelected('center')}
                  title="Align Horizontal Center"
                  className="p-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
                >
                  <AlignCenter className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => alignSelected('right')}
                  title="Align Right"
                  className="p-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
                >
                  <AlignRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => alignSelected('top')}
                  title="Align Top"
                  className="p-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
                >
                  <AlignStartHorizontal className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => alignSelected('middle')}
                  title="Align Vertical Middle"
                  className="p-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
                >
                  <AlignCenterHorizontal className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => alignSelected('bottom')}
                  title="Align Bottom"
                  className="p-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
                >
                  <AlignEndHorizontal className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Rotate Group */}
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                Rotate Selection
              </label>
              <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => rotateGroupBy(-90)}
                  className="py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> -90°
                </button>
                <button
                  type="button"
                  onClick={() => rotateGroupBy(45)}
                  className="py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                >
                  +45°
                </button>
                <button
                  type="button"
                  onClick={() => rotateGroupBy(90)}
                  className="py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <RotateCw className="w-3 h-3" /> +90°
                </button>
              </div>
            </div>

            {/* Z-Order */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border-color)]">
              <button
                onClick={() => bringToFront()}
                title="Ctrl+]"
                className="py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-primary)] flex items-center justify-center gap-1 cursor-pointer"
              >
                <ArrowUp className="w-3 h-3" /> Front
              </button>
              <button
                onClick={() => sendToBack()}
                title="Ctrl+["
                className="py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-primary)] flex items-center justify-center gap-1 cursor-pointer"
              >
                <ArrowDown className="w-3 h-3" /> Back
              </button>
            </div>

            <div className="text-[10px] text-[var(--text-muted)] space-y-1 pt-2 border-t border-[var(--border-color)]">
              <div>Arrow keys: nudge 1px (Shift: 10px)</div>
              <div>Ctrl+] / [: Front / Back • Ctrl+G: Group</div>
            </div>
          </div>
        )}

        {/* Right Figma Properties Inspector */}
        {selectedElement && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="w-64 bg-[var(--bg-sidebar)] border-l border-[var(--border-color)] p-4 overflow-y-auto shrink-0 z-20 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] truncate">
                  {selectedElement.type}
                </span>
                {selectedElement.groupId && (
                  <button
                    type="button"
                    onClick={ungroupSelected}
                    title="Ungroup (Ctrl+Shift+G)"
                    className="px-1.5 py-0.5 rounded bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] text-[10px] font-semibold cursor-pointer"
                  >
                    Ungroup
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => updateSelectedProp({ locked: !selectedElement.locked })}
                  title={selectedElement.locked ? 'Unlock' : 'Lock'}
                  className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {selectedElement.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                </button>
                <button
                  onClick={duplicateSelected}
                  title="Duplicate (Ctrl+D)"
                  className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={deleteSelected}
                  title="Delete"
                  className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* ClickUp Task Bridge */}
            {selectedElement.type !== 'task_card' && (
              <div className="p-3 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)]">
                <div className="text-[11px] font-semibold text-[var(--text-primary)] mb-1 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" /> ClickUp Bridge
                </div>
                {selectedElement.linkedTaskId ? (
                  <button
                    onClick={() => {
                      const t = tasks.find((tk) => tk._id === selectedElement.linkedTaskId);
                      if (t) onOpenTask(t);
                    }}
                    className="w-full py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--accent-border)] text-[var(--accent)] text-xs font-semibold cursor-pointer"
                  >
                    Open Linked Task →
                  </button>
                ) : (
                  <button
                    onClick={handleConvertSelectedToTask}
                    className="w-full py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
                  >
                    Convert to ClickUp Task
                  </button>
                )}
              </div>
            )}

            {/* Coordinates */}
            <div className="grid grid-cols-2 gap-2">
              {[
                ['X', 'x'],
                ['Y', 'y'],
                ['W', 'width'],
                ['H', 'height'],
              ].map(([lbl, key]) => (
                <div key={key} className="bg-[var(--bg-input)] border border-[var(--border-color)] rounded-lg px-2 py-1.5 flex items-center justify-between">
                  <span className="text-[10px] text-[var(--text-muted)] font-semibold">{lbl}</span>
                  <input
                    type="number"
                    value={Math.round(selectedElement[key] || 0)}
                    onChange={(e) => updateSelectedProp({ [key]: Number(e.target.value) })}
                    className="w-14 bg-transparent text-right text-xs text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
              ))}
            </div>

            {/* Rotation Control */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                  <RotateCw className="w-3 h-3" /> Rotation
                </span>
                <div className="bg-[var(--bg-input)] border border-[var(--border-color)] rounded-lg px-2 py-1 flex items-center gap-1">
                  <input
                    type="number"
                    value={Math.round(selectedElement.rotation || 0)}
                    onChange={(e) => updateSelectedProp({ rotation: normalizeDegrees(e.target.value) })}
                    className="w-12 bg-transparent text-right text-xs text-[var(--text-primary)] focus:outline-none"
                  />
                  <span className="text-[10px] text-[var(--text-muted)]">°</span>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={359}
                value={normalizeDegrees(selectedElement.rotation || 0)}
                onChange={(e) => updateSelectedProp({ rotation: Number(e.target.value) })}
                className="w-full accent-[var(--accent)]"
              />
              <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => rotateElementBy(selectedElement.id, -90)}
                  title="Rotate 90° left"
                  className="py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> -90°
                </button>
                <button
                  type="button"
                  onClick={() => updateSelectedProp({ rotation: 0 })}
                  title="Reset rotation to 0°"
                  className="py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                >
                  0°
                </button>
                <button
                  type="button"
                  onClick={() => rotateElementBy(selectedElement.id, 90)}
                  title="Rotate 90° right"
                  className="py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <RotateCw className="w-3 h-3" /> +90°
                </button>
              </div>
            </div>

            {/* Smart Connector Routing Style */}
            {selectedElement.type === 'connector' && (
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                  Connector Path
                </label>
                <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                  {[
                    ['curved', 'Curved'],
                    ['elbow', 'Elbow'],
                    ['straight', 'Straight'],
                  ].map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => updateSelectedProp({ connectorStyle: val })}
                      className={`py-1.5 rounded-lg border font-medium transition cursor-pointer ${
                        (selectedElement.connectorStyle || 'curved') === val
                          ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)] font-semibold'
                          : 'bg-[var(--bg-surface)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Fill Color Picker */}
            <InspectorColorSection
              label="Fill Color"
              value={selectedElement.fill}
              fallbackHex="#2A2A2D"
              allowTransparent
              recentColors={recentColors}
              eyedropperActive={eyedropperProp === 'fill'}
              onPick={(color) => applyColorChoice('fill', color)}
              onEyedropper={() => handleEyedropperPick('fill')}
            />

            {/* Stroke Color Picker */}
            <InspectorColorSection
              label="Stroke Color"
              value={selectedElement.stroke}
              fallbackHex="#E5A93C"
              allowTransparent
              recentColors={recentColors}
              eyedropperActive={eyedropperProp === 'stroke'}
              onPick={(color) => applyColorChoice('stroke', color)}
              onEyedropper={() => handleEyedropperPick('stroke')}
            />

            {/* Text Color Picker */}
            <InspectorColorSection
              label="Text Color"
              value={selectedElement.textColor}
              fallbackHex="#ECECEF"
              recentColors={recentColors}
              eyedropperActive={eyedropperProp === 'textColor'}
              onPick={(color) => applyColorChoice('textColor', color)}
              onEyedropper={() => handleEyedropperPick('textColor')}
            />

            {/* Opacity & Radius */}
            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1">
                  <span>Opacity</span>
                  <span>{Math.round((selectedElement.opacity ?? 1) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={selectedElement.opacity ?? 1}
                  onChange={(e) => updateSelectedProp({ opacity: Number(e.target.value) })}
                  className="w-full accent-[var(--accent)]"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1">
                  <span>Corner Radius</span>
                  <span>{selectedElement.borderRadius ?? 8}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={48}
                  value={selectedElement.borderRadius ?? 8}
                  onChange={(e) => updateSelectedProp({ borderRadius: Number(e.target.value) })}
                  className="w-full accent-[var(--accent)]"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1">
                  <span>Font Size</span>
                  <span>{selectedElement.fontSize ?? 14}px</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={36}
                  value={selectedElement.fontSize ?? 14}
                  onChange={(e) => updateSelectedProp({ fontSize: Number(e.target.value) })}
                  className="w-full accent-[var(--accent)]"
                />
              </div>
            </div>

            {/* Layer Order */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border-color)]">
              <button
                onClick={() => bringToFront(selectedElement.id)}
                className="py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-primary)] flex items-center justify-center gap-1 cursor-pointer"
              >
                <ArrowUp className="w-3 h-3" /> Front
              </button>
              <button
                onClick={() => sendToBack(selectedElement.id)}
                className="py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-primary)] flex items-center justify-center gap-1 cursor-pointer"
              >
                <ArrowDown className="w-3 h-3" /> Back
              </button>
            </div>
          </div>
        )}
      </div>
      )}

      {/* Embed Task Picker Modal */}
      {showTaskPicker && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl overflow-hidden text-[var(--text-primary)]">
            <div className="px-5 py-4 border-b border-[var(--border-color)] flex items-center justify-between">
              <h3 className="font-bold text-sm font-display">Embed ClickUp Task on Canvas</h3>
              <button onClick={() => setShowTaskPicker(false)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 max-h-80 overflow-y-auto space-y-2">
              {tasks.map((t) => (
                <button
                  key={t._id}
                  onClick={() => embedTaskCard(t)}
                  className="w-full text-left p-3 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="text-xs font-semibold text-[var(--text-primary)] truncate">{t.title}</span>
                  <span
                    className="px-2 py-0.5 rounded text-[10px] font-bold text-white shrink-0"
                    style={{ backgroundColor: statusMap[t.status]?.color || '#E5A93C' }}
                  >
                    {statusMap[t.status]?.label || t.status}
                  </span>
                </button>
              ))}
              {tasks.length === 0 && (
                <p className="text-xs text-[var(--text-muted)] text-center py-6">No tasks in this space yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create New Board Modal */}
      {newBoardModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl p-5 text-[var(--text-primary)]">
            <h3 className="font-bold text-base font-display mb-3">Create Design Board</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newBoardTitle.trim()) return;
                await onCreateCanvas(newBoardTitle.trim());
                setNewBoardTitle('');
                setNewBoardModal(false);
              }}
              className="space-y-4"
            >
              <input
                type="text"
                autoFocus
                required
                value={newBoardTitle}
                onChange={(e) => setNewBoardTitle(e.target.value)}
                placeholder="e.g. Mobile App Wireframes"
                className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewBoardModal(false)}
                  className="px-3.5 py-2 rounded-lg bg-[var(--bg-elevated)] text-xs text-[var(--text-primary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Board & Element Right-Click Context Menu */}
      {boardMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ left: boardMenu.x, top: boardMenu.y }}
          className="fixed z-50 w-44 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl py-1.5 text-xs"
        >
          {boardMenu.kind === 'element' ? (
            <>
              <button
                onClick={() => {
                  const targetEl = boardMenu.element;
                  setBoardMenu(null);
                  if (targetEl.type === 'image' || targetEl.type === 'video') {
                    triggerMediaUpload(targetEl.type === 'video' ? 'video/*' : 'image/*', targetEl.id);
                  } else if (['frame', 'rect', 'ellipse', 'diamond', 'sticky', 'text'].includes(targetEl.type)) {
                    setSelectedId(targetEl.id);
                    setEditingId(targetEl.id);
                  }
                }}
                className="w-full px-3 py-2 flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-[var(--accent)]" />
                Edit
              </button>
              <button
                onClick={() => {
                  const targetEl = boardMenu.element;
                  setBoardMenu(null);
                  if (selectedIds.length > 1) {
                    rotateGroupBy(90);
                  } else {
                    rotateElementBy(targetEl.id, 90);
                  }
                }}
                className="w-full px-3 py-2 flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5 text-[var(--accent)]" />
                Rotate +90°
              </button>
              {selectedIds.length > 1 && (
                <button
                  onClick={() => {
                    setBoardMenu(null);
                    groupSelected();
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <Group className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Group ({selectedIds.length})
                </button>
              )}
              {(selectedIds.some((id) => elements.find((x) => x.id === id)?.groupId) || boardMenu.element?.groupId) && (
                <button
                  onClick={() => {
                    setBoardMenu(null);
                    ungroupSelected();
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <Ungroup className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Ungroup
                </button>
              )}
              <button
                onClick={() => {
                  const targetEl = boardMenu.element;
                  setBoardMenu(null);
                  bringToFront(selectedIds.length > 1 ? null : targetEl.id);
                }}
                className="w-full px-3 py-2 flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5 text-[var(--accent)]" />
                Bring to Front
              </button>
              <button
                onClick={() => {
                  const targetEl = boardMenu.element;
                  setBoardMenu(null);
                  sendToBack(selectedIds.length > 1 ? null : targetEl.id);
                }}
                className="w-full px-3 py-2 flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5 text-[var(--accent)]" />
                Send to Back
              </button>
              <div className="my-1 border-t border-[var(--border-color)]" />
              <button
                onClick={() => {
                  const targetEl = boardMenu.element;
                  setBoardMenu(null);
                  if (selectedIds.length > 1 && selectedIds.includes(targetEl.id)) {
                    deleteSelected();
                  } else {
                    const next = elements.filter((item) => item.id !== targetEl.id);
                    setSelectedIds((prev) => prev.filter((id) => id !== targetEl.id));
                    commitChanges(next, pins, true);
                  }
                }}
                className="w-full px-3 py-2 flex items-center gap-2 text-left text-rose-400 hover:bg-rose-500/10 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete{selectedIds.length > 1 ? ` (${selectedIds.length})` : ''}
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => {
                  const target = boardMenu.board;
                  setBoardMenu(null);
                  setRenameBoardModal({ open: true, board: target, title: target.title });
                }}
                className="w-full px-3 py-2 flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-[var(--accent)]" />
                Edit
              </button>
              <button
                onClick={() => {
                  const targetEl = boardMenu.element;
                  setBoardMenu(null);
                  rotateElementBy(targetEl.id, 90);
                }}
                className="w-full px-3 py-2 flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5 text-[var(--accent)]" />
                Rotate +90°
              </button>
              <button
                onClick={() => {
                  const targetEl = boardMenu.element;
                  setBoardMenu(null);
                  bringToFront(targetEl.id);
                }}
                className="w-full px-3 py-2 flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5 text-[var(--accent)]" />
                Bring to Front
              </button>
              <button
                onClick={() => {
                  const targetEl = boardMenu.element;
                  setBoardMenu(null);
                  sendToBack(targetEl.id);
                }}
                className="w-full px-3 py-2 flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5 text-[var(--accent)]" />
                Send to Back
              </button>
              <div className="my-1 border-t border-[var(--border-color)]" />
              <button
                onClick={() => {
                  const target = boardMenu.board;
                  setBoardMenu(null);
                  onDeleteCanvas(target._id);
                }}
                className="w-full px-3 py-2 flex items-center gap-2 text-left text-rose-400 hover:bg-rose-500/10 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </>
          )}
        </div>
      )}

      {/* Rename Board Modal */}
      {renameBoardModal.open && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl p-5 text-[var(--text-primary)]">
            <h3 className="font-bold text-base font-display mb-3">Rename Design Board</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!renameBoardModal.title.trim() || !renameBoardModal.board) return;
                await onSaveCanvas(renameBoardModal.board._id, { title: renameBoardModal.title.trim() });
                setRenameBoardModal({ open: false, board: null, title: '' });
              }}
              className="space-y-4"
            >
              <input
                type="text"
                autoFocus
                required
                value={renameBoardModal.title}
                onChange={(e) => setRenameBoardModal((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="Board name"
                className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRenameBoardModal({ open: false, board: null, title: '' })}
                  className="px-3.5 py-2 rounded-lg bg-[var(--bg-elevated)] text-xs text-[var(--text-primary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
                >
                  Save Name
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function InspectorColorSection({
  label,
  value,
  fallbackHex = '#E5A93C',
  allowTransparent = false,
  recentColors = [],
  eyedropperActive = false,
  onPick,
  onEyedropper,
}) {
  const isHex = typeof value === 'string' && /^#[0-9a-fA-F]{6}$/i.test(value);
  const pickerHex = isHex ? value : fallbackHex;
  const isTransparent = value === 'transparent';
  const [hexDraft, setHexDraft] = useState(value || fallbackHex);

  useEffect(() => {
    setHexDraft(value || fallbackHex);
  }, [value, fallbackHex]);

  const commitHexDraft = () => {
    const trimmed = hexDraft.trim();
    if (allowTransparent && trimmed.toLowerCase() === 'transparent') {
      onPick('transparent');
      return;
    }
    const normalized = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
    if (/^#[0-9a-fA-F]{6}$/.test(normalized)) {
      onPick(normalized.toUpperCase());
    } else if (/^#[0-9a-fA-F]{3}$/.test(normalized)) {
      const r = normalized[1];
      const g = normalized[2];
      const b = normalized[3];
      onPick(`#${r}${r}${g}${g}${b}${b}`.toUpperCase());
    } else {
      setHexDraft(value || fallbackHex);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          {label}
        </label>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onEyedropper}
            title={`Sample ${label.toLowerCase()} with eyedropper`}
            className={`p-1 rounded border transition cursor-pointer ${
              eyedropperActive
                ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                : 'bg-[var(--bg-input)] border-[var(--border-color)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Pipette className="w-3 h-3" />
          </button>
          {allowTransparent && (
            <button
              type="button"
              onClick={() => onPick('transparent')}
              title="Set transparent"
              className={`p-1 rounded border transition cursor-pointer ${
                isTransparent
                  ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                  : 'bg-[var(--bg-input)] border-[var(--border-color)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Ban className="w-3 h-3" />
            </button>
          )}
          <input
            type="color"
            value={pickerHex}
            onChange={(e) => onPick(e.target.value.toUpperCase())}
            title={`Pick custom ${label.toLowerCase()}`}
            className="w-5 h-5 rounded overflow-hidden border border-[var(--border-color)] cursor-pointer bg-transparent p-0"
          />
        </div>
      </div>

      {/* Hex Input + Preview */}
      <div className="flex items-center gap-2 bg-[var(--bg-input)] border border-[var(--border-color)] rounded-lg px-2 py-1">
        <label
          title="Open color picker"
          className="w-4 h-4 rounded border border-[var(--border-color)] shrink-0 cursor-pointer block"
          style={{
            backgroundColor: isTransparent ? 'transparent' : pickerHex,
            backgroundImage: isTransparent
              ? 'linear-gradient(45deg, rgba(128,128,128,0.35) 25%, transparent 25%, transparent 75%, rgba(128,128,128,0.35) 75%), linear-gradient(45deg, rgba(128,128,128,0.35) 25%, transparent 25%, transparent 75%, rgba(128,128,128,0.35) 75%)'
              : undefined,
            backgroundSize: isTransparent ? '8px 8px' : undefined,
            backgroundPosition: isTransparent ? '0 0, 4px 4px' : undefined,
          }}
        >
          <input
            type="color"
            value={pickerHex}
            onChange={(e) => onPick(e.target.value.toUpperCase())}
            className="sr-only"
          />
        </label>
        <input
          type="text"
          value={hexDraft}
          onChange={(e) => setHexDraft(e.target.value)}
          onBlur={commitHexDraft}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitHexDraft();
              e.currentTarget.blur();
            }
          }}
          placeholder="#E5A93C"
          className="w-full bg-transparent text-xs font-mono text-[var(--text-primary)] focus:outline-none uppercase"
        />
      </div>

      <div className="grid grid-cols-6 gap-1.5">
        {SWATCHES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onPick(c)}
            className={`w-6 h-6 rounded-md border border-[var(--border-color)] cursor-pointer ${
              value?.toUpperCase?.() === c.toUpperCase() ? 'ring-2 ring-[var(--accent)]' : ''
            }`}
            style={{ backgroundColor: c }}
          />
        ))}
      </div>

      {recentColors.length > 0 && (
        <div className="flex items-center gap-1.5 pt-0.5">
          <span className="text-[10px] text-[var(--text-muted)] shrink-0">Recent:</span>
          <div className="flex items-center gap-1 flex-wrap">
            {recentColors.map((c) => (
              <button
                key={c}
                type="button"
                title={c}
                onClick={() => onPick(c)}
                className={`w-4 h-4 rounded border border-[var(--border-color)] cursor-pointer ${
                  value?.toUpperCase?.() === c.toUpperCase() ? 'ring-2 ring-[var(--accent)]' : ''
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function RotationHandle({ el, isRotating, onStart }) {
  return (
    <div
      onPointerDown={(e) => onStart(e, el)}
      title="Drag to rotate (Hold Shift to snap 15°)"
      className="absolute -top-8 left-1/2 -translate-x-1/2 flex flex-col items-center z-40 cursor-grab active:cursor-grabbing pointer-events-auto"
    >
      {isRotating && (
        <span className="mb-1 px-1.5 py-0.5 rounded bg-[var(--accent)] text-[var(--accent-fg)] text-[10px] font-bold shadow-md whitespace-nowrap">
          {Math.round(el.rotation || 0)}°
        </span>
      )}
      <div className="w-5 h-5 rounded-full bg-white border-2 border-violet-600 shadow-md flex items-center justify-center hover:scale-110 transition">
        <RotateCw className="w-2.5 h-2.5 text-violet-700" />
      </div>
      <div className="w-px h-3 bg-violet-500/80" />
    </div>
  );
}

function ResizeHandles({ el, isRotating, onStart, onRotateStart }) {
  const handles = [
    { id: 'nw', className: '-top-1.5 -left-1.5 cursor-nwse-resize' },
    { id: 'ne', className: '-top-1.5 -right-1.5 cursor-nesw-resize' },
    { id: 'sw', className: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
    { id: 'se', className: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
  ];

  return (
    <>
      {onRotateStart && <RotationHandle el={el} isRotating={isRotating} onStart={onRotateStart} />}
      {handles.map((h) => (
        <div
          key={h.id}
          onPointerDown={(e) => onStart(e, el, h.id)}
          className={`absolute w-3 h-3 bg-white border-2 border-violet-600 rounded-sm z-30 ${h.className}`}
        />
      ))}
    </>
  );
}
