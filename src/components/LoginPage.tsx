import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Eye, EyeOff, Moon, Sun, Zap } from 'lucide-react';
import { AppStatePayload, UserSession } from '../lib/types';
import { apiFetch, setAuthToken } from '../lib/api';
import { Device3DViewer } from './Device3DViewer';
import { GlassPanel } from './GlassPanel';

type AuthTab = 'login' | 'signup' | 'reset';

export function LoginPage({
  theme,
  onToggleTheme,
  onAuthenticated,
}: {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onAuthenticated: (session: UserSession, initialState?: AppStatePayload) => void;
}) {
  const [tab, setTab] = useState<AuthTab>('login');
  const [name, setName] = useState('');
  const [homeName, setHomeName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const validate = (): string | null => {
    const cleanEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return 'Please enter a valid email address.';
    }
    if (tab === 'signup' && name.trim().length < 2) {
      return 'Please enter your name (at least 2 characters).';
    }
    if (password.length < 8) {
      return 'Password must be at least 8 characters long.';
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    try {
      const endpoint =
        tab === 'login'
          ? '/api/auth/login'
          : tab === 'signup'
            ? '/api/auth/signup'
            : '/api/auth/reset-password';

      const payload =
        tab === 'login'
          ? { email, password }
          : tab === 'signup'
            ? { name, homeName, email, password }
            : { email, newPassword: password };

      const resp = await apiFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await resp.json();

      if (!resp.ok) {
        setError(data.error || 'Authentication failed. Please try again.');
        return;
      }

      if (tab === 'reset') {
        setInfo(data.message || 'Password updated. You can now sign in.');
        setTab('login');
        return;
      }

      if (data.token) {
        setAuthToken(data.token);
      }
      if (data.session) {
        onAuthenticated(data.session, data.state);
      }
    } catch {
      setError('Unable to reach server.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const resp = await apiFetch('/api/auth/demo', { method: 'POST' });
      const data = await resp.json();
      if (!resp.ok || !data.session) {
        setError(data.error || 'Could not start demo session.');
        return;
      }
      if (data.token) {
        setAuthToken(data.token);
      }
      onAuthenticated(data.session, data.state);
    } catch {
      setError('Unable to start demo session.');
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full min-h-[44px] px-4 rounded-full bg-white/55 dark:bg-white/[0.06] border border-[var(--stroke-soft)] text-[14px] text-[var(--text-1)] placeholder:text-[var(--text-3)] focus:outline-none focus:border-[var(--accent)]';

  return (
    <div className="min-h-screen relative flex items-center justify-center px-4 py-10">
      <div className="aurora-backdrop" aria-hidden="true" />
      <div className="aurora-grain" aria-hidden="true" />

      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
        className="fixed top-5 right-5 z-20 w-10 h-10 rounded-full glass-l2 flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
      >
        {theme === 'dark' ? <Sun className="w-4 h-4" strokeWidth={1.5} /> : <Moon className="w-4 h-4" strokeWidth={1.5} />}
      </button>

      <motion.div
        initial={{ opacity: 0.94, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
        className="relative z-10 w-full max-w-[920px] grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
      >
        {/* Left Visual Showcase */}
        <GlassPanel elevation="l1" className="lg:col-span-6 p-7 sm:p-8 flex flex-col justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2.5">
              <span
                className="w-9 h-9 rounded-full flex items-center justify-center"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <Zap className="w-4 h-4" strokeWidth={1.5} />
              </span>
              <span className="text-[17px] font-medium tracking-tight text-[var(--text-1)]">
                BillSight
              </span>
            </div>

            <h1 className="mt-6 text-[26px] sm:text-[32px] font-medium tracking-tight text-[var(--text-1)] leading-[1.15]">
              Calm electricity forecasting & smart outlet control.
            </h1>
            <p className="mt-2.5 text-[14px] text-[var(--text-2)] leading-relaxed">
              Live plug telemetry, tariff-slab month-end billing projections, and interactive 3D appliance models.
            </p>
          </div>

          <Device3DViewer
            category="table_fan"
            deviceName="Smart Fan Showcase"
            isOn={true}
            watts={55}
            heightClass="h-[230px]"
            compact
          />
        </GlassPanel>

        {/* Right Auth Card */}
        <GlassPanel elevation="l1" className="lg:col-span-6 p-7 sm:p-8 flex flex-col justify-between">
          <div>
            <div
              role="tablist"
              aria-label="Account access options"
              className="flex items-center gap-1 p-1 rounded-full border border-[var(--stroke-soft)] bg-white/40 dark:bg-white/[0.05]"
            >
              {(['login', 'signup', 'reset'] as AuthTab[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => {
                    setTab(t);
                    setError(null);
                    setInfo(null);
                  }}
                  className={`flex-1 min-h-[38px] rounded-full text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap px-3 ${
                    tab === t
                      ? 'bg-white/85 dark:bg-white/[0.16] text-[var(--text-1)] shadow-xs'
                      : 'text-[var(--text-2)] hover:text-[var(--text-1)]'
                  }`}
                >
                  {t === 'login' ? 'Sign In' : t === 'signup' ? 'Create Account' : 'Reset'}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              {tab === 'signup' && (
                <>
                  <div>
                    <label htmlFor="auth-name" className="block text-[12px] font-medium text-[var(--text-2)] mb-1.5">
                      Your Name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ananya Sharma"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-home" className="block text-[12px] font-medium text-[var(--text-2)] mb-1.5">
                      Home Name
                    </label>
                    <input
                      id="auth-home"
                      type="text"
                      value={homeName}
                      onChange={(e) => setHomeName(e.target.value)}
                      placeholder="Indiranagar Apartment"
                      className={inputClass}
                    />
                  </div>
                </>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-[12px] font-medium text-[var(--text-2)] mb-1.5">
                  Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-[12px] font-medium text-[var(--text-2)] mb-1.5">
                  {tab === 'reset' ? 'New Password' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPass ? 'text' : 'password'}
                    autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className={`${inputClass} pr-11`}
                  />
                  <button
                    type="button"
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-3)] hover:text-[var(--text-1)] cursor-pointer"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" strokeWidth={1.5} /> : <Eye className="w-4 h-4" strokeWidth={1.5} />}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-[16px] px-4 py-2.5 text-[12px]"
                  style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                >
                  {error}
                </div>
              )}

              {info && (
                <div
                  role="status"
                  className="rounded-[16px] px-4 py-2.5 text-[12px]"
                  style={{ backgroundColor: 'var(--ok-soft)', color: 'var(--ok)' }}
                >
                  {info}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] px-5 py-2.5 rounded-full text-[14px] font-medium transition-opacity hover:opacity-90 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                <span>
                  {loading
                    ? 'Signing in...'
                    : tab === 'login'
                      ? 'Sign In'
                      : tab === 'signup'
                        ? 'Create Account'
                        : 'Update Password'}
                </span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </form>
          </div>

          <div className="mt-6 pt-5 border-t border-[var(--stroke-soft)]">
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={loading}
              className="w-full min-h-[44px] px-5 py-2.5 rounded-full glass-l2 text-[var(--text-1)] text-[14px] font-medium transition-opacity hover:opacity-90 cursor-pointer"
            >
              Open Demo Home
            </button>
          </div>
        </GlassPanel>
      </motion.div>
    </div>
  );
}
