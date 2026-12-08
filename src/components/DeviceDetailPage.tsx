import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeft, Box, Clock, Image as ImageIcon, RotateCcw, ShieldAlert } from 'lucide-react';
import { AppStatePayload, DEVICE_CATEGORY_CATALOG, SmartPlugDevice } from '../lib/types';
import { calculateBill, estimateDeviceCostShare, formatIstTime } from '../lib/tariff';
import { canRetryCommand, evaluateDeviceToggleSafety } from '../lib/control';
import { apiFetch } from '../lib/api';
import { formatInr } from '../lib/format';
import { DeviceImageFrame, GlassPanel, PlugSwitch } from './GlassPanel';
import { Device3DViewer } from './Device3DViewer';

type TimeRangeTab = 'daily' | 'weekly' | 'monthly';
type VisualMode = '3d' | 'photo';

export function DeviceDetailPage({
  state,
  device,
  pendingPlugIds,
  onBack,
  onTogglePlug,
  onRetryCommand,
}: {
  state: AppStatePayload;
  device: SmartPlugDevice;
  pendingPlugIds: Set<string>;
  onBack: () => void;
  onTogglePlug: (device: SmartPlugDevice, simulateFailure?: boolean) => void;
  onRetryCommand: (plugId: string, cmdId: string) => void;
}) {
  const [range, setRange] = useState<TimeRangeTab>('daily');
  const [visualMode, setVisualMode] = useState<VisualMode>('3d');
  const [series, setSeries] = useState<{
    hourly: Array<{ label: string; watts: number; amps: number }>;
    daily: Array<{ label: string; kwh: number }>;
    monthly: Array<{ label: string; kwh: number }>;
  }>({ hourly: [], daily: [], monthly: [] });
  const [loadingSeries, setLoadingSeries] = useState(true);

  useEffect(() => {
    let active = true;
    setLoadingSeries(true);
    apiFetch(`/api/plugs/${device.id}/readings`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) {
          setSeries({
            hourly: data.hourly ?? [],
            daily: data.daily ?? [],
            monthly: data.monthly ?? [],
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingSeries(false);
      });
    return () => {
      active = false;
    };
  }, [device.id, device.lastUpdatedAt]);

  const safety = evaluateDeviceToggleSafety(device, device.isOn ? 'off' : 'on');
  const isPending = pendingPlugIds.has(device.id);
  const cycleBill = calculateBill(state.totals.cycleKwh, state.home.tariff);
  const estimatedCycleCost = estimateDeviceCostShare(
    device.cycleKwh,
    Math.max(0.1, state.totals.cycleKwh),
    cycleBill.energyCharge + cycleBill.taxAmount
  );

  const deviceCommands = state.commands.filter((c) => c.plugId === device.id).slice(0, 6);

  return (
    <motion.div
      initial={{ opacity: 0.94, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[38px] px-4 rounded-full glass-l2 text-[13px] font-medium text-[var(--text-1)] inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
          <span>Back</span>
        </button>

        <span className="text-[12px] font-medium text-[var(--text-2)]">
          {DEVICE_CATEGORY_CATALOG[device.category].label} · {device.room}
        </span>
      </div>

      {/* Hero Device Card */}
      <GlassPanel elevation="l1" className="p-6 sm:p-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left: 3D Interactive View or Photo */}
          <div className="lg:col-span-5 space-y-3">
            <div
              role="tablist"
              aria-label="Device visual mode"
              className="inline-flex items-center gap-1 p-1 rounded-full border border-[var(--stroke-soft)] bg-white/[0.05]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={visualMode === '3d'}
                onClick={() => setVisualMode('3d')}
                className={`min-h-[32px] px-3.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  visualMode === '3d' ? 'bg-white/[0.15] text-[var(--text-1)]' : 'text-[var(--text-2)]'
                }`}
              >
                <Box className="w-3.5 h-3.5 text-[var(--accent)]" strokeWidth={1.5} />
                <span>3D Model</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={visualMode === 'photo'}
                onClick={() => setVisualMode('photo')}
                className={`min-h-[32px] px-3.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  visualMode === 'photo' ? 'bg-white/[0.15] text-[var(--text-1)]' : 'text-[var(--text-2)]'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Thumbnail</span>
              </button>
            </div>

            {visualMode === '3d' ? (
              <Device3DViewer
                category={device.category}
                deviceName={device.name}
                isOn={device.isOn && device.connectionStatus === 'online'}
                watts={device.watts}
                fallbackImageUrl={device.imageUrl}
                heightClass="h-[240px] sm:h-[260px]"
                compact
              />
            ) : (
              <div className="h-[240px] sm:h-[260px] rounded-[20px] bg-white/[0.05] border border-[var(--stroke-soft)] flex items-center justify-center p-4">
                <DeviceImageFrame
                  src={device.imageUrl}
                  alt={device.name}
                  category={device.category}
                  isOn={device.isOn && device.connectionStatus === 'online'}
                  size="lg"
                />
              </div>
            )}
          </div>

          {/* Right: Device Status, Switch & Telemetry */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <h2 className="text-[24px] sm:text-[28px] font-medium text-[var(--text-1)]">
                  {device.name}
                </h2>
                <p className="mt-1 text-[13px] text-[var(--text-2)]">
                  <span
                    className="font-medium"
                    style={{
                      color:
                        device.connectionStatus === 'offline'
                          ? 'var(--warn)'
                          : device.isOn
                            ? 'var(--ok)'
                            : 'var(--text-2)',
                    }}
                  >
                    {device.connectionStatus === 'offline'
                      ? 'Offline'
                      : device.isOn
                        ? 'On'
                        : 'Off'}
                  </span>{' '}
                  · {formatIstTime(device.lastUpdatedAt)} IST · {device.ratedAmps}A / {device.plugMaxAmps}A
                </p>
              </div>

              <PlugSwitch
                checked={device.isOn}
                pending={isPending}
                disabled={!safety.allowed}
                disabledReason={safety.reason}
                label={`Power switch for ${device.name}`}
                onToggle={() => onTogglePlug(device)}
              />
            </div>

            {!device.loadCompatible && (
              <div
                className="rounded-[16px] px-3.5 py-2.5 flex items-start gap-2.5 text-[12px]"
                style={{ backgroundColor: 'var(--warn-soft)', color: 'var(--warn)' }}
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                <span>{safety.reason}</span>
              </div>
            )}

            <div className="pt-5 border-t border-[var(--stroke-soft)] grid grid-cols-2 sm:grid-cols-4 gap-4 items-start">
              <div>
                <span className="text-[12px] text-[var(--text-2)] block">Current</span>
                <span className="mt-1 block text-[19px] font-medium tabular-nums text-[var(--text-1)]">
                  {device.currentAmps !== null ? `${device.currentAmps.toFixed(2)} A` : 'Unavailable'}
                </span>
              </div>
              <div>
                <span className="text-[12px] text-[var(--text-2)] block">Power</span>
                <span className="mt-1 block text-[19px] font-medium tabular-nums text-[var(--text-1)]">
                  {device.watts !== null ? `${device.watts} W` : 'Unavailable'}
                </span>
              </div>
              <div>
                <span className="text-[12px] text-[var(--text-2)] block">Today</span>
                <span className="mt-1 block text-[19px] font-medium tabular-nums text-[var(--accent)]">
                  {device.todayKwh.toFixed(2)} kWh
                </span>
                <span className="block text-[11px] tabular-nums text-[var(--text-3)]">
                  Cycle {device.cycleKwh.toFixed(1)} kWh
                </span>
              </div>
              <div>
                <span className="text-[12px] text-[var(--text-2)] block">Est. Cost</span>
                <span className="mt-1 block text-[19px] font-medium tabular-nums text-[var(--text-1)]">
                  {formatInr(estimatedCycleCost)}
                </span>
                <span className="block text-[11px] text-[var(--text-3)]">Cycle est.</span>
              </div>
            </div>
          </div>
        </div>
      </GlassPanel>

      {/* Usage Graphs */}
      <GlassPanel elevation="l1" className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-[15px] font-medium text-[var(--text-1)]">Usage History</h3>

          <div
            role="tablist"
            aria-label="Chart timeframe"
            className="inline-flex items-center gap-1 p-1 rounded-full border border-[var(--stroke-soft)] bg-white/[0.05] self-start"
          >
            {(['daily', 'weekly', 'monthly'] as TimeRangeTab[]).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={range === tab}
                onClick={() => setRange(tab)}
                className={`min-h-[32px] px-4 rounded-full text-[12px] font-medium capitalize transition-colors cursor-pointer ${
                  range === tab ? 'bg-white/[0.15] text-[var(--text-1)]' : 'text-[var(--text-2)]'
                }`}
              >
                {tab === 'daily' ? '24h' : tab === 'weekly' ? '7d' : '30d'}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 h-[250px] w-full">
          {loadingSeries ? (
            <div className="h-full w-full glass-skeleton" />
          ) : range === 'daily' ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series.hourly}>
                <defs>
                  <linearGradient id="wattsGradQuiet" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="var(--accent)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} unit="W" width={48} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value) => [`${value ?? 0} W`, 'Power']}
                  contentStyle={{
                    borderRadius: '14px',
                    border: '1px solid var(--stroke)',
                    backgroundColor: 'var(--glass-solid)',
                    color: 'var(--text-1)',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="watts"
                  stroke="var(--accent)"
                  strokeWidth={2}
                  fill="url(#wattsGradQuiet)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={range === 'weekly' ? series.daily : series.monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} unit=" kWh" width={54} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value) => [`${value ?? 0} kWh`, 'Energy']}
                  contentStyle={{
                    borderRadius: '14px',
                    border: '1px solid var(--stroke)',
                    backgroundColor: 'var(--glass-solid)',
                    color: 'var(--text-1)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="kwh" fill="var(--accent)" radius={[8, 8, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </GlassPanel>

      {/* Command History */}
      <GlassPanel elevation="l1" className="p-6">
        <h3 className="text-[15px] font-medium text-[var(--text-1)] flex items-center gap-2">
          <Clock className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
          <span>Command History</span>
        </h3>

        <div className="mt-4 divide-y divide-[var(--stroke-soft)]">
          {deviceCommands.length === 0 ? (
            <p className="py-4 text-[13px] text-[var(--text-2)]">No commands sent yet.</p>
          ) : (
            deviceCommands.map((cmd) => {
              const retryable = canRetryCommand(cmd);
              return (
                <div key={cmd.id} className="py-3 flex items-center justify-between gap-3 text-[13px]">
                  <div>
                    <p className="font-medium text-[var(--text-1)]">
                      Switch {cmd.targetState.toUpperCase()} ·{' '}
                      <span
                        style={{
                          color:
                            cmd.status === 'confirmed'
                              ? 'var(--ok)'
                              : cmd.status === 'failed' || cmd.status === 'expired'
                                ? 'var(--warn)'
                                : 'var(--accent)',
                        }}
                      >
                        {cmd.status}
                      </span>
                    </p>
                    <p className="text-[12px] text-[var(--text-2)] tabular-nums">
                      {formatIstTime(cmd.createdAt)} IST
                      {cmd.retryCount > 0 ? ` · Retries: ${cmd.retryCount}` : ''}
                      {cmd.errorMessage ? ` · ${cmd.errorMessage}` : ''}
                    </p>
                  </div>

                  {retryable && (
                    <button
                      type="button"
                      onClick={() => onRetryCommand(device.id, cmd.id)}
                      className="min-h-[36px] px-4 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                    >
                      <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>Retry</span>
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </GlassPanel>
    </motion.div>
  );
}
