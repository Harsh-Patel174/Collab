import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  PhoneOff,
  Headphones,
  Minimize2,
  Maximize2,
  Users,
} from 'lucide-react';
import { getSocket } from '../../lib/socket';

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function RemoteStreamTile({ peer, stream, focused, onToggleFocus }) {
  const videoRef = useRef(null);
  const audioRef = useRef(null);

  const hasVideo = Boolean(
    stream && stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
  );

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
    if (audioRef.current && stream) {
      audioRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <div
      onClick={onToggleFocus}
      className={`relative rounded-xl border border-[var(--border-color)] bg-[var(--bg-app)] overflow-hidden cursor-pointer group flex items-center justify-center ${
        focused ? 'col-span-full h-72 sm:h-80' : 'h-36 sm:h-44'
      }`}
    >
      <audio ref={audioRef} autoPlay playsInline />
      {stream && hasVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          className="w-full h-full object-contain bg-black"
        />
      ) : (
        <div className="flex flex-col items-center gap-2">
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center text-base font-bold text-white shadow-md"
            style={{ backgroundColor: peer.avatarColor || '#E5A93C' }}
          >
            {peer.name?.charAt(0)?.toUpperCase() || 'U'}
          </div>
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            {peer.name || 'Teammate'}
          </span>
        </div>
      )}

      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 pointer-events-none">
        <span className="px-2 py-0.5 rounded-md bg-black/65 text-white text-[11px] font-medium truncate flex items-center gap-1.5">
          {peer.screenSharing && <MonitorUp className="w-3 h-3 text-emerald-400 shrink-0" />}
          {peer.name || 'Teammate'}
        </span>
        <span
          className={`p-1 rounded-md bg-black/65 ${
            peer.audioEnabled ? 'text-emerald-400' : 'text-rose-400'
          }`}
        >
          {peer.audioEnabled ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
        </span>
      </div>
    </div>
  );
}

