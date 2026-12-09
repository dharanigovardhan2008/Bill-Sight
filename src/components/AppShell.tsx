import React, { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import {
  AlertTriangle,
  Bell,
  Info,
  LogOut,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import { AlertItem, SmartPlugDevice } from '../lib/types';
import { formatIstTime } from '../lib/tariff';
import { getTimeGreeting } from '../lib/format';
import { NavPage, NavRail } from './NavRail';
import { CommandPalette } from './CommandPalette';
import { BrandLogo } from './GlassPanel';

export type { NavPage };

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'A';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AppShell({
  activePage,
  onNavigate,
  onQuickAddPlug,
  onOpenDevice,
  onInspect3D,
  onMarkAlertRead,
  onLogout,
  homeName,
  city,
  ownerName,
  ownerEmail,
  daysElapsed,
  totalCycleDays,
  devices,
  alerts,
  theme,
  onToggleTheme,
  railPinned,
  isOffline,
  children,
}: {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  onQuickAddPlug: () => void;
  onOpenDevice: (plugId: string) => void;
  onInspect3D: (plugId: string) => void;
  onMarkAlertRead: (alertId: string, read: boolean) => void;
  onLogout: () => void;
  homeName: string;
  city: string;
  ownerName: string;
  ownerEmail: string;
  daysElapsed: number;
  totalCycleDays: number;
  devices: SmartPlugDevice[];
  alerts: AlertItem[];
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  railPinned: boolean;
  isOffline: boolean;
  children: React.ReactNode;
}) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);

  const unreadAlerts = alerts.filter((a) => !a.read);
  const firstName = ownerName.trim().split(/\s+/)[0] || ownerName;
  const greeting = getTimeGreeting();

  return (
    <div className="min-h-screen relative">
      <div className="aurora-backdrop" aria-hidden="true" />
      <div className="aurora-grain" aria-hidden="true" />

      <NavRail
        activePage={activePage}
        pinned={railPinned}
        unreadAlertsCount={unreadAlerts.length}
        onNavigate={onNavigate}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onQuickAddPlug={onQuickAddPlug}
      />

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        devices={devices}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onNavigate={onNavigate}
        onOpenDevice={onOpenDevice}
        onInspect3D={onInspect3D}
        onQuickAddPlug={onQuickAddPlug}
      />

      {/* Main Content Workspace */}
      <div
        className={`relative z-10 transition-[padding] duration-250 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${
          railPinned ? 'min-[900px]:pl-[240px]' : 'min-[900px]:pl-[96px]'
        } px-4 sm:px-6 min-[900px]:pr-8 pt-6 pb-24 min-[900px]:pb-10`}
      >
        <div className="max-w-[1220px] mx-auto">
          {/* Calm Contextual Header */}
          <header className="flex flex-wrap items-center justify-between gap-4 mb-7">
            <div className="min-w-0 flex items-center gap-3">
              <span className="min-[900px]:hidden shrink-0">
                <BrandLogo size="sm" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] text-[var(--text-2)] truncate">
                  {homeName} · {city}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <h1 className="text-[24px] sm:text-[28px] font-medium tracking-tight text-[var(--text-1)] leading-tight">
                    {greeting}, {firstName}
                  </h1>
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-[12px] tabular-nums text-[var(--text-2)] border border-[var(--stroke-soft)] bg-white/50 dark:bg-white/[0.06] backdrop-blur-md">
                    Day {daysElapsed} of {totalCycleDays}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                aria-label="Open command palette"
                className="hidden sm:inline-flex items-center gap-2 min-h-[38px] px-3.5 rounded-full glass-l2 text-[13px] text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Jump</span>
                <kbd className="text-[11px] text-[var(--text-3)]">⌘K</kbd>
              </button>

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
                title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
                className="w-[38px] h-[38px] rounded-full glass-l2 flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4" strokeWidth={1.5} />
                ) : (
                  <Moon className="w-4 h-4" strokeWidth={1.5} />
                )}
              </button>

              {/* Alerts Bell Popover */}
              <Popover.Root open={alertsOpen} onOpenChange={setAlertsOpen}>
                <Popover.Trigger asChild>
                  <button
                    type="button"
                    aria-label={`Notifications (${unreadAlerts.length} unread)`}
                    className="relative w-[38px] h-[38px] rounded-full glass-l2 flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
                  >
                    <Bell className="w-4 h-4" strokeWidth={1.5} />
                    {unreadAlerts.length > 0 && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2 right-2.5 w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: 'var(--warn)' }}
                      />
                    )}
                  </button>
                </Popover.Trigger>

                <Popover.Portal>
                  <Popover.Content
                    align="end"
                    sideOffset={10}
                    className="z-50 w-[340px] max-w-[calc(100vw-2rem)] glass-l3 rounded-[22px] p-4 text-[var(--text-1)]"
                  >
                    <div className="flex items-center justify-between pb-3 border-b border-[var(--stroke-soft)]">
                      <span className="text-[14px] font-medium">Alerts</span>
                      <button
                        type="button"
                        onClick={() => {
                          setAlertsOpen(false);
                          onNavigate('alerts');
                        }}
                        className="text-[12px] text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        View all & tips
                      </button>
                    </div>

                    <div className="mt-2 divide-y divide-[var(--stroke-soft)] max-h-[280px] overflow-y-auto">
                      {alerts.slice(0, 4).map((alert) => {
                        const Icon = alert.severity === 'warning' || alert.severity === 'critical' ? AlertTriangle : Info;
                        return (
                          <div
                            key={alert.id}
                            className={`py-3 first:pt-2 last:pb-1 flex items-start justify-between gap-2.5 ${
                              alert.read ? 'opacity-60' : ''
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <Icon
                                className="w-4 h-4 mt-0.5 shrink-0"
                                strokeWidth={1.5}
                                style={{
                                  color:
                                    alert.severity === 'warning' || alert.severity === 'critical'
                                      ? 'var(--warn)'
                                      : 'var(--accent)',
                                }}
                              />
                              <div className="min-w-0">
                                <p className="text-[13px] font-medium leading-snug">{alert.title}</p>
                                <p className="text-[12px] text-[var(--text-2)] mt-0.5 line-clamp-2">
                                  {alert.message}
                                </p>
                                <p className="text-[11px] text-[var(--text-3)] mt-1 tabular-nums">
                                  {formatIstTime(alert.createdAt)} IST
                                </p>
                              </div>
                            </div>

                            {!alert.read && (
                              <button
                                type="button"
                                onClick={() => onMarkAlertRead(alert.id, true)}
                                className="text-[11px] px-2.5 py-1 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-[var(--text-1)] shrink-0 cursor-pointer"
                              >
                                Done
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>

              {/* Profile & Sign Out Avatar Popover */}
              <Popover.Root open={avatarOpen} onOpenChange={setAvatarOpen}>
                <Popover.Trigger asChild>
                  <button
                    type="button"
                    aria-label="Account menu"
                    className="w-[38px] h-[38px] rounded-full glass-l2 text-[12px] font-medium text-[var(--text-1)] flex items-center justify-center cursor-pointer"
                  >
                    {getInitials(ownerName)}
                  </button>
                </Popover.Trigger>

                <Popover.Portal>
                  <Popover.Content
                    align="end"
                    sideOffset={10}
                    className="z-50 w-60 glass-l3 rounded-[20px] p-2 text-[14px] text-[var(--text-1)]"
                  >
                    <div className="px-3 py-2.5 border-b border-[var(--stroke-soft)]">
                      <p className="font-medium truncate">{ownerName}</p>
                      <p className="text-[12px] text-[var(--text-2)] truncate">{ownerEmail}</p>
                    </div>

                    <div className="pt-1.5 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAvatarOpen(false);
                          onQuickAddPlug();
                        }}
                        className="w-full min-h-[38px] px-3 rounded-[12px] flex items-center gap-2.5 text-[13px] hover:bg-white/[0.08] cursor-pointer"
                      >
                        <Plus className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
                        <span>Add Smart Plug</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAvatarOpen(false);
                          onNavigate('setup');
                        }}
                        className="w-full min-h-[38px] px-3 rounded-[12px] flex items-center gap-2.5 text-[13px] hover:bg-white/[0.08] cursor-pointer"
                      >
                        <Settings className="w-4 h-4 text-[var(--text-2)]" strokeWidth={1.5} />
                        <span>Home Setup</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAvatarOpen(false);
                          onLogout();
                        }}
                        className="w-full min-h-[38px] px-3 rounded-[12px] flex items-center gap-2.5 text-[13px] hover:bg-white/[0.08] cursor-pointer"
                        style={{ color: 'var(--danger)' }}
                      >
                        <LogOut className="w-4 h-4" strokeWidth={1.5} />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>
            </div>
          </header>

          {isOffline && (
            <div
              role="status"
              className="mb-5 glass-l2 rounded-[16px] px-4 py-3 text-[13px]"
              style={{ color: 'var(--warn)' }}
            >
              Connection to the BillSight server was interrupted. Showing the latest cached readings.
            </div>
          )}

          <main>{children}</main>
        </div>
      </div>
    </div>
  );
}
