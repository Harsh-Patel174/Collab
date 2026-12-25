import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import cors from 'cors';
import { Server } from 'socket.io';
import { connectDB } from './config/db.js';
import authRoutes from './routes/auth.js';
import workspaceRoutes from './routes/workspaces.js';
import projectRoutes from './routes/projects.js';
import taskRoutes from './routes/tasks.js';
import canvasRoutes from './routes/canvases.js';
import docRoutes from './routes/docs.js';
import docsBoardRoutes from './routes/docsBoards.js';
import chatRoutes from './routes/chats.js';
import notificationRoutes from './routes/notifications.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const server = http.createServer(app);

const allowedOrigins = process.env.CLIENT_URL
  ? process.env.CLIENT_URL.split(',').map((s) => s.trim()).filter(Boolean)
  : null;
const corsOrigin = allowedOrigins && allowedOrigins.length > 0 ? allowedOrigins : true;

const io = new Server(server, {
  cors: {
    origin: corsOrigin,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true,
  },
});

app.set('io', io);

app.use(
  cors({
    origin: corsOrigin,
    credentials: true,
  })
);
app.use(express.json({ limit: '25mb' }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', app: 'Collab', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/workspaces', workspaceRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/canvases', canvasRoutes);
app.use('/api/docs', docRoutes);
app.use('/api/docs-boards', docsBoardRoutes);
app.use('/api/chats', chatRoutes);
app.use('/api/notifications', notificationRoutes);

// Serve built React frontend in production / single-service deployments
const clientDistPath = path.resolve(__dirname, '../../client/dist');
const clientIndexHtml = path.join(clientDistPath, 'index.html');
if (fs.existsSync(clientIndexHtml)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      return next();
    }
    return res.sendFile(clientIndexHtml);
  });
}

// Track active collaborators per board & active WebRTC huddle participants per room
const boardPresence = new Map();
const huddleRooms = new Map(); // roomId -> Map<socketId, participant>

const emitHuddleRoomState = (io, roomId, workspaceId) => {
  const room = huddleRooms.get(roomId);
  const participants = room ? Array.from(room.values()) : [];
  io.to(`huddle:${roomId}`).emit('huddle:participants', { roomId, participants });
  if (workspaceId) {
    io.to(`workspace:${workspaceId}`).emit('huddle:room-updated', { roomId, participants });
  }
};

