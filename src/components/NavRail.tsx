import React, { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import {
  Bell,
  HelpCircle,
  Home,
  LayoutGrid,
  MoreHorizontal,
  Plug,
  Plus,
  Search,
  Settings,
  TrendingUp,
  Zap,
} from 'lucide-react';

export type NavPage =
  | 'dashboard'
  | 'plugs'
  | 'device-detail'
  | 'forecast'
  | 'why-higher'
  | 'alerts'
  | 'setup';

export function NavRail({
  activePage,
  pinned,
  unreadAlertsCount,
  onNavigate,
  onOpenCommandPalette,
  onQuickAddPlug,
}: {
  activePage: NavPage;
  pinned: boolean;
  unreadAlertsCount: number;
  onNavigate: (page: NavPage) => void;
  onOpenCommandPalette: () => void;
  onQuickAddPlug: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const expanded = pinned || hovered;

  const railItems: Array<{
    id: NavPage;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number; style?: React.CSSProperties }>;
  }> = [
    { id: 'dashboard', label: 'Overview', icon: LayoutGrid },
    { id: 'plugs', label: 'Smart Plugs', icon: Plug },
    { id: 'forecast', label: 'Forecast', icon: TrendingUp },
    { id: 'why-higher', label: 'Why Higher', icon: HelpCircle },
    { id: 'setup', label: 'Settings', icon: Settings },
  ];

  const isNavActive = (id: NavPage) => {
    if (id === 'plugs' && activePage === 'device-detail') return true;
    return activePage === id;
  };

  return (
    <>
      {/* Desktop Floating Glass Rail (>= 900px) */}
      <aside
        aria-label="Primary navigation rail"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setHovered(false);
          }
        }}
        className={`hidden min-[900px]:flex fixed left-4 top-1/2 -translate-y-1/2 z-40 glass-l3 rounded-[26px] flex-col py-3 px-2.5 transition-[width,transform] duration-250 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${
          expanded ? 'w-[208px]' : 'w-[60px]'
        }`}
      >
        {/* Brand mark */}
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          aria-label="BillSight Overview"
          className={`flex items-center gap-3 h-10 rounded-[14px] cursor-pointer text-left transition-colors ${
            expanded ? 'w-full px-1.5 hover:bg-white/40 dark:hover:bg-white/[0.08]' : 'w-10 justify-center mx-auto'
          }`}
        >
          <span
            className="w-8 h-8 rounded-[11px] flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
              border: '1px solid var(--stroke)',
            }}
          >
            <Zap className="w-4 h-4" strokeWidth={1.75} />
          </span>
          {expanded && (
            <span className="text-[15px] font-medium tracking-tight text-[var(--text-1)] whitespace-nowrap">
              BillSight
            </span>
          )}
        </button>

        <div className="my-2.5 h-px bg-[var(--stroke-soft)] mx-1.5" aria-hidden="true" />

        {/* Nav destinations */}
        <nav className="space-y-1.5" aria-label="Workspace pages">
          {railItems.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                aria-label={item.label}
                title={expanded ? undefined : item.label}
                className={`h-10 rounded-[14px] flex items-center gap-3 text-[14px] font-medium transition-all duration-200 cursor-pointer whitespace-nowrap ${
                  expanded ? 'w-full px-2.5' : 'w-10 justify-center mx-auto'
                } ${
                  active
                    ? 'text-white'
                    : 'text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-white/50 dark:hover:bg-white/[0.08]'
                }`}
                style={
                  active
                    ? {
                        background: 'var(--accent)',
                        color: 'var(--accent-fg)',
                        boxShadow: '0 6px 18px -4px rgba(29, 100, 242, 0.45)',
                      }
                    : undefined
                }
              >
                <span className="w-5 h-5 flex items-center justify-center shrink-0">
                  <Icon className="w-[18px] h-[18px]" strokeWidth={1.65} />
                </span>
                {expanded && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="my-2.5 h-px bg-[var(--stroke-soft)] mx-1.5" aria-hidden="true" />

        {/* Bottom quick action: Command search */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Open command palette"
          title={expanded ? undefined : 'Search & Commands (⌘K)'}
          className={`h-10 rounded-[14px] flex items-center gap-3 text-[13px] text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-white/50 dark:hover:bg-white/[0.08] transition-colors cursor-pointer whitespace-nowrap ${
            expanded ? 'w-full px-2.5' : 'w-10 justify-center mx-auto'
          }`}
        >
          <span className="w-5 h-5 flex items-center justify-center shrink-0">
            <Search className="w-[17px] h-[17px]" strokeWidth={1.65} />
          </span>
          {expanded && (
            <span className="flex items-center justify-between flex-1">
              <span>Jump</span>
              <kbd className="text-[11px] text-[var(--text-3)] px-1.5 py-0.5 rounded bg-white/40 dark:bg-white/[0.08]">
                ⌘K
              </kbd>
            </span>
          )}
        </button>
      </aside>

      {/* Mobile Floating Bottom Glass Tab Bar (< 900px): 4 items + More */}
      <nav
        aria-label="Mobile navigation"
        className="min-[900px]:hidden fixed bottom-3 inset-x-3 z-40 glass-l3 rounded-full px-2 py-1.5 flex items-center justify-around"
      >
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className={`min-w-[54px] min-h-[44px] px-2 flex flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium cursor-pointer ${
            activePage === 'dashboard' ? 'text-[var(--accent)]' : 'text-[var(--text-2)]'
          }`}
        >
          <Home className="w-[18px] h-[18px]" strokeWidth={1.5} />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('plugs')}
          className={`min-w-[54px] min-h-[44px] px-2 flex flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium cursor-pointer ${
            activePage === 'plugs' || activePage === 'device-detail'
              ? 'text-[var(--accent)]'
              : 'text-[var(--text-2)]'
          }`}
        >
          <Plug className="w-[18px] h-[18px]" strokeWidth={1.5} />
          <span>Plugs</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('forecast')}
          className={`min-w-[54px] min-h-[44px] px-2 flex flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium cursor-pointer ${
            activePage === 'forecast' ? 'text-[var(--accent)]' : 'text-[var(--text-2)]'
          }`}
        >
          <TrendingUp className="w-[18px] h-[18px]" strokeWidth={1.5} />
          <span>Forecast</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('why-higher')}
          className={`min-w-[54px] min-h-[44px] px-2 flex flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium cursor-pointer ${
            activePage === 'why-higher' ? 'text-[var(--accent)]' : 'text-[var(--text-2)]'
          }`}
        >
          <HelpCircle className="w-[18px] h-[18px]" strokeWidth={1.5} />
          <span>Why</span>
        </button>

        <Popover.Root open={moreOpen} onOpenChange={setMoreOpen}>
          <Popover.Trigger asChild>
            <button
              type="button"
              aria-label="More navigation options"
              className="relative min-w-[54px] min-h-[44px] px-2 flex flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium text-[var(--text-2)] cursor-pointer"
            >
              <MoreHorizontal className="w-[18px] h-[18px]" strokeWidth={1.5} />
              <span>More</span>
              {unreadAlertsCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-3 w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: 'var(--warn)' }}
                />
              )}
            </button>
          </Popover.Trigger>

          <Popover.Portal>
            <Popover.Content
              side="top"
              align="end"
              sideOffset={12}
              className="z-50 w-56 glass-l3 rounded-[20px] p-2 text-[14px] text-[var(--text-1)]"
            >
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onNavigate('alerts');
                }}
                className="w-full min-h-[42px] px-3 rounded-[12px] flex items-center justify-between hover:bg-white/[0.08] cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Bell className="w-4 h-4" strokeWidth={1.5} />
                  <span>Alerts & Tips</span>
                </span>
                {unreadAlertsCount > 0 && (
                  <span className="text-[12px] tabular-nums" style={{ color: 'var(--warn)' }}>
                    {unreadAlertsCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onNavigate('setup');
                }}
                className="w-full min-h-[42px] px-3 rounded-[12px] flex items-center gap-2.5 hover:bg-white/[0.08] cursor-pointer"
              >
                <Settings className="w-4 h-4" strokeWidth={1.5} />
                <span>Home Setup</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onQuickAddPlug();
                }}
                className="w-full min-h-[42px] px-3 rounded-[12px] flex items-center gap-2.5 hover:bg-white/[0.08] cursor-pointer"
              >
                <Plus className="w-4 h-4" strokeWidth={1.5} />
                <span>Add Smart Plug</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenCommandPalette();
                }}
                className="w-full min-h-[42px] px-3 rounded-[12px] flex items-center gap-2.5 hover:bg-white/[0.08] cursor-pointer"
              >
                <Search className="w-4 h-4" strokeWidth={1.5} />
                <span>Command Palette</span>
              </button>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      </nav>
    </>
  );
}
