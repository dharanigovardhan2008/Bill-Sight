import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, ChevronDown, ChevronRight, Plus, Zap } from 'lucide-react';
import { AppStatePayload, SmartPlugDevice } from '../lib/types';
import { calculateBill } from '../lib/tariff';
import {
  buildLivePowerSparkline,
  computeLiveShareSegments,
  formatInr,
  PlugSortBy,
  sortAndFilterPlugs,
} from '../lib/format';
import { AnimatedInr, AnimatedNumber, GlassPanel, StatTile } from './GlassPanel';
import { ForecastChart } from './ForecastChart';
import { PlugCard } from './PlugCard';
import { RoomFilter } from './RoomFilter';
import { NavPage } from './NavRail';

const SHARE_BAR_COLORS = [
  '#1d64f2',
  '#38bdf8',
  '#10b981',
  '#f59e0b',
  '#64748b',
];

function LiveSparkline({ points, watts }: { points: number[]; watts: number }) {
  const path = useMemo(() => {
    if (points.length < 2) return '';
    const min = Math.min(...points) * 0.92;
    const max = Math.max(...points, min + 10);
    const w = 220;
    const h = 44;
    return points
      .map((v, i) => {
        const x = (i / (points.length - 1)) * w;
        const y = h - ((v - min) / (max - min)) * (h - 6) - 3;
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [points]);

  return (
    <figure className="mt-4" aria-label={`60-minute live power trend ending at ${watts} watts`}>
      <svg
        viewBox="0 0 220 44"
        className="w-full h-[44px] overflow-visible"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d={path}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div className="mt-1 flex items-center justify-between text-[11px] uppercase tracking-[0.06em] text-[var(--text-3)]">
        <span>60m ago</span>
        <span>Now</span>
      </div>
    </figure>
  );
}

export function DashboardPage({
  state,
  pendingPlugIds,
  onTogglePlug,
  onOpenDevice,
  onInspect3D,
  onNavigate,
  onAddPlug,
}: {
  state: AppStatePayload;
  pendingPlugIds: Set<string>;
  onTogglePlug: (device: SmartPlugDevice) => void;
  onOpenDevice: (plugId: string) => void;
  onInspect3D: (plugId: string) => void;
  onNavigate: (page: NavPage) => void;
  onAddPlug: () => void;
}) {
  const [roomFilter, setRoomFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<PlugSortBy>('power');
  const [searchQuery, setSearchQuery] = useState('');
  const [groupByRoom, setGroupByRoom] = useState(false);
  const [collapsedRooms, setCollapsedRooms] = useState<Set<string>>(new Set());

  const rooms = useMemo(() => {
    const set = new Set<string>(state.devices.map((d) => d.room));
    return ['All', ...Array.from(set)];
  }, [state.devices]);

  const displayedDevices = useMemo(
    () =>
      sortAndFilterPlugs(state.devices, {
        room: roomFilter,
        search: searchQuery,
        sortBy,
      }),
    [state.devices, roomFilter, searchQuery, sortBy]
  );

  const groupedDevices = useMemo(() => {
    if (!groupByRoom) return [];
    const groups = new Map<string, SmartPlugDevice[]>();
    for (const dev of displayedDevices) {
      const list = groups.get(dev.room) ?? [];
      list.push(dev);
      groups.set(dev.room, list);
    }
    return Array.from(groups.entries());
  }, [groupByRoom, displayedDevices]);

  const cycleBill = useMemo(
    () => calculateBill(state.totals.cycleKwh, state.home.tariff),
    [state.totals.cycleKwh, state.home.tariff]
  );
  const effectiveRate = cycleBill.effectiveRatePerKwh || 7.2;

  const predictedCost = Math.round(state.forecast.predictedTotalCost);
  const budget = Math.round(state.home.monthlyBudget);
  const overBudget = predictedCost > budget;
  const budgetDelta = Math.abs(predictedCost - budget);

  const liveShareSegments = useMemo(
    () => computeLiveShareSegments(state.devices, 4),
    [state.devices]
  );
  const liveSparkPoints = useMemo(
    () => buildLivePowerSparkline(state.totals.totalWatts),
    [state.totals.totalWatts]
  );

  // Subtle breathing ambient intensity tied to current load (0..1)
  const loadIntensity = Math.min(1, state.totals.totalWatts / 2400);

  const toggleRoomCollapse = (roomName: string) => {
    setCollapsedRooms((prev) => {
      const next = new Set(prev);
      if (next.has(roomName)) next.delete(roomName);
      else next.add(roomName);
      return next;
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0.94, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
      className="space-y-6"
    >
      {/* 1) HERO FORECAST (~60%) + 2) LIVE PANEL (~40%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* HERO: Month-end forecast */}
        <GlassPanel
          elevation="l1"
          className="lg:col-span-7 p-6 sm:p-7 flex flex-col justify-between"
        >
          <div>
            <p className="text-[11px] uppercase tracking-[0.06em] text-[var(--text-2)]">
              Month-end forecast
            </p>

            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-3">
              <div className="text-[44px] sm:text-[56px] leading-none font-medium tracking-[-0.03em] text-[var(--text-1)]">
                <AnimatedInr value={predictedCost} />
              </div>

              <p
                className="text-[14px] font-medium tabular-nums"
                style={{ color: overBudget ? 'var(--warn)' : 'var(--ok)' }}
              >
                {overBudget
                  ? `${formatInr(budgetDelta)} over your ${formatInr(budget)} budget`
                  : `${formatInr(budgetDelta)} under your ${formatInr(budget)} budget`}
              </p>
            </div>

            <p className="mt-2 text-[13px] text-[var(--text-2)] tabular-nums">
              Expected range {formatInr(state.forecast.predictedLowCost)}–
              {formatInr(state.forecast.predictedHighCost)} ·{' '}
              {Math.round(state.forecast.predictedTotalKwh)} kWh projected
            </p>

            <ForecastChart
              forecast={state.forecast}
              monthlyBudget={state.home.monthlyBudget}
            />
          </div>

          {/* One primary CTA + two quiet text links */}
          <div className="mt-5 pt-4 border-t border-[var(--stroke-soft)] flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => onNavigate('why-higher')}
              className="min-h-[40px] px-5 rounded-full text-[14px] font-medium inline-flex items-center gap-2 cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              <span>Why is it higher?</span>
              <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('forecast')}
              className="text-[14px] text-[var(--text-2)] hover:text-[var(--text-1)] transition-colors cursor-pointer whitespace-nowrap"
            >
              View forecast
            </button>

            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="text-[14px] text-[var(--text-2)] hover:text-[var(--text-1)] transition-colors cursor-pointer whitespace-nowrap"
            >
              Saving tips ({state.tips.length})
            </button>
          </div>
        </GlassPanel>

        {/* LIVE PANEL (~40%) */}
        <GlassPanel
          elevation="l1"
          className="lg:col-span-5 p-6 sm:p-7 flex flex-col justify-between"
          style={{
            boxShadow: `var(--shadow-l1), inset 1px 1px 0 0 var(--stroke), inset 0 1px 0 0 var(--specular), 0 0 ${Math.round(
              24 + loadIntensity * 32
            )}px -16px rgba(110, 168, 255, ${(0.08 + loadIntensity * 0.22).toFixed(2)})`,
          }}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] uppercase tracking-[0.06em] text-[var(--text-2)]">
                Live power
              </p>
              <span className="text-[12px] text-[var(--text-2)] tabular-nums">
                {state.totals.activeDevicesCount} of {state.devices.length} plugs on
              </span>
            </div>

            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-[44px] sm:text-[52px] leading-none font-medium tracking-[-0.03em] text-[var(--text-1)]">
                <AnimatedNumber value={state.totals.totalWatts} />
              </span>
              <span className="text-[18px] text-[var(--text-2)]">W</span>
            </div>

            <LiveSparkline points={liveSparkPoints} watts={state.totals.totalWatts} />

            {/* Segmented plug activity indicator */}
            {state.devices.length > 0 ? (
              <div
                className="mt-4 flex items-center gap-1.5"
                aria-label={`${state.totals.activeDevicesCount} of ${state.devices.length} plugs active`}
              >
                {state.devices.map((d) => {
                  const isOn = d.isOn && d.connectionStatus === 'online';
                  return (
                    <span
                      key={d.id}
                      title={`${d.name}: ${isOn ? `${d.watts ?? 0} W` : 'Off'}`}
                      className="h-1.5 flex-1 rounded-full transition-colors duration-300"
                      style={{
                        backgroundColor: isOn ? 'var(--accent)' : 'var(--stroke-soft)',
                        opacity: isOn ? 0.9 : 0.65,
                      }}
                    />
                  );
                })}
              </div>
            ) : (
              <div className="mt-4 h-1.5 w-full rounded-full bg-white/[0.08]" aria-hidden="true" />
            )}
          </div>

          {/* Two compact stats in one row */}
          <div className="mt-5 pt-4 border-t border-[var(--stroke-soft)] grid grid-cols-2 gap-3">
            <StatTile
              label="Today"
              value={
                <span>
                  <AnimatedNumber value={state.totals.todayKwh} decimals={2} />
                  <span className="text-[13px] font-normal text-[var(--text-2)] ml-1">kWh</span>
                </span>
              }
            />
            <StatTile
              label="Cycle to date"
              value={<AnimatedInr value={Math.round(state.totals.cycleCost)} />}
              subValue={`${state.totals.cycleKwh.toFixed(1)} kWh`}
            />
          </div>
        </GlassPanel>
      </div>

      {/* 3) TOP CONSUMERS STRIP: Horizontal stacked share + clean breakdown grid */}
      <GlassPanel elevation="l1" className="px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2 className="text-[16px] font-medium text-[var(--text-1)]">Live power share</h2>
            <span className="text-[13px] text-[var(--text-2)] tabular-nums">
              {state.totals.totalWatts.toLocaleString('en-IN')} W across {state.totals.activeDevicesCount} active plugs
            </span>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('why-higher')}
            className="text-[13px] font-medium text-[var(--accent)] hover:opacity-80 transition-opacity cursor-pointer"
          >
            Cycle breakdown →
          </button>
        </div>

        {liveShareSegments.length === 0 ? (
          <p className="mt-3 text-[13px] text-[var(--text-2)]">
            {state.devices.length === 0
              ? 'No smart plugs added yet. Add a plug below to see live power distribution.'
              : 'All monitored smart plugs are currently on standby (0 W).'}
          </p>
        ) : (
          <>
            <div
              className="mt-4 h-3.5 w-full p-[2px] rounded-full overflow-hidden flex gap-1 bg-slate-900/[0.07] dark:bg-white/[0.08] border border-[var(--stroke-soft)]"
              role="img"
              aria-label={liveShareSegments
                .map((s) => `${s.name} ${s.pct}%`)
                .join(', ')}
            >
              {liveShareSegments.map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  title={`${seg.name}: ${seg.watts} W (${seg.pct}%)`}
                  onClick={() => {
                    if (seg.id !== 'other_active') onOpenDevice(seg.id);
                  }}
                  style={{
                    width: `${Math.max(3, seg.pct)}%`,
                    backgroundColor: SHARE_BAR_COLORS[seg.toneIndex % SHARE_BAR_COLORS.length],
                  }}
                  className="h-full rounded-full transition-all duration-300 hover:brightness-110 cursor-pointer"
                />
              ))}
            </div>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {liveShareSegments.map((seg) => {
                const segColor = SHARE_BAR_COLORS[seg.toneIndex % SHARE_BAR_COLORS.length];
                return (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => {
                      if (seg.id !== 'other_active') {
                        onOpenDevice(seg.id);
                      } else {
                        onNavigate('plugs');
                      }
                    }}
                    className="group px-3.5 py-2.5 rounded-[14px] bg-white/45 dark:bg-white/[0.05] hover:bg-white/75 dark:hover:bg-white/[0.10] border border-[var(--stroke-soft)] transition-all text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: segColor }}
                      />
                      <span className="text-[12px] text-[var(--text-2)] group-hover:text-[var(--text-1)] truncate transition-colors">
                        {seg.name}
                      </span>
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-2 tabular-nums">
                      <span className="text-[16px] font-medium text-[var(--text-1)]">
                        {seg.pct}%
                      </span>
                      <span className="text-[12px] text-[var(--text-3)]">
                        {seg.watts.toLocaleString('en-IN')} W
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </GlassPanel>

      {/* 4) SMART PLUGS GRID */}
      <section aria-labelledby="smart-plugs-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="smart-plugs-heading" className="text-[20px] font-medium text-[var(--text-1)]">
            Smart plugs
          </h2>
          <span className="text-[13px] text-[var(--text-2)] tabular-nums">
            {state.devices.length === 0
              ? '0 devices configured'
              : `${displayedDevices.length} of ${state.devices.length} shown · click appliance tile for 3D`}
          </span>
        </div>

        {state.devices.length > 0 && (
          <RoomFilter
            rooms={rooms}
            selectedRoom={roomFilter}
            onSelectRoom={setRoomFilter}
            sortBy={sortBy}
            onChangeSort={setSortBy}
            searchQuery={searchQuery}
            onChangeSearch={setSearchQuery}
            groupByRoom={groupByRoom}
            onToggleGroupByRoom={() => setGroupByRoom((v) => !v)}
          />
        )}

        {state.devices.length === 0 ? (
          <GlassPanel elevation="l1" className="p-10 text-center">
            <Zap className="w-6 h-6 text-[var(--accent)] mx-auto" strokeWidth={1.5} />
            <p className="mt-2.5 text-[16px] font-medium text-[var(--text-1)]">
              No smart plugs added yet
            </p>
            <p className="mt-1 text-[13px] text-[var(--text-2)] max-w-md mx-auto">
              Add your smart plugs and appliances to track live wattage, cycle bills, and room-by-room forecasts.
            </p>
            <button
              type="button"
              onClick={onAddPlug}
              className="mt-5 min-h-[42px] px-5 rounded-full text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer transition-opacity hover:opacity-90"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              <Plus className="w-4 h-4" strokeWidth={1.75} />
              <span>Add Smart Plug</span>
            </button>
          </GlassPanel>
        ) : displayedDevices.length === 0 ? (
          <GlassPanel elevation="l1" className="p-10 text-center">
            <Zap className="w-6 h-6 text-[var(--text-3)] mx-auto" strokeWidth={1.5} />
            <p className="mt-2.5 text-[15px] font-medium text-[var(--text-1)]">
              No smart plugs match your filter
            </p>
            <p className="mt-1 text-[13px] text-[var(--text-2)]">
              Clear the room or search filter to see all monitored outlets.
            </p>
            <button
              type="button"
              onClick={() => {
                setRoomFilter('All');
                setSearchQuery('');
              }}
              className="mt-4 min-h-[40px] px-5 rounded-full text-[13px] font-medium cursor-pointer"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              Reset filters
            </button>
          </GlassPanel>
        ) : groupByRoom ? (
          <div className="space-y-5">
            {groupedDevices.map(([roomName, list]) => {
              const collapsed = collapsedRooms.has(roomName);
              const roomWatts = list.reduce((s, d) => s + (d.isOn && d.watts ? d.watts : 0), 0);
              return (
                <div key={roomName} className="space-y-3">
                  <button
                    type="button"
                    aria-expanded={!collapsed}
                    onClick={() => toggleRoomCollapse(roomName)}
                    className="flex items-center gap-2 text-[14px] font-medium text-[var(--text-1)] hover:text-[var(--accent)] cursor-pointer"
                  >
                    {collapsed ? (
                      <ChevronRight className="w-4 h-4 text-[var(--text-3)]" strokeWidth={1.5} />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[var(--text-3)]" strokeWidth={1.5} />
                    )}
                    <span>{roomName}</span>
                    <span className="text-[12px] text-[var(--text-3)] tabular-nums">
                      ({list.length}) · {roomWatts.toLocaleString('en-IN')} W
                    </span>
                  </button>

                  {!collapsed && (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {list.map((device) => (
                        <PlugCard
                          key={device.id}
                          device={device}
                          pending={pendingPlugIds.has(device.id)}
                          effectiveRate={effectiveRate}
                          onTogglePlug={onTogglePlug}
                          onOpenDevice={onOpenDevice}
                          onInspect3D={onInspect3D}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {displayedDevices.map((device) => (
              <PlugCard
                key={device.id}
                device={device}
                pending={pendingPlugIds.has(device.id)}
                effectiveRate={effectiveRate}
                onTogglePlug={onTogglePlug}
                onOpenDevice={onOpenDevice}
                onInspect3D={onInspect3D}
              />
            ))}
          </div>
        )}
      </section>
    </motion.div>
  );
}
