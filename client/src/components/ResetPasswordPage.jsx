import React, { useState, useEffect } from 'react';
import {
  Layers,
  KeyRound,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowLeft,
  CheckCircle2,
  Sun,
  Moon,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import { useTheme } from '../context/ThemeContext';

export default function ResetPasswordPage({ initialEmail = '', initialToken = '', onBackToLogin }) {
  const { theme, toggleTheme } = useTheme();
  const [step, setStep] = useState(initialToken ? 'verifying' : 'request'); // verifying | request | reset | done
  const [email, setEmail] = useState(initialEmail);
  const [resetToken, setResetToken] = useState(initialToken);
  const [verifiedUser, setVerifiedUser] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!initialToken) return;
    let active = true;
    setStep('verifying');
    setError('');
    api
      .verifyResetToken(initialToken)
      .then((res) => {
        if (!active) return;
        setResetToken(initialToken);
        setEmail(res.email);
        setVerifiedUser({ email: res.email, name: res.name });
        setStep('reset');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message);
        setResetToken('');
        setStep('request');
      });
    return () => {
      active = false;
    };
  }, [initialToken]);

  const handleRequestReset = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.forgotPassword(email.trim());
      setResetToken(res.resetToken);
      setVerifiedUser({ email: res.email, name: res.name });
      setEmail(res.email);
      setStep('reset');
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', `/reset-password?token=${encodeURIComponent(res.resetToken)}`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters long');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setBusy(true);
    try {
      await api.resetPassword(resetToken, newPassword);
      setStep('done');
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', '/reset-password');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;
  const hasMinLength = newPassword.length >= 6;

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] flex flex-col">
      {/* Header */}
      <header className="px-6 sm:px-10 py-4 border-b border-[var(--border-color)] bg-[var(--bg-sidebar)] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[var(--accent)] flex items-center justify-center shadow-md">
            <Layers className="w-4 h-4 text-[var(--accent-fg)]" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold tracking-tight font-display">Collab</span>
            <span className="text-[11px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] font-semibold">
              Password Reset
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleTheme}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-xs font-medium text-[var(--text-secondary)] cursor-pointer transition"
          >
            {theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-[var(--accent)]" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-[var(--accent)]" />
            )}
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>

          <button
            type="button"
            onClick={() => onBackToLogin(verifiedUser?.email || email)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer transition"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[var(--accent)]" />
            Back to Sign In
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center p-6 relative overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: 'radial-gradient(circle at top center, var(--accent-soft), transparent 55%)',
          }}
        />

        <div className="relative z-10 w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-2xl p-7 sm:p-8">
          {/* Progress Steps */}
          <div className="flex items-center gap-2 mb-6 text-[11px] font-semibold">
            <div
              className={`flex-1 py-1.5 px-2.5 rounded-lg text-center border ${
                step === 'request' || step === 'verifying'
                  ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-color)] text-[var(--text-secondary)]'
              }`}
            >
              1. Verify Email
            </div>
            <div
              className={`flex-1 py-1.5 px-2.5 rounded-lg text-center border ${
                step === 'reset'
                  ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-color)] text-[var(--text-secondary)]'
              }`}
            >
              2. New Password
            </div>
            <div
              className={`flex-1 py-1.5 px-2.5 rounded-lg text-center border ${
                step === 'done'
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-color)] text-[var(--text-secondary)]'
              }`}
            >
              3. Done
            </div>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
              {error}
            </div>
          )}

          {step === 'verifying' && (
            <div className="py-10 text-center text-sm text-[var(--text-secondary)]">
              Verifying your reset link...
            </div>
          )}

          {step === 'request' && (
            <>
              <div className="w-11 h-11 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center mb-4">
                <KeyRound className="w-5 h-5 text-[var(--accent)]" />
              </div>
              <h1 className="text-2xl font-bold font-display mb-1.5">Forgot your password?</h1>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed mb-6">
                Enter the work email address linked to your Collab account and we’ll verify your account so you can set a new password.
              </p>

              <form onSubmit={handleRequestReset} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                    Work Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      autoFocus
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] font-semibold text-sm transition cursor-pointer disabled:opacity-60 shadow-md"
                >
                  {busy ? 'Verifying account...' : 'Continue to Reset Password'}
                </button>
              </form>
            </>
          )}

          {step === 'reset' && (
            <>
              <div className="w-11 h-11 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center mb-4">
                <Lock className="w-5 h-5 text-[var(--accent)]" />
              </div>
              <h1 className="text-2xl font-bold font-display mb-1.5">Set a new password</h1>
              <p className="text-xs text-[var(--text-secondary)] mb-4">
                Choose a strong password for your account.
              </p>

              <div className="mb-5 px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-color)] flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {verifiedUser?.name || 'Verified Account'}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate">
                    {verifiedUser?.email || email}
                  </div>
                </div>
              </div>

              <form onSubmit={handleResetPassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      autoFocus
                      className="w-full pl-3.5 pr-10 py-2.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] transition cursor-pointer"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      className="w-full pl-3.5 pr-10 py-2.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] transition cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="text-[11px] space-y-1 pt-0.5">
                  <div className={hasMinLength ? 'text-emerald-500' : 'text-[var(--text-muted)]'}>
                    {hasMinLength ? '✓' : '•'} At least 6 characters
                  </div>
                  <div className={passwordsMatch ? 'text-emerald-500' : 'text-[var(--text-muted)]'}>
                    {passwordsMatch ? '✓' : '•'} Passwords match
                  </div>
                </div>

                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('request');
                      setError('');
                      setNewPassword('');
                      setConfirmPassword('');
                      if (typeof window !== 'undefined') {
                        window.history.replaceState({}, '', '/reset-password');
                      }
                    }}
                    className="px-3.5 py-2.5 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-color)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer transition"
                  >
                    Change Email
                  </button>
                  <button
                    type="submit"
                    disabled={busy || !hasMinLength || !passwordsMatch}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] font-semibold text-sm transition cursor-pointer disabled:opacity-50 shadow-md"
                  >
                    {busy ? 'Updating...' : 'Reset Password'}
                  </button>
                </div>
              </form>
            </>
          )}

          {step === 'done' && (
            <div className="text-center py-2">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-6 h-6 text-emerald-500" />
              </div>
              <h1 className="text-2xl font-bold font-display mb-2">Password reset complete</h1>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed mb-6">
                Your password for <span className="font-semibold text-[var(--text-primary)]">{verifiedUser?.email || email}</span> has been updated. You can now sign in with your new password.
              </p>
              <button
                type="button"
                onClick={() => onBackToLogin(verifiedUser?.email || email)}
                className="w-full py-2.5 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] font-semibold text-sm transition cursor-pointer shadow-md"
              >
                Return to Sign In
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
