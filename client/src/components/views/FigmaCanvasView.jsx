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
} from 'lucide-react';
import { getSocket } from '../../lib/socket';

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
  const [selectedId, setSelectedId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [activePinId, setActivePinId] = useState(null);
  const [showGrid, setShowGrid] = useState(true);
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

  // Dismiss board right-click menu on outside click or Escape
  useEffect(() => {
    if (!boardMenu) return;
    const close = () => setBoardMenu(null);
    const onKey = (e) => {
      if (e.key === 'Escape') setBoardMenu(null);
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [boardMenu]);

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
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'd' && selectedId) {
        e.preventDefault();
        duplicateSelected();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        deleteSelected();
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
        setSelectedId(null);
        setEditingId(null);
        setActivePinId(null);
      }
      return;
    }

    // Creating a new element
    const id = uid();
    const maxZ = elements.reduce((m, el) => Math.max(m, el.zIndex || 1), 1) + 1;

    if (tool === 'pen') {
      const penEl = {
        id,
        type: 'pen',
        x: pt.x,
        y: pt.y,
        width: 1,
        height: 1,
        stroke: '#38BDF8',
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
        stroke: '#E5A93C',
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
    if (e.button === 2) {
      setSelectedId(el.id);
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

    setSelectedId(el.id);
    setActivePinId(null);
    if (el.locked || editingId === el.id) return;

    const pt = toWorld(e.clientX, e.clientY);
    interactionRef.current = {
      mode: 'move',
      elementId: el.id,
      startPt: pt,
      origEl: { ...el },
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

    if (inter.mode === 'move') {
      const dx = pt.x - inter.startPt.x;
      const dy = pt.y - inter.startPt.y;
      setElements((prev) =>
        prev.map((item) =>
          item.id === inter.elementId
            ? { ...item, x: Math.round(inter.origEl.x + dx), y: Math.round(inter.origEl.y + dy) }
            : item
        )
      );
      return;
    }

    if (inter.mode === 'resize') {
      const dx = pt.x - inter.startPt.x;
      const dy = pt.y - inter.startPt.y;
      const o = inter.origEl;
      let nx = o.x;
      let ny = o.y;
      let nw = o.width;
      let nh = o.height;

      if (inter.handle.includes('e')) nw = Math.max(40, o.width + dx);
      if (inter.handle.includes('s')) nh = Math.max(30, o.height + dy);
      if (inter.handle.includes('w')) {
        const nextW = Math.max(40, o.width - dx);
        nx = o.x + (o.width - nextW);
        nw = nextW;
      }
      if (inter.handle.includes('n')) {
        const nextH = Math.max(30, o.height - dy);
        ny = o.y + (o.height - nextH);
        nh = nextH;
      }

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

    if (['move', 'resize', 'draw_pen', 'create_drag'].includes(inter.mode)) {
      if (inter.mode === 'create_drag') {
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

  const deleteSelected = () => {
    if (!selectedId) return;
    const next = elements.filter((el) => el.id !== selectedId);
    setSelectedId(null);
    commitChanges(next, pins, true);
  };

  const duplicateSelected = () => {
    if (!selectedElement) return;
    const copy = {
      ...selectedElement,
      id: uid(),
      x: selectedElement.x + 28,
      y: selectedElement.y + 28,
      zIndex: elements.reduce((m, el) => Math.max(m, el.zIndex || 1), 1) + 1,
    };
    const next = [...elements, copy];
    setSelectedId(copy.id);
    commitChanges(next, pins, true);
  };

  const bringToFront = (targetId) => {
    const id = targetId || selectedId;
    if (!id) return;
    const maxZ = elements.reduce((m, el) => Math.max(m, el.zIndex || 1), 1);
    const next = elements.map((el) => (el.id === id ? { ...el, zIndex: maxZ + 1 } : el));
    commitChanges(next, pins, true);
  };

  const sendToBack = (targetId) => {
    const id = targetId || selectedId;
    if (!id) return;
    const others = [...elements]
      .filter((el) => el.id !== id)
      .sort((a, b) => (a.zIndex || 1) - (b.zIndex || 1));
    const zMap = new Map();
    zMap.set(id, 1);
    others.forEach((el, idx) => zMap.set(el.id, idx + 2));
    const next = elements.map((el) => ({ ...el, zIndex: zMap.get(el.id) ?? 1 }));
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
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeBoard.title.replace(/\s+/g, '-').toLowerCase()}.collab.json`;
    a.click();
    URL.revokeObjectURL(url);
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

          <button
            onClick={exportBoardJson}
            title="Export board JSON"
            className="p-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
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
                      el.id === selectedId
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
          </div>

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
                const isSelected = el.id === selectedId;
                const isEditing = el.id === editingId;
                const linkedTask = el.linkedTaskId ? tasks.find((t) => t._id === el.linkedTaskId) : null;

                // Freehand Pen SVG
                if (el.type === 'pen') {
                  const pathD = (el.points || [])
                    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
                    .join(' ');
                  return (
                    <svg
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
                        overflow: 'visible',
                        opacity: el.opacity ?? 1,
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
                  );
                }

                // Arrow SVG
                if (el.type === 'arrow') {
                  const p0 = el.points?.[0] || { x: 0, y: 0 };
                  const p1 = el.points?.[1] || { x: el.width || 100, y: 0 };
                  return (
                    <svg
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
                        overflow: 'visible',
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
                        borderRadius: `${el.borderRadius ?? 12}px`,
                        borderColor: isSelected ? '#A855F7' : el.stroke || 'transparent',
                        borderWidth: el.strokeWidth ?? 1,
                        borderStyle: 'solid',
                        pointerEvents: 'auto',
                      }}
                      className={`cursor-move overflow-hidden shadow-xl bg-black/20 ${
                        isSelected ? 'ring-2 ring-violet-500/70' : ''
                      }`}
                    >
                      <img
                        src={el.mediaUrl}
                        alt={el.fileName || 'Uploaded image'}
                        draggable={false}
                        className="w-full h-full object-contain pointer-events-none select-none"
                      />
                      {isSelected && !el.locked && <ResizeHandles el={el} onStart={handleResizePointerDown} />}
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
                        borderRadius: `${el.borderRadius ?? 12}px`,
                        borderColor: isSelected ? '#A855F7' : el.stroke || '#323236',
                        borderWidth: el.strokeWidth ?? 1.5,
                        borderStyle: 'solid',
                        pointerEvents: 'auto',
                      }}
                      className={`bg-[#141416] overflow-hidden shadow-2xl flex flex-col ${
                        isSelected ? 'ring-2 ring-violet-500/70' : ''
                      }`}
                    >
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
                      {isSelected && !el.locked && <ResizeHandles el={el} onStart={handleResizePointerDown} />}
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
                      {isSelected && !el.locked && <ResizeHandles el={el} onStart={handleResizePointerDown} />}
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

                    {isSelected && !el.locked && <ResizeHandles el={el} onStart={handleResizePointerDown} />}
                  </div>
                );
              })}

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

        {/* Right Figma Properties Inspector */}
        {selectedElement && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="w-64 bg-[var(--bg-sidebar)] border-l border-[var(--border-color)] p-4 overflow-y-auto shrink-0 z-20 space-y-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                {selectedElement.type}
              </span>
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

            {/* Fill Swatches */}
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                Fill Color
              </label>
              <div className="grid grid-cols-6 gap-1.5">
                {SWATCHES.map((c) => (
                  <button
                    key={c}
                    onClick={() => updateSelectedProp({ fill: c })}
                    className={`w-6 h-6 rounded-md border border-[var(--border-color)] cursor-pointer ${
                      selectedElement.fill === c ? 'ring-2 ring-[var(--accent)]' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            {/* Stroke Swatches */}
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                Stroke Color
              </label>
              <div className="grid grid-cols-6 gap-1.5">
                {SWATCHES.map((c) => (
                  <button
                    key={c}
                    onClick={() => updateSelectedProp({ stroke: c })}
                    className={`w-6 h-6 rounded-md border border-[var(--border-color)] cursor-pointer ${
                      selectedElement.stroke === c ? 'ring-2 ring-[var(--accent)]' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            {/* Text Color Swatches + Custom Color Picker */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Text Color
                </label>
                <input
                  type="color"
                  value={
                    selectedElement.textColor && selectedElement.textColor.startsWith('#')
                      ? selectedElement.textColor
                      : '#ECECEF'
                  }
                  onChange={(e) => updateSelectedProp({ textColor: e.target.value })}
                  title="Custom text color"
                  className="w-5 h-5 rounded overflow-hidden border border-[var(--border-color)] cursor-pointer bg-transparent p-0"
                />
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {SWATCHES.map((c) => (
                  <button
                    key={c}
                    onClick={() => updateSelectedProp({ textColor: c })}
                    className={`w-6 h-6 rounded-md border border-[var(--border-color)] cursor-pointer ${
                      selectedElement.textColor === c ? 'ring-2 ring-[var(--accent)]' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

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
                  const targetEl = boardMenu.element;
                  setBoardMenu(null);
                  const next = elements.filter((item) => item.id !== targetEl.id);
                  if (selectedId === targetEl.id) setSelectedId(null);
                  commitChanges(next, pins, true);
                }}
                className="w-full px-3 py-2 flex items-center gap-2 text-left text-rose-400 hover:bg-rose-500/10 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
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

function ResizeHandles({ el, onStart }) {
  const handles = [
    { id: 'nw', className: '-top-1.5 -left-1.5 cursor-nwse-resize' },
    { id: 'ne', className: '-top-1.5 -right-1.5 cursor-nesw-resize' },
    { id: 'sw', className: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
    { id: 'se', className: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
  ];

  return (
    <>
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
