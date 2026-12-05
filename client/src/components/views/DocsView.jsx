import React, { useState, useEffect, useRef } from 'react';
import {
  FileText,
  Plus,
  Trash2,
  Save,
  Eye,
  Edit3,
  PenTool,
  Upload,
  Download,
  FileUp,
  File,
  LayoutGrid,
  X,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Grid,
  Search,
} from 'lucide-react';

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const CARD_BUTTON_COLORS = [
  '#1D63FF',
  '#00A6F4',
  '#E5A93C',
  '#10B981',
  '#8B5CF6',
  '#EC4899',
  '#EF4444',
  '#F97316',
];

function resolveCardColor(color) {
  if (!color || color === 'blue') return '#1D63FF';
  if (color === 'sky') return '#00A6F4';
  if (color === 'amber') return '#E5A93C';
  return color;
}

function isTextFile(file) {
  if (file.type?.startsWith('text/')) return true;
  const textExts = ['.md', '.txt', '.json', '.csv', '.yml', '.yaml', '.xml', '.html', '.css', '.js', '.jsx', '.ts', '.tsx', '.log'];
  const lower = (file.name || '').toLowerCase();
  return textExts.some((ext) => lower.endsWith(ext));
}

function formatBytes(bytes = 0) {
  if (!bytes) return 'Note';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function DocsView({
  docs = [],
  docsBoards = [],
  activeDocsBoardId,
  targetDocSelection = null,
  canvases = [],
  onSelectDocsBoard,
  onCreateDocsBoard,
  onUpdateDocsBoard,
  onDeleteDocsBoard,
  onCreateDoc,
  onUpdateDoc,
  onDeleteDoc,
  onJumpToCanvas,
}) {
  const [viewMode, setViewMode] = useState('editor'); // 'editor' | 'board'
  const [showNewDocOptions, setShowNewDocOptions] = useState(false);

  const [selectedId, setSelectedId] = useState(docs[0]?._id || null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [linkedCanvasId, setLinkedCanvasId] = useState('');
  const [previewMode, setPreviewMode] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Docs Board Create / Rename modal + Board tab context menu
  const [boardModal, setBoardModal] = useState({ open: false, editing: null, title: '' });
  const [boardBusy, setBoardBusy] = useState(false);
  const [boardError, setBoardError] = useState('');
  const [boardTabMenu, setBoardTabMenu] = useState(null);

  // Floating card drag + right-click edit state
  const [dragPositions, setDragPositions] = useState({});
  const [cardMenu, setCardMenu] = useState(null);
  const [editCardModal, setEditCardModal] = useState({
    open: false,
    doc: null,
    title: '',
    cardColor: '#1D63FF',
  });

  // Infinite Pan & Zoom viewport state (just like Design Canvas)
  const [pan, setPan] = useState({ x: 40, y: 40 });
  const [zoom, setZoom] = useState(1);
  const [showGrid, setShowGrid] = useState(true);

  const dragRef = useRef(null);
  const boardRef = useRef(null);
  const fileInputRef = useRef(null);
  const uploadTargetDocIdRef = useRef(null);
  const spaceDownRef = useRef(false);

  const activeBoard = docsBoards.find((b) => b._id === activeDocsBoardId) || docsBoards[0] || null;

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const matchesDocSearch = (d) =>
    !trimmedQuery ||
    d.title?.toLowerCase().includes(trimmedQuery) ||
    d.fileName?.toLowerCase().includes(trimmedQuery) ||
    d.content?.toLowerCase().includes(trimmedQuery);

  const filteredDocs = docs.filter(matchesDocSearch);
  const filteredBoards = docsBoards.filter(
    (b) => !trimmedQuery || b.title?.toLowerCase().includes(trimmedQuery)
  );

  // Cards belonging to the active Docs Board (or unassigned if no board matched)
  const boardDocs = activeBoard
    ? filteredDocs.filter(
        (d) =>
          String(d.docsBoard || '') === String(activeBoard._id) ||
          (!d.docsBoard && docsBoards.length === 1)
      )
    : [];

  useEffect(() => {
    if (docs.length > 0 && !docs.find((d) => d._id === selectedId)) {
      setSelectedId(docs[0]._id);
    } else if (docs.length === 0) {
      setSelectedId(null);
    }
  }, [docs, selectedId]);

  useEffect(() => {
    if (!targetDocSelection) return;
    if (targetDocSelection.mode) {
      setViewMode(targetDocSelection.mode);
    }
    if (targetDocSelection.docId) {
      setSelectedId(targetDocSelection.docId);
    }
  }, [targetDocSelection]);

  const activeDoc = docs.find((d) => d._id === selectedId);

  useEffect(() => {
    if (activeDoc) {
      setTitle(activeDoc.title || '');
      setContent(activeDoc.content || '');
      setLinkedCanvasId(activeDoc.linkedCanvasId || '');
    }
  }, [activeDoc]);

  useEffect(() => {
    if (!cardMenu && !boardTabMenu) return;
    const close = () => {
      setCardMenu(null);
      setBoardTabMenu(null);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [cardMenu, boardTabMenu]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.code === 'Space' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        spaceDownRef.current = true;
      }
    };
    const onKeyUp = (e) => {
      if (e.code === 'Space') spaceDownRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Seed local positions from saved boardX / boardY
  useEffect(() => {
    setDragPositions((prev) => {
      const next = { ...prev };
      docs.forEach((d, idx) => {
        if (d.boardX !== null && d.boardX !== undefined && d.boardY !== null && d.boardY !== undefined) {
          next[d._id] = { x: d.boardX, y: d.boardY };
        } else if (!next[d._id]) {
          const col = idx % 4;
          const row = Math.floor(idx / 4);
          next[d._id] = { x: 36 + col * 244, y: 48 + row * 280 };
        }
      });
      return next;
    });
  }, [docs]);

  const ensureActiveBoard = async () => {
    if (activeBoard) return activeBoard;
    return await onCreateDocsBoard(`Docs Board ${docsBoards.length + 1}`);
  };

  const handleSave = async () => {
    if (!activeDoc) return;
    await onUpdateDoc(activeDoc._id, {
      title: title.trim() || 'Untitled Doc',
      content,
      linkedCanvasId: linkedCanvasId || null,
    });
    setSavedNotice('Saved');
    setTimeout(() => setSavedNotice(''), 2000);
  };

  const handleFileSelected = async (file) => {
    if (!file) return;
    setUploadError('');
    if (file.size > MAX_FILE_BYTES) {
      setUploadError('File exceeds 10 MB limit.');
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });

      let textContent = '';
      if (isTextFile(file)) {
        textContent = await file.text();
      }

      const targetId = uploadTargetDocIdRef.current;
      uploadTargetDocIdRef.current = null;

      if (targetId) {
        await onUpdateDoc(targetId, {
          title: file.name,
          docType: 'upload',
          content: textContent,
          fileName: file.name,
          fileType: file.type || 'application/octet-stream',
          fileSize: file.size,
          fileData: dataUrl,
        });
      } else {
        const board = viewMode === 'board' ? await ensureActiveBoard() : activeBoard;
        const countOnBoard = board ? docs.filter((d) => d.docsBoard === board._id).length : docs.length;
        const pos = {
          x: Math.round((-pan.x + 120 + (countOnBoard % 3) * 260) / zoom),
          y: Math.round((-pan.y + 100 + Math.floor(countOnBoard / 3) * 260) / zoom),
        };
        const created = await onCreateDoc({
          title: file.name,
          docsBoard: board?._id || null,
          docType: 'upload',
          content: textContent,
          fileName: file.name,
          fileType: file.type || 'application/octet-stream',
          fileSize: file.size,
          fileData: dataUrl,
          boardX: pos.x,
          boardY: pos.y,
          cardColor: '#00A6F4',
        });
        if (created?._id) setSelectedId(created._id);
      }
    } catch (err) {
      setUploadError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownload = (doc) => {
    if (!doc) return;
    if (doc.fileData) {
      const a = document.createElement('a');
      a.href = doc.fileData;
      a.download = doc.fileName || doc.title || 'document';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    const text = doc.content || `# ${doc.title}\n`;
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = (doc.title || 'document').replace(/[^a-z0-9._-]+/gi, '-').toLowerCase();
    a.download = safeName.endsWith('.md') || safeName.endsWith('.txt') ? safeName : `${safeName}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const createClassicDoc = async () => {
    setShowNewDocOptions(false);
    setViewMode('editor');
    setUploadError('');
    try {
      const created = await onCreateDoc({
        title: 'Untitled Spec Doc',
        docType: 'note',
        content: '# New Document\n\nStart writing...',
        boardX: 40 + (docs.length % 4) * 244,
        boardY: 56 + Math.floor(docs.length / 4) * 280,
        cardColor: '#1D63FF',
      });
      if (created?._id) setSelectedId(created._id);
    } catch (err) {
      setUploadError(err.message || 'Failed to create document');
    }
  };

  const openNewBoardModal = () => {
    setShowNewDocOptions(false);
    setViewMode('board');
    setBoardError('');
    setBoardModal({
      open: true,
      editing: null,
      title: `Docs Board ${docsBoards.length + 1}`,
    });
  };

  const addCardToActiveBoard = async () => {
    setUploadError('');
    try {
      const board = await ensureActiveBoard();
      if (!board) return;
      const countOnBoard = docs.filter((d) => String(d.docsBoard || '') === String(board._id)).length;
      const created = await onCreateDoc({
        title: 'New Board Document',
        docsBoard: board._id,
        docType: 'note',
        content: 'Right-click to edit title & color, or upload a file.',
        boardX: Math.round((-pan.x + 120 + (countOnBoard % 3) * 260) / zoom),
        boardY: Math.round((-pan.y + 100 + Math.floor(countOnBoard / 3) * 260) / zoom),
        cardColor: '#00A6F4',
      });
      if (created?._id) setSelectedId(created._id);
    } catch (err) {
      setUploadError(err.message || 'Failed to add board card');
    }
  };

  // Non-passive wheel zoom listener on boardRef
  useEffect(() => {
    const el = boardRef.current;
    if (!el || viewMode !== 'board') return;
    const onWheel = (e) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.09 : 0.92;
      setZoom((prevZoom) => {
        const nextZoom = Math.min(2.5, Math.max(0.25, prevZoom * factor));
        setPan((prevPan) => {
          const wx = (mouseX - prevPan.x) / prevZoom;
          const wy = (mouseY - prevPan.y) / prevZoom;
          return {
            x: mouseX - wx * nextZoom,
            y: mouseY - wy * nextZoom,
          };
        });
        return nextZoom;
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [viewMode, activeBoard?._id]);

  const handleBoardPointerDown = (e) => {
    if (e.button === 2) return;
    // Pan whenever dragging on background or using middle-click / Spacebar
    if (e.target.dataset.docsBg === 'true' || e.button === 1 || spaceDownRef.current) {
      dragRef.current = {
        mode: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origPan: { ...pan },
      };
    }
  };

  const handleCardPointerDown = (e, docId) => {
    if (e.button === 2 || e.target.closest('button')) return;
    if (spaceDownRef.current) {
      dragRef.current = {
        mode: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origPan: { ...pan },
      };
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    const pos = dragPositions[docId] || { x: 40, y: 50 };
    dragRef.current = {
      mode: 'card',
      docId,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      lastX: pos.x,
      lastY: pos.y,
      moved: false,
    };
  };

  const handleBoardPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;

    if (d.mode === 'pan') {
      setPan({
        x: d.origPan.x + (e.clientX - d.startX),
        y: d.origPan.y + (e.clientY - d.startY),
      });
      return;
    }

    const dx = (e.clientX - d.startX) / zoom;
    const dy = (e.clientY - d.startY) / zoom;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
      d.moved = true;
    }
    const nx = Math.round(d.origX + dx);
    const ny = Math.round(d.origY + dy);
    d.lastX = nx;
    d.lastY = ny;

    setDragPositions((prev) => ({
      ...prev,
      [d.docId]: { x: nx, y: ny },
    }));
  };

  const handleBoardPointerUp = async () => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    if (d.mode === 'card' && d.moved) {
      try {
        await onUpdateDoc(d.docId, { boardX: d.lastX, boardY: d.lastY });
      } catch (err) {
        setUploadError(err.message || 'Failed to save card position');
      }
    }
  };

  const renderSimpleMarkdown = (md) => {
    return md.split('\n').map((line, i) => {
      if (line.startsWith('# ')) {
        return <h1 key={i} className="text-2xl font-bold font-display text-[var(--text-primary)] mt-4 mb-2">{line.slice(2)}</h1>;
      }
      if (line.startsWith('## ')) {
        return <h2 key={i} className="text-lg font-bold font-display text-[var(--accent)] mt-4 mb-1.5">{line.slice(3)}</h2>;
      }
      if (line.startsWith('- ')) {
        return <li key={i} className="ml-5 list-disc text-sm text-[var(--text-secondary)] my-1">{line.slice(2)}</li>;
      }
      if (/^\d+\.\s/.test(line)) {
        return <li key={i} className="ml-5 list-decimal text-sm text-[var(--text-secondary)] my-1">{line.replace(/^\d+\.\s/, '')}</li>;
      }
      if (!line.trim()) return <div key={i} className="h-3" />;
      return <p key={i} className="text-sm text-[var(--text-secondary)] leading-relaxed">{line}</p>;
    });
  };

  const isUploadedBinary =
    activeDoc?.docType === 'upload' &&
    activeDoc?.fileData &&
    !isTextFile({ name: activeDoc.fileName, type: activeDoc.fileType });

  const isPdf = activeDoc?.fileType === 'application/pdf' || activeDoc?.fileName?.toLowerCase().endsWith('.pdf');
  const isImage = activeDoc?.fileType?.startsWith('image/');

  return (
    <div className="h-full flex overflow-hidden">
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        accept=".md,.txt,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.json,.png,.jpg,.jpeg,.webp,.svg,.html,.yml,.yaml"
        onChange={(e) => handleFileSelected(e.target.files?.[0])}
      />

      {/* Doc List Sidebar */}
      <div className="w-64 border-r border-[var(--border-color)] bg-[var(--bg-sidebar)] flex flex-col shrink-0">
        <div className="p-3 border-b border-[var(--border-color)] flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Space Docs</span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => {
                uploadTargetDocIdRef.current = null;
                fileInputRef.current?.click();
              }}
              disabled={uploading}
              className="p-1.5 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-[var(--text-primary)] transition cursor-pointer disabled:opacity-50"
              title="Upload Document"
            >
              <Upload className="w-3.5 h-3.5 text-[var(--accent)]" />
            </button>
            <button
              onClick={() => setShowNewDocOptions(true)}
              className="p-1.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-80 transition cursor-pointer"
              title="New Doc / Docs Board"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Mode Switcher: Editor vs Docs Board */}
        <div className="p-2 border-b border-[var(--border-color)] space-y-2">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[var(--bg-app)] border border-[var(--border-color)] text-[11px] font-semibold">
            <button
              onClick={() => setViewMode('editor')}
              className={`py-1.5 rounded-md flex items-center justify-center gap-1.5 cursor-pointer transition ${
                viewMode === 'editor'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <FileText className="w-3 h-3" /> Editor
            </button>
            <button
              onClick={() => setViewMode('board')}
              className={`py-1.5 rounded-md flex items-center justify-center gap-1.5 cursor-pointer transition ${
                viewMode === 'board'
                  ? 'bg-[var(--bg-elevated)] text-[var(--accent)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <LayoutGrid className="w-3 h-3" /> Docs Board
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search docs & boards..."
              className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                title="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {uploadError && (
          <div className="m-2 p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-[11px]">
            {uploadError}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-2 space-y-4">
          {/* Multiple Docs Boards List */}
          <div>
            <div className="px-2 mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Docs Boards ({filteredBoards.length})
              </span>
              <button
                onClick={openNewBoardModal}
                title="Create Docs Board"
                className="text-[var(--text-muted)] hover:text-[var(--accent)] p-0.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-1">
              {filteredBoards.map((b) => {
                const active = viewMode === 'board' && activeBoard?._id === b._id;
                return (
                  <div
                    key={b._id}
                    onClick={() => {
                      onSelectDocsBoard(b._id);
                      setViewMode('board');
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setBoardTabMenu({ x: e.clientX, y: e.clientY, board: b });
                    }}
                    className={`group flex items-center justify-between px-3 py-1.5 rounded-lg text-xs cursor-pointer transition ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{b.title}</span>
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteDocsBoard(b._id);
                      }}
                      title="Delete board"
                      className="opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-rose-400 p-0.5 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
              {filteredBoards.length === 0 && !trimmedQuery && (
                <button
                  onClick={openNewBoardModal}
                  className="w-full text-left px-3 py-1.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
                >
                  + Create your first Docs Board
                </button>
              )}
            </div>
          </div>

          {/* All Docs List */}
          <div>
            <div className="px-2 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Documents ({filteredDocs.length})
            </div>
            <div className="space-y-1">
              {filteredDocs.map((doc) => (
                <div
                  key={doc._id}
                  onClick={() => {
                    setSelectedId(doc._id);
                    if (viewMode === 'board' && doc.docsBoard) {
                      onSelectDocsBoard(doc.docsBoard);
                    }
                  }}
                  className={`group flex items-center justify-between px-3 py-2 rounded-lg text-xs cursor-pointer transition ${
                    doc._id === selectedId
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold border border-[var(--border-color)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    {doc.docType === 'upload' ? (
                      <FileUp className="w-3.5 h-3.5 text-[var(--link-blue)] shrink-0" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    )}
                    <span className="truncate">{doc.title}</span>
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteDoc(doc._id);
                    }}
                    className="opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-rose-400 p-0.5 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
              {filteredDocs.length === 0 && (
                <div className="px-3 py-2 text-xs text-[var(--text-muted)]">
                  {trimmedQuery ? 'No matching docs found.' : 'No docs yet.'}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area: Multi-Board Floating Docs OR Classic Editor */}
      {viewMode === 'board' ? (
        <div className="flex-1 flex flex-col overflow-hidden bg-[var(--bg-app)]">
          {/* Top Docs Boards Bar */}
          <div className="h-11 px-4 border-b border-[var(--border-color)] bg-[var(--bg-sidebar)] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 overflow-x-auto">
              {docsBoards.map((b) => (
                <div
                  key={b._id}
                  onClick={() => onSelectDocsBoard(b._id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setBoardTabMenu({ x: e.clientX, y: e.clientY, board: b });
                  }}
                  title="Right-click to Edit or Delete board"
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
                      onDeleteDocsBoard(b._id);
                    }}
                    className="opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-rose-400"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
              <button
                onClick={openNewBoardModal}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> New Board
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => {
                  uploadTargetDocIdRef.current = null;
                  fileInputRef.current?.click();
                }}
                className="px-3 py-1 rounded-lg bg-[#00A6F4] hover:bg-[#0294D9] text-white text-xs font-semibold flex items-center gap-1.5 shadow cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" /> Upload Now
              </button>
              <button
                onClick={addCardToActiveBoard}
                className="px-3 py-1 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-[var(--text-primary)] text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Card
              </button>
            </div>
          </div>

          {!activeBoard ? (
            <div className="flex-1 flex flex-col items-center justify-center text-[var(--text-secondary)] gap-3 p-6">
              <LayoutGrid className="w-10 h-10 opacity-40" />
              <p className="text-sm">No Docs Boards created yet.</p>
              <button
                onClick={openNewBoardModal}
                className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Create Docs Board
              </button>
            </div>
          ) : (
            <div
              ref={boardRef}
              onPointerDown={handleBoardPointerDown}
              onPointerMove={handleBoardPointerMove}
              onPointerUp={handleBoardPointerUp}
              onPointerCancel={handleBoardPointerUp}
              onPointerLeave={handleBoardPointerUp}
              data-docs-bg="true"
              className={`flex-1 relative overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing ${
                showGrid ? 'canvas-dot-grid' : ''
              }`}
              style={{
                backgroundColor: 'var(--bg-app)',
                backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
                backgroundPosition: `${pan.x}px ${pan.y}px`,
              }}
            >
              {/* Top Centered Label */}
              <div className="absolute top-3 inset-x-0 z-10 flex items-center justify-center pointer-events-none">
                <span className="text-sm font-semibold text-[var(--text-muted)] tracking-wide">
                  {activeBoard.title}
                </span>
              </div>

              {/* Giant Background "Docs." Watermark */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none z-0">
                <span className="text-[13vw] font-extrabold tracking-tighter text-black/20 dark:text-black/35 leading-none">
                  Docs.
                </span>
              </div>

              {/* Floating Zoom & Pan Controls (same as Design Canvas) */}
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute bottom-4 left-4 z-30 bg-[var(--bg-surface)]/95 backdrop-blur border border-[var(--border-color)] rounded-xl px-2.5 py-1.5 shadow-xl flex items-center gap-1.5 text-xs"
              >
                <button
                  onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.15).toFixed(2)))}
                  title="Zoom out"
                  className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="w-11 text-center font-semibold text-[var(--text-primary)]">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.15).toFixed(2)))}
                  title="Zoom in"
                  className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 40, y: 40 });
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
                    showGrid
                      ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Grid className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Infinite World Layer */}
              <div
                data-docs-bg="true"
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                  transformOrigin: '0 0',
                }}
                className="absolute inset-0 pointer-events-none"
              >
                {boardDocs.map((doc, idx) => {
                  const pos = dragPositions[doc._id] || {
                    x: 36 + (idx % 4) * 244,
                    y: 48 + Math.floor(idx / 4) * 280,
                  };
                  const isUploaded = doc.docType === 'upload' && doc.fileData;
                  const snippet =
                    doc.content?.replace(/^#+\s*/gm, '').trim().slice(0, 120) ||
                    (isUploaded ? doc.fileName : 'Right-click to edit or download.');

                  return (
                    <div
                      key={doc._id}
                      onPointerDown={(e) => handleCardPointerDown(e, doc._id)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setCardMenu({ x: e.clientX, y: e.clientY, doc });
                      }}
                      style={{
                        left: pos.x,
                        top: pos.y,
                        pointerEvents: 'auto',
                      }}
                      className="absolute touch-none min-w-[210px] max-w-[280px] min-h-[220px] rounded-[26px] bg-[#141416] dark:bg-[#141416] text-white border border-white/10 shadow-2xl flex flex-col justify-between overflow-hidden cursor-grab active:cursor-grabbing z-20 transition-shadow hover:shadow-[0_20px_50px_rgba(0,0,0,0.45)]"
                    >
                      {/* Card Top Content */}
                      <div className="p-5 flex-1 flex flex-col">
                        <div className="flex items-center justify-between mb-3">
                          <FileText className="w-4 h-4 text-zinc-300" />
                          <button
                            onClick={() => {
                              setSelectedId(doc._id);
                              setViewMode('editor');
                            }}
                            title="Open in Editor"
                            className="p-1 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="text-xs font-bold text-white line-clamp-2 mb-1.5">
                          {doc.title}
                        </div>
                        <p className="text-[11px] text-zinc-300/85 leading-snug line-clamp-3">
                          {snippet}
                        </p>

                        {/* Size & Circle Action Row */}
                        <div className="mt-auto flex items-center justify-between pt-2">
                          <span className="text-[11px] font-semibold text-zinc-400">
                            {formatBytes(doc.fileSize)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => handleDownload(doc)}
                              title="Download"
                              className="w-6 h-6 rounded-full bg-zinc-700/80 hover:bg-zinc-600 flex items-center justify-center text-zinc-200 cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => onDeleteDoc(doc._id)}
                              title="Delete card"
                              className="w-6 h-6 rounded-full bg-zinc-700/80 hover:bg-rose-500 flex items-center justify-center text-zinc-200 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Bottom Colored Action Footer */}
                      {isUploaded ? (
                        <button
                          onClick={() => handleDownload(doc)}
                          style={{ backgroundColor: resolveCardColor(doc.cardColor) }}
                          className="w-full py-3 hover:brightness-110 text-white text-xs font-semibold text-center transition cursor-pointer shrink-0"
                        >
                          Download Now
                        </button>
                      ) : (
                        <div className="grid grid-cols-2 shrink-0">
                          <button
                            onClick={() => handleDownload(doc)}
                            style={{ backgroundColor: resolveCardColor(doc.cardColor) }}
                            className="py-3 hover:brightness-110 text-white text-[11px] font-semibold text-center transition cursor-pointer"
                          >
                            Download Now
                          </button>
                          <button
                            onClick={() => {
                              uploadTargetDocIdRef.current = doc._id;
                              fileInputRef.current?.click();
                            }}
                            className="py-3 bg-[#00A6F4] hover:bg-[#0294D9] text-white text-[11px] font-semibold text-center transition cursor-pointer"
                          >
                            Upload Now
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : activeDoc ? (
        <div className="flex-1 flex flex-col overflow-hidden bg-[var(--bg-app)]">
          <div className="px-6 py-3 border-b border-[var(--border-color)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-[200px]">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="bg-transparent text-lg font-bold font-display text-[var(--text-primary)] focus:outline-none w-full"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => handleDownload(activeDoc)}
                className="px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-xs font-medium flex items-center gap-1.5 cursor-pointer text-[var(--text-primary)]"
              >
                <Download className="w-3.5 h-3.5 text-[var(--accent)]" />
                Download
              </button>

              <select
                value={linkedCanvasId}
                onChange={(e) => setLinkedCanvasId(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] focus:outline-none"
              >
                <option value="">Link Design Board...</option>
                {canvases.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.title}
                  </option>
                ))}
              </select>

              {linkedCanvasId && (
                <button
                  onClick={() => onJumpToCanvas(linkedCanvasId)}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] text-xs font-medium flex items-center gap-1 cursor-pointer"
                >
                  <PenTool className="w-3 h-3" /> Open Board
                </button>
              )}

              {!isUploadedBinary && (
                <button
                  onClick={() => setPreviewMode(!previewMode)}
                  className="px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  {previewMode ? <Edit3 className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {previewMode ? 'Edit' : 'Preview'}
                </button>
              )}

              <button
                onClick={handleSave}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {savedNotice || 'Save'}
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6 lg:p-8 max-w-5xl w-full mx-auto space-y-6">
            {isUploadedBinary && (
              <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--border-color)] flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-[var(--text-primary)] font-medium">
                    <File className="w-4 h-4 text-[var(--accent)]" />
                    <span>{activeDoc.fileName}</span>
                    <span className="text-[var(--text-muted)]">({formatBytes(activeDoc.fileSize)})</span>
                  </div>
                  <button
                    onClick={() => handleDownload(activeDoc)}
                    className="text-[var(--accent)] hover:underline font-semibold cursor-pointer"
                  >
                    Download Original
                  </button>
                </div>

                {isPdf ? (
                  <iframe
                    src={activeDoc.fileData}
                    title={activeDoc.fileName}
                    className="w-full h-[540px] bg-white"
                  />
                ) : isImage ? (
                  <div className="p-6 flex items-center justify-center bg-[var(--bg-elevated)]">
                    <img
                      src={activeDoc.fileData}
                      alt={activeDoc.fileName}
                      className="max-h-[480px] rounded-xl object-contain shadow-lg"
                    />
                  </div>
                ) : (
                  <div className="p-8 text-center space-y-3">
                    <FileUp className="w-10 h-10 text-[var(--accent)] mx-auto" />
                    <p className="text-sm font-medium text-[var(--text-primary)]">{activeDoc.fileName}</p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {activeDoc.fileType || 'Document'} • {formatBytes(activeDoc.fileSize)}
                    </p>
                    <button
                      onClick={() => handleDownload(activeDoc)}
                      className="px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Download Document
                    </button>
                  </div>
                )}
              </div>
            )}

            {isUploadedBinary ? (
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                  Document Notes & Summary
                </label>
                <textarea
                  rows={5}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Add notes, review comments, or action items for this uploaded document..."
                  className="w-full p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] leading-relaxed focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            ) : previewMode ? (
              <div>{renderSimpleMarkdown(content)}</div>
            ) : (
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write markdown specs, RFCs, or sprint notes..."
                className="w-full h-full min-h-[420px] bg-transparent text-sm text-[var(--text-primary)] leading-relaxed focus:outline-none resize-none font-mono"
              />
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center text-[var(--text-muted)] gap-4 p-6">
          <FileText className="w-10 h-10 opacity-40" />
          <p className="text-sm">Create a doc, create a Docs Board, or upload a document.</p>
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                uploadTargetDocIdRef.current = null;
                fileInputRef.current?.click();
              }}
              className="px-4 py-2 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-[var(--text-primary)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[var(--accent)]" /> Upload Document
            </button>
            <button
              onClick={() => setShowNewDocOptions(true)}
              className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> New Doc
            </button>
          </div>
        </div>
      )}

      {/* Two-Option "Add New Doc" Modal */}
      {showNewDocOptions && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl overflow-hidden text-[var(--text-primary)]">
            <div className="px-5 py-4 border-b border-[var(--border-color)] flex items-center justify-between">
              <h3 className="font-bold text-base font-display">Choose Document Format</h3>
              <button
                onClick={() => setShowNewDocOptions(false)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid sm:grid-cols-2 gap-4">
              <button
                onClick={createClassicDoc}
                className="text-left p-4 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] hover:border-[var(--accent)] transition cursor-pointer flex flex-col gap-2"
              >
                <div className="w-9 h-9 rounded-lg bg-[var(--accent-soft)] flex items-center justify-center">
                  <FileText className="w-5 h-5 text-[var(--accent)]" />
                </div>
                <div className="font-bold text-sm font-display">Standard Document</div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Classic markdown editor with live preview, board linking, and download.
                </p>
              </button>

              <button
                onClick={openNewBoardModal}
                className="text-left p-4 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] hover:border-[#00A6F4] transition cursor-pointer flex flex-col gap-2"
              >
                <div className="w-9 h-9 rounded-lg bg-[#00A6F4]/15 flex items-center justify-center">
                  <LayoutGrid className="w-5 h-5 text-[#00A6F4]" />
                </div>
                <div className="font-bold text-sm font-display">New Docs. Board</div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Create a spatial board with freely movable doc cards you can upload, arrange, and download.
                </p>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Docs Board Modal */}
      {boardModal.open && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl p-5 text-[var(--text-primary)]">
            <h3 className="font-bold text-base font-display mb-3">
              {boardModal.editing ? 'Edit Docs Board' : 'Create Docs Board'}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!boardModal.title.trim()) return;
                setBoardError('');
                setBoardBusy(true);
                try {
                  if (boardModal.editing) {
                    await onUpdateDocsBoard(boardModal.editing._id, { title: boardModal.title.trim() });
                  } else {
                    await onCreateDocsBoard(boardModal.title.trim());
                    setViewMode('board');
                  }
                  setBoardModal({ open: false, editing: null, title: '' });
                } catch (err) {
                  setBoardError(err.message || 'Failed to save Docs Board');
                } finally {
                  setBoardBusy(false);
                }
              }}
              className="space-y-4"
            >
              {boardError && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
                  {boardError}
                </div>
              )}
              <input
                type="text"
                autoFocus
                required
                value={boardModal.title}
                onChange={(e) => setBoardModal((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Sprint Resources"
                className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBoardError('');
                    setBoardModal({ open: false, editing: null, title: '' });
                  }}
                  className="px-3.5 py-2 rounded-lg bg-[var(--bg-elevated)] text-xs text-[var(--text-primary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={boardBusy}
                  className="px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {boardBusy ? 'Saving...' : boardModal.editing ? 'Save' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Docs Board Tab Right-Click Menu */}
      {boardTabMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ left: boardTabMenu.x, top: boardTabMenu.y }}
          className="fixed z-50 w-40 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl py-1.5 text-xs"
        >
          <button
            onClick={() => {
              const target = boardTabMenu.board;
              setBoardTabMenu(null);
              setBoardModal({ open: true, editing: target, title: target.title });
            }}
            className="w-full px-3 py-2 flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5 text-[var(--accent)]" />
            Edit
          </button>
          <button
            onClick={() => {
              const target = boardTabMenu.board;
              setBoardTabMenu(null);
              onDeleteDocsBoard(target._id);
            }}
            className="w-full px-3 py-2 flex items-center gap-2 text-left text-rose-400 hover:bg-rose-500/10 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>
      )}

      {/* Floating Card Right-Click Context Menu */}
      {cardMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ left: cardMenu.x, top: cardMenu.y }}
          className="fixed z-50 w-44 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl py-1.5 text-xs"
        >
          <button
            onClick={() => {
              const target = cardMenu.doc;
              setCardMenu(null);
              setEditCardModal({
                open: true,
                doc: target,
                title: target.title || '',
                cardColor: resolveCardColor(target.cardColor),
              });
            }}
            className="w-full px-3 py-2 flex items-center gap-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5 text-[var(--accent)]" />
            Edit
          </button>
          <button
            onClick={() => {
              const target = cardMenu.doc;
              setCardMenu(null);
              onDeleteDoc(target._id);
            }}
            className="w-full px-3 py-2 flex items-center gap-2 text-left text-rose-400 hover:bg-rose-500/10 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>
      )}

      {/* Edit Floating Doc Card Modal (Title & Button Color) */}
      {editCardModal.open && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl p-5 text-[var(--text-primary)]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-base font-display">Edit Document Card</h3>
              <button
                onClick={() => setEditCardModal({ open: false, doc: null, title: '', cardColor: '#1D63FF' })}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!editCardModal.title.trim() || !editCardModal.doc) return;
                await onUpdateDoc(editCardModal.doc._id, {
                  title: editCardModal.title.trim(),
                  cardColor: editCardModal.cardColor,
                });
                setEditCardModal({ open: false, doc: null, title: '', cardColor: '#1D63FF' });
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Title
                </label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={editCardModal.title}
                  onChange={(e) => setEditCardModal((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="Document title"
                  className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">
                  Button Color
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {CARD_BUTTON_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setEditCardModal((prev) => ({ ...prev, cardColor: c }))}
                      className={`w-7 h-7 rounded-full transition cursor-pointer ${
                        editCardModal.cardColor === c
                          ? 'ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-surface)]'
                          : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <input
                    type="color"
                    value={editCardModal.cardColor}
                    onChange={(e) => setEditCardModal((prev) => ({ ...prev, cardColor: e.target.value }))}
                    title="Custom color"
                    className="w-7 h-7 rounded-full overflow-hidden border border-[var(--border-color)] cursor-pointer bg-transparent p-0"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditCardModal({ open: false, doc: null, title: '', cardColor: '#1D63FF' })}
                  className="px-3.5 py-2 rounded-lg bg-[var(--bg-elevated)] text-xs text-[var(--text-primary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