io.on('connection', (socket) => {
  socket.on('project:join', (projectId) => {
    if (!projectId) return;
    socket.join(`project:${projectId}`);
  });

  socket.on('project:leave', (projectId) => {
    if (!projectId) return;
    socket.leave(`project:${projectId}`);
  });

  socket.on('workspace:join', (workspaceId) => {
    if (!workspaceId) return;
    socket.join(`workspace:${workspaceId}`);
  });

  socket.on('workspace:leave', (workspaceId) => {
    if (!workspaceId) return;
    socket.leave(`workspace:${workspaceId}`);
  });

  socket.on('user:join', (userId) => {
    if (!userId) return;
    socket.join(`user:${userId}`);
  });

  socket.on('user:leave', (userId) => {
    if (!userId) return;
    socket.leave(`user:${userId}`);
  });

  socket.on('board:join', ({ boardId, user }) => {
    if (!boardId || !user) return;
    socket.join(`board:${boardId}`);
    socket.data.boardId = boardId;
    socket.data.user = user;

    if (!boardPresence.has(boardId)) {
      boardPresence.set(boardId, new Map());
    }
    boardPresence.get(boardId).set(socket.id, {
      socketId: socket.id,
      id: user.id || user._id,
      name: user.name,
      avatarColor: user.avatarColor || '#7C3AED',
    });

    io.to(`board:${boardId}`).emit(
      'board:presence',
      Array.from(boardPresence.get(boardId).values())
    );
  });

  socket.on('board:leave', (boardId) => {
    if (!boardId) return;
    socket.leave(`board:${boardId}`);
    const map = boardPresence.get(boardId);
    if (map) {
      map.delete(socket.id);
      io.to(`board:${boardId}`).emit('board:presence', Array.from(map.values()));
    }
  });

  socket.on('board:cursor', ({ boardId, x, y, user }) => {
    if (!boardId) return;
    socket.to(`board:${boardId}`).emit('board:cursor', {
      socketId: socket.id,
      x,
      y,
      user,
    });
  });

  socket.on('board:elements', ({ boardId, elements, pins }) => {
    if (!boardId) return;
    socket.to(`board:${boardId}`).emit('board:elements', { elements, pins });
  });

  socket.on('chat:join', (channelId) => {
    if (!channelId) return;
    socket.join(`channel:${channelId}`);
  });

  socket.on('chat:leave', (channelId) => {
    if (!channelId) return;
    socket.leave(`channel:${channelId}`);
  });

  socket.on('chat:typing', ({ channelId, user, isTyping }) => {
    if (!channelId || !user) return;
    socket.to(`channel:${channelId}`).emit('chat:typing', {
      socketId: socket.id,
      user,
      isTyping,
    });
  });

  // WebRTC Huddle Signaling (audio / video / screen share)
  socket.on('huddle:get-state', ({ roomIds = [] }) => {
    const state = {};
    for (const rid of roomIds) {
      const map = huddleRooms.get(rid);
      if (map && map.size > 0) state[rid] = Array.from(map.values());
    }
    socket.emit('huddle:state-snapshot', state);
  });

  socket.on('huddle:join', ({ roomId, workspaceId, user, audioEnabled = true, videoEnabled = false, screenSharing = false }) => {
    if (!roomId || !user) return;
    const prevRoomId = socket.data.huddleRoomId;
    const prevWorkspaceId = socket.data.huddleWorkspaceId;
    if (prevRoomId && prevRoomId !== roomId) {
      socket.leave(`huddle:${prevRoomId}`);
      const prevMap = huddleRooms.get(prevRoomId);
      if (prevMap) {
        prevMap.delete(socket.id);
        if (prevMap.size === 0) huddleRooms.delete(prevRoomId);
        io.to(`huddle:${prevRoomId}`).emit('huddle:user-left', { socketId: socket.id, roomId: prevRoomId });
        emitHuddleRoomState(io, prevRoomId, prevWorkspaceId);
      }
    }

    socket.join(`huddle:${roomId}`);
    socket.data.huddleRoomId = roomId;
    socket.data.huddleWorkspaceId = workspaceId || null;

    if (!huddleRooms.has(roomId)) huddleRooms.set(roomId, new Map());
    const map = huddleRooms.get(roomId);
    const existingPeers = Array.from(map.values()).filter((p) => p.socketId !== socket.id);

    const participant = {
      socketId: socket.id,
      userId: user.id || user._id,
      name: user.name || 'Teammate',
      avatarColor: user.avatarColor || '#E5A93C',
      audioEnabled: Boolean(audioEnabled),
      videoEnabled: Boolean(videoEnabled),
      screenSharing: Boolean(screenSharing),
    };
    map.set(socket.id, participant);

    socket.emit('huddle:peers', { roomId, peers: existingPeers });
    socket.to(`huddle:${roomId}`).emit('huddle:user-joined', { roomId, peer: participant });
    emitHuddleRoomState(io, roomId, workspaceId);
  });

  socket.on('huddle:signal', ({ to, roomId, signal }) => {
    if (!to || !signal) return;
    io.to(to).emit('huddle:signal', {
      from: socket.id,
      roomId,
      signal,
    });
  });

  socket.on('huddle:media-state', ({ roomId, workspaceId, audioEnabled, videoEnabled, screenSharing }) => {
    if (!roomId || !huddleRooms.has(roomId)) return;
    const map = huddleRooms.get(roomId);
    const existing = map.get(socket.id);
    if (!existing) return;
    if (audioEnabled !== undefined) existing.audioEnabled = Boolean(audioEnabled);
    if (videoEnabled !== undefined) existing.videoEnabled = Boolean(videoEnabled);
    if (screenSharing !== undefined) existing.screenSharing = Boolean(screenSharing);
    emitHuddleRoomState(io, roomId, workspaceId || socket.data.huddleWorkspaceId);
  });

  socket.on('huddle:leave', ({ roomId, workspaceId }) => {
    const rid = roomId || socket.data.huddleRoomId;
    const wid = workspaceId || socket.data.huddleWorkspaceId;
    if (!rid) return;
    socket.leave(`huddle:${rid}`);
    if (socket.data.huddleRoomId === rid) {
      socket.data.huddleRoomId = null;
      socket.data.huddleWorkspaceId = null;
    }
    const map = huddleRooms.get(rid);
    if (map) {
      map.delete(socket.id);
      if (map.size === 0) huddleRooms.delete(rid);
      io.to(`huddle:${rid}`).emit('huddle:user-left', { socketId: socket.id, roomId: rid });
      emitHuddleRoomState(io, rid, wid);
    }
  });

  socket.on('disconnect', () => {
    const boardId = socket.data.boardId;
    if (boardId && boardPresence.has(boardId)) {
      const map = boardPresence.get(boardId);
      map.delete(socket.id);
      io.to(`board:${boardId}`).emit('board:presence', Array.from(map.values()));
    }
    const huddleRoomId = socket.data.huddleRoomId;
    const huddleWorkspaceId = socket.data.huddleWorkspaceId;
    if (huddleRoomId && huddleRooms.has(huddleRoomId)) {
      const map = huddleRooms.get(huddleRoomId);
      map.delete(socket.id);
      if (map.size === 0) huddleRooms.delete(huddleRoomId);
      io.to(`huddle:${huddleRoomId}`).emit('huddle:user-left', {
        socketId: socket.id,
        roomId: huddleRoomId,
      });
      emitHuddleRoomState(io, huddleRoomId, huddleWorkspaceId);
    }
  });
});

const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`Collab server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to connect to MongoDB:', err.message);
    process.exit(1);
  });
