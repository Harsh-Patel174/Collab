**Live Link:** https://collab-r03g.onrender.com/

# Collab — Team Collaboration & Task Platform
**Collab** unifies structured project execution (Kanban, Task List, Calendar, Spaces, Team Docs, and Team Chats) with real-time visual design collaboration (infinite canvas, frames, shapes, sticky notes, freehand pen, spatial comment pins, and live collaborator cursors), persisted in **MongoDB Atlas**.

## Tech Stack
- **Frontend**: React 19, Vite, Tailwind CSS v4, Lucide React, Socket.IO Client
- **Backend**: Node.js, Express, Mongoose (MongoDB Atlas with `zlib` compression), Socket.IO, JWT + bcryptjs

## Running Locally

1. **Configure Backend Environment**:
   Copy `server/.env.example` to `server/.env` and fill in your MongoDB Atlas URI and JWT secret.

2. **Start the Backend API & Socket.IO Server** (`http://localhost:5000`):
   ```bash
   cd server
   npm install
   npm run dev
   ```

3. **Start the React Frontend** (`http://localhost:5173`):
   ```bash
   cd client
   npm install
   npm run dev
   ```

4. Open `http://localhost:5173` and register an account or sign in.

## Deploying to Railway

This repository builds the React client and serves it from the Express + Socket.IO server as a single service:

1. Connect the GitHub repository in Railway (keep the repository root directory).
2. Add Environment Variables:
   - `MONGODB_URI` — MongoDB Atlas connection string
   - `JWT_SECRET` — strong random secret string
   - `CLIENT_URL` — optional deployed URL (e.g., `https://your-app.up.railway.app`)
3. In **MongoDB Atlas → Network Access**, allow Railway outbound connections (`0.0.0.0/0`).
