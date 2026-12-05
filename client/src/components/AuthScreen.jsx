import React, { useState, useEffect } from 'react';
import { Layers, Sparkles, Kanban, PenTool, FileText, Sun, Moon, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import ResetPasswordPage from './ResetPasswordPage';

function getResetRouteState() {
  if (typeof window === 'undefined') return { isReset: false, token: '' };
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token') || params.get('resetToken') || '';
  const isReset = window.location.pathname === '/reset-password' || Boolean(token);
  return { isReset, token };
}

export default function AuthScreen() {
  const { login, register } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const initialRoute = getResetRouteState();
  const [showResetPage, setShowResetPage] = useState(initialRoute.isReset);
  const [urlResetToken, setUrlResetToken] = useState(initialRoute.token);
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onPopState = () => {
      const next = getResetRouteState();
      setShowResetPage(next.isReset);
      setUrlResetToken(next.token);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openResetPage = () => {
    setError('');
    setUrlResetToken('');
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/reset-password');
    }
    setShowResetPage(true);
  };

  const handleBackToLogin = (prefillEmail = '') => {
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/');
    }
    if (prefillEmail) setEmail(prefillEmail);
    setPassword('');
    setError('');
    setMode('login');
    setUrlResetToken('');
    setShowResetPage(false);
  };

  if (showResetPage) {
    return (
      <ResetPasswordPage
        initialEmail={email}
        initialToken={urlResetToken}
        onBackToLogin={handleBackToLogin}
      />
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({ name, email, password, title });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] flex flex-col lg:flex-row">
      {/* Left Hero Showcase */}
      <div className="lg:w-7/12 relative overflow-hidden p-8 lg:p-14 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[var(--border-color)]">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at top left, var(--accent-soft), transparent 48%)',
          }}
        />
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent)] flex items-center justify-center shadow-lg">
              <Layers className="w-5 h-5 text-[var(--accent-fg)]" />
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight font-display">Collab</span>
              <span className="ml-2 text-[11px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] font-semibold">
                Tasks + Canvas
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-xs font-medium text-[var(--text-secondary)] cursor-pointer transition"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-[var(--accent)]" /> : <Moon className="w-3.5 h-3.5 text-[var(--accent)]" />}
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
        </div>

        <div className="relative z-10 my-10 lg:my-0 max-w-xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-color)] text-xs text-[var(--accent)] font-medium mb-6">
            <Sparkles className="w-3.5 h-3.5" />
            ClickUp execution power meets Figma visual collaboration
          </div>
          <h1 className="text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.12] font-display mb-5">
            Design on an infinite canvas.{' '}
            <span className="text-[var(--accent)]">
              Ship every task in sync.
            </span>
          </h1>
          <p className="text-[var(--text-secondary)] text-base leading-relaxed mb-8">
            Turn brainstorming sticky notes and UI wireframes directly into tracked tasks, run Kanban sprints, write team specs, and collaborate in real time — persisted in MongoDB.
          </p>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)]">
              <Kanban className="w-5 h-5 text-[var(--accent)] mb-2" />
              <div className="font-semibold text-sm mb-1">ClickUp Views</div>
              <div className="text-xs text-[var(--text-secondary)]">Kanban drag-and-drop, List, Calendar, Subtasks & Tags.</div>
            </div>
            <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)]">
              <PenTool className="w-5 h-5 text-[var(--badge-green)] mb-2" />
              <div className="font-semibold text-sm mb-1">Figma Canvas</div>
              <div className="text-xs text-[var(--text-secondary)]">Frames, shapes, sticky notes, pen, spatial pins & live cursors.</div>
            </div>
            <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)]">
              <FileText className="w-5 h-5 text-[var(--link-blue)] mb-2" />
              <div className="font-semibold text-sm mb-1">Docs & Bridge</div>
              <div className="text-xs text-[var(--text-secondary)]">Embed live task cards on canvas or convert stickies to tasks.</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-[var(--text-muted)] flex items-center gap-4">
          <span>MongoDB Atlas Cloud Sync</span>
          <span>•</span>
          <span>Socket.IO Real-Time Collaboration</span>
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="lg:w-5/12 flex items-center justify-center p-8 lg:p-14 bg-[var(--bg-sidebar)]">
        <div className="w-full max-w-md">
          <div className="mb-7">
            <h2 className="text-2xl font-bold font-display mb-1">
              {mode === 'login' ? 'Welcome back to Collab' : 'Create your Collab workspace'}
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              {mode === 'login'
                ? 'Sign in to continue collaborating with your team.'
                : 'Get started in seconds with tasks, boards, and docs.'}
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Role / Title</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Product Designer"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Work Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-[var(--text-secondary)]">Password</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={openResetPage}
                    className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] transition cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] font-semibold text-sm transition cursor-pointer disabled:opacity-60 shadow-md"
            >
              {busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[var(--text-secondary)]">
            {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                setError('');
              }}
              className="text-[var(--accent)] hover:underline font-semibold cursor-pointer"
            >
              {mode === 'login' ? 'Sign up free' : 'Sign in'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
