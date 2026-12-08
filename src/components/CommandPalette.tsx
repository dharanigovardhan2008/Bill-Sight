import React, { useEffect, useState } from 'react';
import { Command } from 'cmdk';
import {
  Bell,
  Box,
  HelpCircle,
  LayoutGrid,
  Moon,
  Plug,
  Plus,
  Search,
  Settings,
  Sun,
  TrendingUp,
} from 'lucide-react';
import { SmartPlugDevice } from '../lib/types';
import { NavPage } from './NavRail';

export function CommandPalette({
  open,
  onOpenChange,
  devices,
  theme,
  onToggleTheme,
  onNavigate,
  onOpenDevice,
  onInspect3D,
  onQuickAddPlug,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  devices: SmartPlugDevice[];
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onNavigate: (page: NavPage) => void;
  onOpenDevice: (plugId: string) => void;
  onInspect3D: (plugId: string) => void;
  onQuickAddPlug: () => void;
}) {
  const [search, setSearch] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      } else if (open && e.key === 'Escape') {
        e.preventDefault();
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) setSearch('');
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-black/50 backdrop-blur-sm"
      onClick={() => onOpenChange(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg glass-l3 rounded-[24px] overflow-hidden"
      >
        <Command
          label="Jump to pages and smart plugs"
          className="text-[var(--text-1)]"
        >
          <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--stroke-soft)]">
            <Search className="w-4 h-4 text-[var(--text-3)] shrink-0" strokeWidth={1.5} />
            <Command.Input
              autoFocus
              value={search}
              onValueChange={setSearch}
              placeholder="Jump to a page, room, or smart plug..."
              className="w-full bg-transparent text-[14px] text-[var(--text-1)] placeholder:text-[var(--text-3)] outline-none"
            />
            <kbd className="text-[11px] text-[var(--text-3)] px-2 py-0.5 rounded-full border border-[var(--stroke-soft)]">
              ESC
            </kbd>
          </div>

          <Command.List className="max-h-[340px] overflow-y-auto p-2 space-y-2">
            <Command.Empty className="py-8 text-center text-[13px] text-[var(--text-2)]">
              No matching pages or smart plugs.
            </Command.Empty>

            <Command.Group
              heading="Pages"
              className="text-[11px] uppercase tracking-[0.06em] text-[var(--text-3)] px-2 py-1"
            >
              {(
                [
                  { id: 'dashboard', label: 'Overview Dashboard', icon: LayoutGrid },
                  { id: 'plugs', label: 'Manage Smart Plugs', icon: Plug },
                  { id: 'forecast', label: 'Month-End Forecast', icon: TrendingUp },
                  { id: 'why-higher', label: 'Why Is My Bill Higher?', icon: HelpCircle },
                  { id: 'alerts', label: 'Alerts & Saving Tips', icon: Bell },
                  { id: 'setup', label: 'Home Setup & Tariff', icon: Settings },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <Command.Item
                    key={item.id}
                    value={item.label}
                    onSelect={() => {
                      onNavigate(item.id);
                      onOpenChange(false);
                    }}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-[12px] text-[14px] font-normal text-[var(--text-1)] cursor-pointer aria-selected:bg-white/10"
                  >
                    <Icon className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
                    <span>{item.label}</span>
                  </Command.Item>
                );
              })}
            </Command.Group>

            <Command.Group
              heading="Smart Plugs"
              className="text-[11px] uppercase tracking-[0.06em] text-[var(--text-3)] px-2 py-1"
            >
              {devices.map((dev) => (
                <Command.Item
                  key={dev.id}
                  value={`${dev.name} ${dev.room}`}
                  onSelect={() => {
                    onOpenDevice(dev.id);
                    onOpenChange(false);
                  }}
                  className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-[12px] text-[14px] font-normal text-[var(--text-1)] cursor-pointer aria-selected:bg-white/10"
                >
                  <div className="min-w-0">
                    <p className="truncate">{dev.name}</p>
                    <p className="text-[12px] text-[var(--text-3)]">{dev.room}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[12px] tabular-nums text-[var(--text-2)]">
                      {dev.isOn && dev.watts !== null ? `${dev.watts} W` : 'Off'}
                    </span>
                    <button
                      type="button"
                      aria-label={`Inspect ${dev.name} 3D model`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onInspect3D(dev.id);
                        onOpenChange(false);
                      }}
                      className="p-1.5 rounded-full hover:bg-white/10 text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
                    >
                      <Box className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </button>
                  </div>
                </Command.Item>
              ))}
            </Command.Group>

            <Command.Group
              heading="Quick Actions"
              className="text-[11px] uppercase tracking-[0.06em] text-[var(--text-3)] px-2 py-1"
            >
              <Command.Item
                value="Add new smart plug"
                onSelect={() => {
                  onQuickAddPlug();
                  onOpenChange(false);
                }}
                className="flex items-center gap-3 px-3 py-2.5 rounded-[12px] text-[14px] text-[var(--text-1)] cursor-pointer aria-selected:bg-white/10"
              >
                <Plus className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
                <span>Add Smart Plug</span>
              </Command.Item>

              <Command.Item
                value={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
                onSelect={() => {
                  onToggleTheme();
                  onOpenChange(false);
                }}
                className="flex items-center gap-3 px-3 py-2.5 rounded-[12px] text-[14px] text-[var(--text-1)] cursor-pointer aria-selected:bg-white/10"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-[var(--warn)]" strokeWidth={1.5} />
                ) : (
                  <Moon className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
                )}
                <span>Switch to {theme === 'dark' ? 'Light' : 'Dark'} Theme</span>
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
