import React, { useMemo } from 'react';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { Lock } from 'lucide-react';
import { SmartPlugDevice } from '../lib/types';
import { evaluateDeviceToggleSafety } from '../lib/control';
import { buildDeviceMiniSparkline, formatInr } from '../lib/format';
import { DeviceImageFrame, GlassPanel } from './GlassPanel';

function MiniSparkline({ points, active }: { points: number[]; active: boolean }) {
  const path = useMemo(() => {
    if (points.length < 2) return '';
    const min = Math.min(...points);
    const max = Math.max(...points, min + 1);
    const w = 84;
    const h = 24;
    return points
      .map((val, i) => {
        const x = (i / (points.length - 1)) * w;
        const y = h - ((val - min) / (max - min)) * (h - 4) - 2;
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [points]);

  return (
    <svg
      width="84"
      height="24"
      viewBox="0 0 84 24"
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <path
        d={path}
        fill="none"
        stroke={active ? 'var(--accent)' : 'var(--text-3)'}
        strokeOpacity={active ? 0.85 : 0.45}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PlugCard({
  device,
  pending,
  effectiveRate,
  onTogglePlug,
  onOpenDevice,
  onInspect3D,
}: {
  device: SmartPlugDevice;
  pending: boolean;
  effectiveRate: number;
  onTogglePlug: (device: SmartPlugDevice) => void;
  onOpenDevice: (plugId: string) => void;
  onInspect3D: (plugId: string) => void;
}) {
  const safety = evaluateDeviceToggleSafety(device, device.isOn ? 'off' : 'on');
  const isLiveOn = device.isOn && device.connectionStatus === 'online';
  const isHeavy = (device.watts ?? 0) >= 1000 || device.ratedAmps >= 8;
  const todayEstInr = Math.round(device.todayKwh * effectiveRate);
  const sparkPoints = useMemo(() => buildDeviceMiniSparkline(device), [device]);

  // Subtle ambient load glow scaled gently by power draw
  const glowRatio = isLiveOn && device.watts ? Math.min(1, device.watts / 1600) : 0;
  const glowStyle: React.CSSProperties | undefined =
    glowRatio > 0.04
      ? {
          boxShadow: `var(--shadow-l2), inset 1px 1px 0 0 var(--stroke), inset 0 1px 0 0 var(--specular), 0 0 ${Math.round(
            18 + glowRatio * 24
          )}px -10px rgba(110, 168, 255, ${(0.12 + glowRatio * 0.22).toFixed(2)})`,
        }
      : undefined;

  return (
    <GlassPanel
      elevation="l2"
      interactive
      style={glowStyle}
      className={`group p-5 flex flex-col justify-between gap-4 ${
        !isLiveOn ? 'opacity-72 hover:opacity-95' : ''
      }`}
    >
      {/* Top row: 3D thumbnail tile + full 2-line name + compact 44x26 Radix switch */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onInspect3D(device.id)}
            aria-label={`Inspect ${device.name} in 3D`}
            title="View interactive 3D appliance"
            className="cursor-pointer rounded-[18px] transition-transform duration-200 hover:scale-[1.04] shrink-0"
          >
            <DeviceImageFrame
              src={device.imageUrl}
              alt={device.name}
              category={device.category}
              isOn={isLiveOn}
              size="md"
            />
          </button>

          <button
            type="button"
            onClick={() => onOpenDevice(device.id)}
            className="min-w-0 text-left cursor-pointer"
          >
            <h3 className="text-[15px] font-medium leading-snug text-[var(--text-1)] group-hover:text-[var(--accent)] transition-colors line-clamp-2">
              {device.name}
            </h3>
            <div className="mt-1 flex items-center gap-1.5 text-[12px] text-[var(--text-2)]">
              <span>{device.room}</span>
              {isHeavy && (
                <>
                  <span aria-hidden="true">·</span>
                  <span style={{ color: 'var(--warn)' }}>Heavy</span>
                </>
              )}
              {!device.loadCompatible && (
                <>
                  <span aria-hidden="true">·</span>
                  <span style={{ color: 'var(--warn)' }}>Locked</span>
                </>
              )}
              {device.connectionStatus === 'offline' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span style={{ color: 'var(--danger)' }}>Offline</span>
                </>
              )}
            </div>
          </button>
        </div>

        <SwitchPrimitive.Root
          checked={device.isOn}
          disabled={!safety.allowed || pending}
          aria-label={`Toggle ${device.name}`}
          title={!safety.allowed ? safety.reason : `Toggle ${device.name}`}
          onCheckedChange={() => onTogglePlug(device)}
          className="relative inline-flex h-[26px] w-[44px] shrink-0 cursor-pointer items-center rounded-full p-[3px] transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-55"
          style={{
            backgroundColor: !safety.allowed
              ? 'rgba(148, 163, 184, 0.34)'
              : device.isOn
                ? 'var(--accent)'
                : 'rgba(148, 163, 184, 0.32)',
            border: '1px solid var(--stroke-soft)',
          }}
        >
          <SwitchPrimitive.Thumb
            className={`pointer-events-none flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-sm transition-transform duration-200 ${
              device.isOn ? 'translate-x-[18px]' : 'translate-x-0'
            }`}
          >
            {!safety.allowed ? (
              <Lock className="w-2.5 h-2.5 text-slate-600" />
            ) : pending ? (
              <span className="w-2.5 h-2.5 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin" />
            ) : null}
          </SwitchPrimitive.Thumb>
        </SwitchPrimitive.Root>
      </div>

      {/* Middle row: Hero Live Watts + 24h Sparkline */}
      <button
        type="button"
        onClick={() => onOpenDevice(device.id)}
        className="flex items-end justify-between gap-3 text-left cursor-pointer"
      >
        <div>
          <p className="text-[28px] leading-none font-medium tabular-nums tracking-tight text-[var(--text-1)]">
            {device.connectionStatus === 'offline'
              ? '—'
              : isLiveOn && device.watts !== null
                ? `${device.watts.toLocaleString('en-IN')}`
                : '0'}
            <span className="text-[14px] font-normal text-[var(--text-2)] ml-1">W</span>
          </p>
        </div>

        <MiniSparkline points={sparkPoints} active={isLiveOn} />
      </button>

      {/* Footer row: Today kWh + ₹ cost; Current (A) smoothly revealed on hover/focus */}
      <div className="pt-3 border-t border-[var(--stroke-soft)] flex items-center justify-between gap-2 text-[12px] text-[var(--text-2)] tabular-nums">
        <span>
          Today {device.todayKwh.toFixed(2)} kWh · {formatInr(todayEstInr)}
        </span>
        <span className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-200 text-[var(--text-3)]">
          {device.currentAmps !== null ? `${device.currentAmps.toFixed(2)} A` : '—'}
        </span>
      </div>
    </GlassPanel>
  );
}