export default function HuddlePanel({
  roomId,
  roomLabel,
  workspaceId,
  user,
  initialVideo = false,
  onClose,
}) {
  const [participants, setParticipants] = useState([]);
  const [remoteStreams, setRemoteStreams] = useState({}); // socketId -> MediaStream
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(initialVideo);
  const [screenSharing, setScreenSharing] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [mediaNotice, setMediaNotice] = useState('');
  const [focusedPeerId, setFocusedPeerId] = useState(null);

  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const localVideoRef = useRef(null);
  const pcsRef = useRef(new Map()); // socketId -> RTCPeerConnection
  const pendingIceRef = useRef(new Map()); // socketId -> RTCIceCandidateInit[]
  const audioEnabledRef = useRef(audioEnabled);
  const videoEnabledRef = useRef(videoEnabled);
  const screenSharingRef = useRef(screenSharing);

  audioEnabledRef.current = audioEnabled;
  videoEnabledRef.current = videoEnabled;
  screenSharingRef.current = screenSharing;

  const syncLocalPreview = useCallback(() => {
    const el = localVideoRef.current;
    if (!el) return;
    if (screenStreamRef.current) {
      el.srcObject = screenStreamRef.current;
    } else if (localStreamRef.current) {
      el.srcObject = localStreamRef.current;
    } else {
      el.srcObject = null;
    }
  }, []);

  const attachTracksToPc = useCallback((pc) => {
    const senders = pc.getSenders();
    const audioTrack = localStreamRef.current?.getAudioTracks()[0] || null;
    const screenVideo = screenStreamRef.current?.getVideoTracks()[0] || null;
    const camVideo = localStreamRef.current?.getVideoTracks()[0] || null;
    const activeVideo = screenVideo || camVideo;

    if (audioTrack && !senders.some((s) => s.track?.kind === 'audio')) {
      pc.addTrack(audioTrack, localStreamRef.current);
    }
    if (activeVideo && !senders.some((s) => s.track?.kind === 'video')) {
      pc.addTrack(activeVideo, screenVideo ? screenStreamRef.current : localStreamRef.current);
    }
  }, []);

  const createPeerConnection = useCallback(
    (peerSocketId) => {
      if (pcsRef.current.has(peerSocketId)) {
        return pcsRef.current.get(peerSocketId);
      }
      const socket = getSocket();
      const pc = new RTCPeerConnection(ICE_SERVERS);

      attachTracksToPc(pc);

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          socket.emit('huddle:signal', {
            to: peerSocketId,
            roomId,
            signal: { type: 'candidate', candidate: e.candidate },
          });
        }
      };

      pc.ontrack = (e) => {
        const inbound = e.streams?.[0] || new MediaStream([e.track]);
        setRemoteStreams((prev) => ({ ...prev, [peerSocketId]: inbound }));
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          setRemoteStreams((prev) => {
            const next = { ...prev };
            delete next[peerSocketId];
            return next;
          });
        }
      };

      pcsRef.current.set(peerSocketId, pc);
      return pc;
    },
    [attachTracksToPc, roomId]
  );

  const renegotiateAll = useCallback(async () => {
    const socket = getSocket();
    for (const [peerSocketId, pc] of pcsRef.current.entries()) {
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('huddle:signal', {
          to: peerSocketId,
          roomId,
          signal: { type: 'offer', sdp: pc.localDescription },
        });
      } catch {
        // Ignore transient renegotiation errors
      }
    }
  }, [roomId]);

  useEffect(() => {
    let active = true;
    const socket = getSocket();

    const init = async () => {
      let stream = null;
      let camReady = false;
      let micReady = false;

      if (navigator.mediaDevices?.getUserMedia) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: initialVideo,
          });
          micReady = stream.getAudioTracks().length > 0;
          camReady = stream.getVideoTracks().length > 0;
        } catch {
          if (initialVideo) {
            try {
              stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
              micReady = stream.getAudioTracks().length > 0;
            } catch {
              stream = null;
            }
          }
        }
      }

      if (!active) {
        stream?.getTracks().forEach((t) => t.stop());
        return;
      }

      localStreamRef.current = stream;
      if (!micReady) {
        setAudioEnabled(false);
        setMediaNotice('No microphone detected — joined in listen-only mode');
      } else {
        setAudioEnabled(true);
      }
      setVideoEnabled(camReady);
      syncLocalPreview();

      socket.emit('huddle:join', {
        roomId,
        workspaceId,
        user: {
          id: user?.id || user?._id,
          name: user?.name || 'Teammate',
          avatarColor: user?.avatarColor || '#E5A93C',
        },
        audioEnabled: micReady,
        videoEnabled: camReady,
        screenSharing: false,
      });
    };

    const onPeers = async ({ roomId: rid, peers }) => {
      if (rid !== roomId) return;
      for (const peer of peers || []) {
        const pc = createPeerConnection(peer.socketId);
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit('huddle:signal', {
            to: peer.socketId,
            roomId,
            signal: { type: 'offer', sdp: pc.localDescription },
          });
        } catch {
          // Ignore individual peer failures
        }
      }
    };

    const onSignal = async ({ from, roomId: rid, signal }) => {
      if (rid !== roomId || !from || !signal) return;
      const pc = createPeerConnection(from);
      try {
        if (signal.type === 'offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          const queued = pendingIceRef.current.get(from) || [];
          for (const c of queued) {
            await pc.addIceCandidate(new RTCIceCandidate(c));
          }
          pendingIceRef.current.delete(from);

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('huddle:signal', {
            to: from,
            roomId,
            signal: { type: 'answer', sdp: pc.localDescription },
          });
        } else if (signal.type === 'answer') {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          const queued = pendingIceRef.current.get(from) || [];
          for (const c of queued) {
            await pc.addIceCandidate(new RTCIceCandidate(c));
          }
          pendingIceRef.current.delete(from);
        } else if (signal.type === 'candidate' && signal.candidate) {
          if (pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
          } else {
            const list = pendingIceRef.current.get(from) || [];
            list.push(signal.candidate);
            pendingIceRef.current.set(from, list);
          }
        }
      } catch {
        // Ignore stale signaling frames
      }
    };

    const onParticipants = ({ roomId: rid, participants: list }) => {
      if (rid !== roomId) return;
      setParticipants(list || []);
    };

    const onUserLeft = ({ socketId, roomId: rid }) => {
      if (rid !== roomId) return;
      const pc = pcsRef.current.get(socketId);
      if (pc) {
        pc.close();
        pcsRef.current.delete(socketId);
      }
      pendingIceRef.current.delete(socketId);
      setRemoteStreams((prev) => {
        const next = { ...prev };
        delete next[socketId];
        return next;
      });
    };

    socket.on('huddle:peers', onPeers);
    socket.on('huddle:signal', onSignal);
    socket.on('huddle:participants', onParticipants);
    socket.on('huddle:user-left', onUserLeft);

    init();

    return () => {
      active = false;
      socket.emit('huddle:leave', { roomId, workspaceId });
      socket.off('huddle:peers', onPeers);
      socket.off('huddle:signal', onSignal);
      socket.off('huddle:participants', onParticipants);
      socket.off('huddle:user-left', onUserLeft);

      pcsRef.current.forEach((pc) => pc.close());
      pcsRef.current.clear();
      pendingIceRef.current.clear();
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      screenStreamRef.current = null;
    };
  }, [roomId, workspaceId, initialVideo, user?.id, user?._id, user?.name, user?.avatarColor, createPeerConnection, syncLocalPreview]);

  const emitMediaState = (patch) => {
    getSocket().emit('huddle:media-state', {
      roomId,
      workspaceId,
      audioEnabled: patch.audioEnabled ?? audioEnabledRef.current,
      videoEnabled: patch.videoEnabled ?? videoEnabledRef.current,
      screenSharing: patch.screenSharing ?? screenSharingRef.current,
    });
  };

  const toggleMic = async () => {
    const stream = localStreamRef.current;
    const track = stream?.getAudioTracks()[0];
    if (track) {
      const next = !track.enabled;
      track.enabled = next;
      setAudioEnabled(next);
      emitMediaState({ audioEnabled: next });
      return;
    }
    try {
      const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const newTrack = micStream.getAudioTracks()[0];
      if (!localStreamRef.current) localStreamRef.current = new MediaStream();
      localStreamRef.current.addTrack(newTrack);
      pcsRef.current.forEach((pc) => pc.addTrack(newTrack, localStreamRef.current));
      await renegotiateAll();
      setAudioEnabled(true);
      setMediaNotice('');
      emitMediaState({ audioEnabled: true });
    } catch {
      setMediaNotice('Microphone permission unavailable in this browser');
    }
  };

  const toggleCamera = async () => {
    const stream = localStreamRef.current;
    const existing = stream?.getVideoTracks()[0];
    if (existing) {
      const next = !existing.enabled;
      existing.enabled = next;
      setVideoEnabled(next);
      emitMediaState({ videoEnabled: next });
      syncLocalPreview();
      return;
    }
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({ video: true });
      const camTrack = camStream.getVideoTracks()[0];
      if (!localStreamRef.current) localStreamRef.current = new MediaStream();
      localStreamRef.current.addTrack(camTrack);

      if (!screenStreamRef.current) {
        for (const pc of pcsRef.current.values()) {
          const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
          if (sender) await sender.replaceTrack(camTrack);
          else pc.addTrack(camTrack, localStreamRef.current);
        }
        await renegotiateAll();
      }
      setVideoEnabled(true);
      syncLocalPreview();
      emitMediaState({ videoEnabled: true });
    } catch {
      setMediaNotice('Camera permission unavailable');
    }
  };

  const stopScreenShare = async () => {
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    setScreenSharing(false);
    const camTrack = localStreamRef.current?.getVideoTracks()[0] || null;
    for (const pc of pcsRef.current.values()) {
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) await sender.replaceTrack(camTrack);
    }
    syncLocalPreview();
    emitMediaState({ screenSharing: false });
  };

  const toggleScreenShare = async () => {
    if (screenSharing) {
      await stopScreenShare();
      return;
    }
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const screenTrack = display.getVideoTracks()[0];
      screenTrack.onended = () => {
        stopScreenShare();
      };
      screenStreamRef.current = display;

      let needsRenegotiate = false;
      for (const pc of pcsRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          await sender.replaceTrack(screenTrack);
        } else {
          pc.addTrack(screenTrack, display);
          needsRenegotiate = true;
        }
      }
      if (needsRenegotiate) await renegotiateAll();

      setScreenSharing(true);
      syncLocalPreview();
      emitMediaState({ screenSharing: true });
    } catch {
      // Cancelled screen share picker
    }
  };

  const socketIdSelf = getSocket().id;
  const remotePeers = participants.filter((p) => p.socketId !== socketIdSelf);
  const hasLocalVisual = Boolean(
    screenSharing ||
      (videoEnabled &&
        localStreamRef.current?.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled))
  );

  return (
    <div className="border-b border-[var(--border-color)] bg-[var(--bg-surface)] px-4 py-3 shrink-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <Headphones className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold text-[var(--text-primary)] truncate">
              Huddle — {roomLabel}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-2">
              <span className="inline-flex items-center gap-1">
                <Users className="w-3 h-3" /> {Math.max(1, participants.length)} active
              </span>
              {mediaNotice && <span className="text-amber-400">• {mediaNotice}</span>}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleMic}
            title={audioEnabled ? 'Mute microphone' : 'Unmute microphone'}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition ${
              audioEnabled
                ? 'bg-[var(--bg-elevated)] border-[var(--border-color)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                : 'bg-rose-500/15 border-rose-500/40 text-rose-400'
            }`}
          >
            {audioEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{audioEnabled ? 'Mute' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={toggleCamera}
            title={videoEnabled ? 'Turn camera off' : 'Turn camera on'}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition ${
              videoEnabled
                ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                : 'bg-[var(--bg-elevated)] border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            {videoEnabled ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">Cam</span>
          </button>

          <button
            type="button"
            onClick={toggleScreenShare}
            title={screenSharing ? 'Stop screen share' : 'Share screen'}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition ${
              screenSharing
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                : 'bg-[var(--bg-elevated)] border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <MonitorUp className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{screenSharing ? 'Sharing' : 'Share'}</span>
          </button>

          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            title={minimized ? 'Expand huddle' : 'Minimize huddle'}
            className="p-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-color)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {minimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            Leave
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 max-h-96 overflow-y-auto">
          {/* Self Tile */}
          <div
            onClick={() => setFocusedPeerId((prev) => (prev === 'self' ? null : 'self'))}
            className={`relative rounded-xl border border-[var(--accent-border)] bg-[var(--bg-app)] overflow-hidden cursor-pointer flex items-center justify-center ${
              focusedPeerId === 'self' ? 'col-span-full h-72 sm:h-80' : 'h-36 sm:h-44'
            }`}
          >
            {hasLocalVisual ? (
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-contain bg-black"
              />
            ) : (
              <div className="flex flex-col items-center gap-2">
                <div
                  className="w-12 h-12 rounded-full flex items-center justify-center text-base font-bold text-white shadow-md"
                  style={{ backgroundColor: user?.avatarColor || '#E5A93C' }}
                >
                  {user?.name?.charAt(0)?.toUpperCase() || 'Y'}
                </div>
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {user?.name || 'You'} (You)
                </span>
              </div>
            )}
            <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 pointer-events-none">
              <span className="px-2 py-0.5 rounded-md bg-black/65 text-white text-[11px] font-medium truncate flex items-center gap-1.5">
                {screenSharing && <MonitorUp className="w-3 h-3 text-emerald-400 shrink-0" />}
                You
              </span>
              <span
                className={`p-1 rounded-md bg-black/65 ${
                  audioEnabled ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {audioEnabled ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
              </span>
            </div>
          </div>

          {/* Remote Participant Tiles */}
          {remotePeers.map((peer) => (
            <RemoteStreamTile
              key={peer.socketId}
              peer={peer}
              stream={remoteStreams[peer.socketId]}
              focused={focusedPeerId === peer.socketId}
              onToggleFocus={() =>
                setFocusedPeerId((prev) => (prev === peer.socketId ? null : peer.socketId))
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
