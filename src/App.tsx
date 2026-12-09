import React, { useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { AppStatePayload, DeviceCategory, HomeConfig, SmartPlugDevice } from './lib/types';
import { evaluateDeviceToggleSafety } from './lib/control';
import { apiFetch, clearAuthToken, setAuthToken } from './lib/api';
import { APP_FONT_STORAGE_KEY, AppFontId, applyAppFont, DEFAULT_APP_FONT, resolveFontOption } from './lib/fonts';
import { AppShell, NavPage } from './components/AppShell';
import { LoginPage } from './components/LoginPage';
import { DashboardPage } from './components/DashboardPage';
import { AddOrEditPlugModal, SmartPlugsPage } from './components/SmartPlugsPage';
import { DeviceDetailPage } from './components/DeviceDetailPage';
import { Device3DModal } from './components/Device3DModal';
import { ForecastPage } from './components/ForecastPage';
import { WhyHigherPage } from './components/WhyHigherPage';
import { AlertsTipsPage } from './components/AlertsTipsPage';
import { HomeSetupPage } from './components/HomeSetupPage';
import { SafetyConfirmModal, ToastMessage, ToastStack } from './components/GlassPanel';

function DashboardSkeleton() {
  return (
    <div className="min-h-screen relative">
      <div className="aurora-backdrop" aria-hidden="true" />
      <div className="aurora-grain" aria-hidden="true" />
      <div className="relative z-10 min-[900px]:pl-[108px] px-4 sm:px-6 min-[900px]:pr-8 pt-6 pb-10">
        <div className="max-w-[1220px] mx-auto space-y-6">
          <div className="h-10 w-64 glass-skeleton" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 h-72 glass-skeleton" />
            <div className="lg:col-span-5 h-72 glass-skeleton" />
          </div>
          <div className="h-14 glass-skeleton" />
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-44 glass-skeleton" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window === 'undefined') return 'light';
    return window.localStorage.getItem('billsight_theme') === 'dark' ? 'dark' : 'light';
  });

  const [railPinned, setRailPinned] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('billsight_rail_pinned') === '1';
  });

  const [appFont, setAppFont] = useState<AppFontId>(() => {
    if (typeof window === 'undefined') return DEFAULT_APP_FONT;
    const saved = window.localStorage.getItem(APP_FONT_STORAGE_KEY);
    return resolveFontOption(saved).id;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    window.localStorage.setItem('billsight_theme', theme);
  }, [theme]);

  useEffect(() => {
    window.localStorage.setItem('billsight_rail_pinned', railPinned ? '1' : '0');
  }, [railPinned]);

  useEffect(() => {
    applyAppFont(appFont);
  }, [appFont]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const [booting, setBooting] = useState(true);
  const [state, setState] = useState<AppStatePayload | null>(null);
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [inspect3DDeviceId, setInspect3DDeviceId] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);

  const [pendingPlugIds, setPendingPlugIds] = useState<Set<string>>(new Set());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [plugModalOpen, setPlugModalOpen] = useState(false);
  const [editingPlug, setEditingPlug] = useState<SmartPlugDevice | null>(null);

  const [safetyConfirm, setSafetyConfirm] = useState<{
    open: boolean;
    device: SmartPlugDevice | null;
    title: string;
    message: string;
    simulateFailure?: boolean;
  }>({ open: false, device: null, title: '', message: '' });

  const pushToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const fetchState = useCallback(async (): Promise<AppStatePayload | null> => {
    try {
      const resp = await apiFetch('/api/state');
      if (resp.status === 401) {
        clearAuthToken();
        setState(null);
        return null;
      }
      if (!resp.ok) throw new Error('Server error');
      const data = (await resp.json()) as AppStatePayload;
      setState(data);
      setIsOffline(false);
      return data;
    } catch {
      setIsOffline(true);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const params = new URLSearchParams(window.location.search);
      const autostart = params.get('autostart') === '1';

      const meResp = await apiFetch('/api/auth/me').catch(() => null);
      const meData = meResp && meResp.ok ? await meResp.json() : { session: null };

      if (meData.session) {
        await fetchState();
      } else if (autostart) {
        const demoResp = await apiFetch('/api/auth/demo', { method: 'POST' }).catch(() => null);
        if (demoResp && demoResp.ok) {
          const demoData = await demoResp.json();
          if (demoData.token) setAuthToken(demoData.token);
          if (demoData.state && active) {
            setState(demoData.state);
          } else {
            await fetchState();
          }
        }
      }
      if (active) setBooting(false);
    })();
    return () => {
      active = false;
    };
  }, [fetchState]);

  // Subtle periodic refresh every 20s to sync simulator telemetry
  useEffect(() => {
    if (!state) return;
    const id = setInterval(() => {
      fetchState();
    }, 20_000);
    return () => clearInterval(id);
  }, [state, fetchState]);

  const executeToggleCommand = async (
    device: SmartPlugDevice,
    confirmedCritical = false,
    simulateFailure = false
  ) => {
    const targetState = device.isOn ? 'off' : 'on';
    if (!confirmedCritical) {
      const safety = evaluateDeviceToggleSafety(device, targetState);
      if (!safety.allowed) {
        pushToast('warning', safety.reason || 'Switching disabled for safety.');
        return;
      }
      if (safety.requiresConfirmation) {
        setSafetyConfirm({
          open: true,
          device,
          title: safety.confirmationTitle || 'Confirm switch off',
          message: safety.confirmationMessage || 'Are you sure you want to turn this device off?',
          simulateFailure,
        });
        return;
      }
    }

    setPendingPlugIds((prev) => new Set(prev).add(device.id));

    try {
      const resp = await apiFetch(`/api/plugs/${device.id}/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetState, confirmedCritical, simulateFailure }),
      });
      const data = await resp.json();

      if (resp.status === 409 && data.requiresConfirmation) {
        setSafetyConfirm({
          open: true,
          device,
          title: data.confirmationTitle,
          message: data.confirmationMessage,
          simulateFailure,
        });
        setPendingPlugIds((prev) => {
          const next = new Set(prev);
          next.delete(device.id);
          return next;
        });
        return;
      }

      if (!resp.ok) {
        pushToast('error', data.error || 'Command rejected.');
        setPendingPlugIds((prev) => {
          const next = new Set(prev);
          next.delete(device.id);
          return next;
        });
        return;
      }

      if (data.state) setState(data.state);
      const cmdId = data.command?.id as string | undefined;
      pushToast('info', `Command sent to ${device.name}. Waiting for confirmation...`);

      // Poll briefly until command reaches confirmed / failed / expired
      let attempts = 0;
      const poll = setInterval(async () => {
        attempts += 1;
        const fresh = await fetchState();
        const cmd = fresh?.commands.find((c) => c.id === cmdId);
        if (!cmd || cmd.status === 'confirmed' || cmd.status === 'failed' || cmd.status === 'expired' || attempts >= 10) {
          clearInterval(poll);
          setPendingPlugIds((prev) => {
            const next = new Set(prev);
            next.delete(device.id);
            return next;
          });
          if (cmd?.status === 'confirmed') {
            pushToast('success', `${device.name} confirmed ${cmd.targetState.toUpperCase()}.`);
          } else if (cmd?.status === 'failed' || cmd?.status === 'expired') {
            pushToast('warning', cmd.errorMessage || `${device.name} command ${cmd.status}.`);
          }
        }
      }, 350);
    } catch {
      pushToast('error', 'Network error sending command.');
      setPendingPlugIds((prev) => {
        const next = new Set(prev);
        next.delete(device.id);
        return next;
      });
    }
  };

  const handleRetryCommand = async (plugId: string, cmdId: string) => {
    setPendingPlugIds((prev) => new Set(prev).add(plugId));
    try {
      const resp = await apiFetch(`/api/plugs/${plugId}/command/${cmdId}/retry`, { method: 'POST' });
      const data = await resp.json();
      if (!resp.ok) {
        pushToast('warning', data.error || 'Could not retry command.');
        setPendingPlugIds((prev) => {
          const next = new Set(prev);
          next.delete(plugId);
          return next;
        });
        return;
      }
      setTimeout(async () => {
        await fetchState();
        setPendingPlugIds((prev) => {
          const next = new Set(prev);
          next.delete(plugId);
          return next;
        });
        pushToast('success', 'Retried command confirmed.');
      }, 700);
    } catch {
      setPendingPlugIds((prev) => {
        const next = new Set(prev);
        next.delete(plugId);
        return next;
      });
    }
  };

  const handleSavePlug = async (payload: {
    id?: string;
    name: string;
    category: DeviceCategory;
    room: string;
    plugMaxAmps: number;
    ratedAmps: number;
  }) => {
    const isEdit = Boolean(payload.id);
    const resp = await apiFetch(isEdit ? `/api/plugs/${payload.id}` : '/api/plugs', {
      method: isEdit ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.error || 'Failed to save plug.');
    }
    if (data.state) setState(data.state);
    pushToast('success', isEdit ? `Updated ${payload.name}.` : `Added ${payload.name}.`);
  };

  const handleDeletePlug = async (plugId: string) => {
    const resp = await apiFetch(`/api/plugs/${plugId}`, { method: 'DELETE' });
    const data = await resp.json();
    if (!resp.ok) {
      pushToast('error', data.error || 'Failed to remove plug.');
      return;
    }
    if (data.state) setState(data.state);
    if (selectedDeviceId === plugId) {
      setSelectedDeviceId(null);
      setActivePage('plugs');
    }
    if (inspect3DDeviceId === plugId) {
      setInspect3DDeviceId(null);
    }
    pushToast('info', 'Smart plug removed.');
  };

  const handleImportCsv = async (plugId: string, csvText: string) => {
    const resp = await apiFetch(`/api/plugs/${plugId}/import-csv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csvText }),
    });
    const data = await resp.json();
    if (data.state) setState(data.state);
    pushToast(
      data.acceptedCount > 0 ? 'success' : 'warning',
      `CSV processed: ${data.acceptedCount} accepted, ${data.rejectedDuplicates} duplicates, ${data.rejectedInvalid} invalid.`
    );
    return data;
  };

  const handleSaveHome = async (updated: Partial<HomeConfig>) => {
    const resp = await apiFetch('/api/home', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.error || 'Failed to save setup.');
    }
    setState(data);
    pushToast('success', 'Home setup and electricity tariff updated.');
  };

  const handleRefreshWeather = async (lat: number, lon: number) => {
    const resp = await apiFetch(`/api/weather?lat=${lat}&lon=${lon}`);
    const data = await resp.json();
    await fetchState();
    return { source: data.source ?? 'fallback' };
  };

  const handleMarkAlertRead = async (alertId: string, read: boolean) => {
    const resp = await apiFetch(`/api/alerts/${alertId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ read }),
    });
    const data = await resp.json();
    if (data.state) setState(data);
  };

  const handleMarkAllRead = async () => {
    const resp = await apiFetch('/api/alerts/mark-all-read', { method: 'POST' });
    if (resp.ok) {
      const data = await resp.json();
      setState(data);
    }
  };

  const handleRefreshTipsWording = async () => {
    const resp = await apiFetch('/api/tips/wording', { method: 'POST' });
    const data = await resp.json();
    await fetchState();
    return { usedGemini: Boolean(data.usedGemini), note: data.note };
  };

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    clearAuthToken();
    setState(null);
    setActivePage('dashboard');
    setSelectedDeviceId(null);
    setInspect3DDeviceId(null);
  };

  const openDeviceDetail = (plugId: string) => {
    setSelectedDeviceId(plugId);
    setActivePage('device-detail');
  };

  const selectedDevice = state?.devices.find((d) => d.id === selectedDeviceId) ?? state?.devices[0] ?? null;
  const inspect3DDevice = state?.devices.find((d) => d.id === inspect3DDeviceId) ?? null;

  return (
    <MotionConfig reducedMotion="user">
      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      {booting ? (
        <DashboardSkeleton />
      ) : !state ? (
        <LoginPage
          theme={theme}
          onToggleTheme={toggleTheme}
          onAuthenticated={async (_session, initialState) => {
            if (initialState) {
              setState(initialState);
              setIsOffline(false);
            } else {
              await fetchState();
            }
            setActivePage('dashboard');
          }}
        />
      ) : (
        <AppShell
          activePage={activePage}
          onNavigate={(page) => {
            setActivePage(page);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onQuickAddPlug={() => {
            setEditingPlug(null);
            setPlugModalOpen(true);
          }}
          onOpenDevice={openDeviceDetail}
          onInspect3D={(plugId) => setInspect3DDeviceId(plugId)}
          onMarkAlertRead={handleMarkAlertRead}
          onLogout={handleLogout}
          homeName={state.home.name}
          city={state.home.city}
          ownerName={state.home.ownerName}
          ownerEmail={state.session.email}
          daysElapsed={state.forecast.daysElapsed}
          totalCycleDays={state.forecast.totalCycleDays}
          devices={state.devices}
          alerts={state.alerts}
          theme={theme}
          onToggleTheme={toggleTheme}
          railPinned={railPinned}
          isOffline={isOffline}
        >
          {activePage === 'dashboard' && (
            <DashboardPage
              state={state}
              pendingPlugIds={pendingPlugIds}
              onTogglePlug={(dev) => executeToggleCommand(dev, false, false)}
              onOpenDevice={openDeviceDetail}
              onInspect3D={(plugId) => setInspect3DDeviceId(plugId)}
              onNavigate={setActivePage}
              onAddPlug={() => {
                setEditingPlug(null);
                setPlugModalOpen(true);
              }}
            />
          )}

          {activePage === 'plugs' && (
            <SmartPlugsPage
              state={state}
              onOpenAddModal={() => {
                setEditingPlug(null);
                setPlugModalOpen(true);
              }}
              onOpenEditModal={(plug) => {
                setEditingPlug(plug);
                setPlugModalOpen(true);
              }}
              onDeletePlug={handleDeletePlug}
              onOpenDevice={openDeviceDetail}
              onInspect3D={(plugId) => setInspect3DDeviceId(plugId)}
              onImportCsv={handleImportCsv}
            />
          )}

          {activePage === 'device-detail' && selectedDevice && (
            <DeviceDetailPage
              state={state}
              device={selectedDevice}
              pendingPlugIds={pendingPlugIds}
              onBack={() => setActivePage('dashboard')}
              onTogglePlug={(dev, simFail) => executeToggleCommand(dev, false, simFail)}
              onRetryCommand={handleRetryCommand}
            />
          )}

          {activePage === 'forecast' && (
            <ForecastPage state={state} onNavigate={setActivePage} />
          )}

          {activePage === 'why-higher' && (
            <WhyHigherPage state={state} onOpenDevice={openDeviceDetail} />
          )}

          {activePage === 'alerts' && (
            <AlertsTipsPage
              state={state}
              onMarkAlertRead={handleMarkAlertRead}
              onMarkAllRead={handleMarkAllRead}
              onRefreshTipsWording={handleRefreshTipsWording}
            />
          )}

          {activePage === 'setup' && (
            <HomeSetupPage
              state={state}
              railPinned={railPinned}
              onToggleRailPinned={() => setRailPinned((v) => !v)}
              appFont={appFont}
              onChangeAppFont={(fontId) => {
                const chosen = applyAppFont(fontId);
                setAppFont(chosen.id);
                pushToast('success', `Font changed to ${chosen.label}.`);
              }}
              onSaveHome={handleSaveHome}
              onRefreshWeather={handleRefreshWeather}
            />
          )}
        </AppShell>
      )}

      <AddOrEditPlugModal
        open={plugModalOpen}
        editingPlug={editingPlug}
        onClose={() => setPlugModalOpen(false)}
        onSave={handleSavePlug}
      />

      <Device3DModal
        device={inspect3DDevice}
        pending={inspect3DDevice ? pendingPlugIds.has(inspect3DDevice.id) : false}
        onClose={() => setInspect3DDeviceId(null)}
        onTogglePlug={(dev) => executeToggleCommand(dev, false, false)}
        onOpenFullDetail={openDeviceDetail}
      />

      <SafetyConfirmModal
        open={safetyConfirm.open}
        title={safetyConfirm.title}
        message={safetyConfirm.message}
        onCancel={() =>
          setSafetyConfirm({ open: false, device: null, title: '', message: '' })
        }
        onConfirm={() => {
          const dev = safetyConfirm.device;
          const simFail = safetyConfirm.simulateFailure;
          setSafetyConfirm({ open: false, device: null, title: '', message: '' });
          if (dev) executeToggleCommand(dev, true, simFail);
        }}
      />
    </MotionConfig>
  );
}
