import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { AlertTriangle, CheckCircle2, Info, Lock, Plug, X } from 'lucide-react';
import { DeviceCategory } from '../lib/types';
import { getDevice3DThumbnailUrl } from '../lib/device3dThumbnails';

export function BrandLogo({
  size = 'md',
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const boxClass =
    size === 'sm'
      ? 'w-9 h-9 rounded-[11px] p-1'
      : size === 'lg'
        ? 'w-12 h-12 rounded-[14px] p-1.5'
        : 'w-10 h-10 rounded-[12px] p-1';

  return (
    <span
      className={`${boxClass} bg-white flex items-center justify-center shrink-0 overflow-hidden border border-black/[0.08] dark:border-white/25 shadow-[0_4px_14px_rgba(12,24,56,0.14)] ${className}`}
    >
      <img
        src="/assets/aistudio/image_b84c0f58.png"
        alt="BillSight logo"
        className="w-full h-full object-contain select-none"
      />
    </span>
  );
}

export function PlugSwitch({
  checked,
  pending = false,
  disabled = false,
  disabledReason,
  label,
  onToggle,
}: {
  checked: boolean;
  pending?: boolean;
  disabled?: boolean;
  disabledReason?: string;
  label: string;
  onToggle: () => void;
}) {
  return (
    <SwitchPrimitive.Root
      checked={checked}
      disabled={disabled || pending}
      aria-label={label}
      title={disabled ? disabledReason : label}
      onCheckedChange={() => onToggle()}
      className="relative inline-flex h-[26px] w-[44px] shrink-0 cursor-pointer items-center rounded-full p-[3px] transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-55"
      style={{
        backgroundColor: disabled
          ? 'var(--glass-1)'
          : checked
            ? 'var(--accent)'
            : 'rgba(148, 163, 184, 0.28)',
        border: '1px solid var(--stroke-soft)',
      }}
    >
      <SwitchPrimitive.Thumb
        className={`pointer-events-none flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-[18px]' : 'translate-x-0'
        }`}
      >
        {disabled ? (
          <Lock className="w-2.5 h-2.5 text-slate-600" />
        ) : pending ? (
          <span className="w-2.5 h-2.5 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin" />
        ) : null}
      </SwitchPrimitive.Thumb>
    </SwitchPrimitive.Root>
  );
}

export function GlassPanel({
  children,
  elevation = 'l1',
  interactive = false,
  className = '',
  style,
}: {
  children: React.ReactNode;
  elevation?: 'l1' | 'l2' | 'l3';
  interactive?: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [spot, setSpot] = useState<{ x: number; y: number; active: boolean }>({
    x: 50,
    y: 0,
    active: false,
  });

  const baseClass =
    elevation === 'l1'
      ? 'glass-l1 rounded-[28px]'
      : elevation === 'l2'
        ? 'glass-l2 rounded-[20px]'
        : 'glass-l3 rounded-[22px]';

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!interactive || !ref.current) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const rect = ref.current.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / Math.max(1, rect.width)) * 100);
    const y = Math.round(((e.clientY - rect.top) / Math.max(1, rect.height)) * 100);
    setSpot({ x, y, active: true });
  };

  return (
    <div
      ref={ref}
      onMouseMove={interactive ? handleMouseMove : undefined}
      onMouseLeave={interactive ? () => setSpot((s) => ({ ...s, active: false })) : undefined}
      style={style}
      className={`${baseClass} ${
        interactive ? 'hover:-translate-y-0.5' : ''
      } ${className}`}
    >
      {interactive && spot.active && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300"
          style={{
            background: `radial-gradient(240px circle at ${spot.x}% ${spot.y}%, rgba(255,255,255,0.12), transparent 65%)`,
          }}
        />
      )}
      {children}
    </div>
  );
}

export function AnimatedNumber({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
}: {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplay(value);
      return;
    }

    const start = display;
    const diff = value - start;
    if (Math.abs(diff) < 0.001) {
      setDisplay(value);
      return;
    }
    const durationMs = 320;
    const startTime = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(start + diff * eased);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplay(value);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  const formatted = display.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/**
 * Displays INR hero numbers with Indian digit grouping and a smaller ₹ prefix glyph.
 */
export function AnimatedInr({
  value,
  decimals = 0,
  className = '',
  symbolClassName = 'text-[0.52em] font-normal opacity-75 mr-1 align-baseline',
}: {
  value: number;
  decimals?: number;
  className?: string;
  symbolClassName?: string;
}) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplay(value);
      return;
    }

    const start = display;
    const diff = value - start;
    if (Math.abs(diff) < 0.001) {
      setDisplay(value);
      return;
    }
    const durationMs = 320;
    const startTime = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(start + diff * eased);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplay(value);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  const formatted = Math.abs(display).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return (
    <span className={`tabular-nums inline-flex items-baseline ${className}`}>
      {display < 0 && <span>-</span>}
      <span className={symbolClassName}>₹</span>
      <span>{formatted}</span>
    </span>
  );
}

export function StatTile({
  label,
  value,
  subValue,
  className = '',
}: {
  label: string;
  value: React.ReactNode;
  subValue?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-[16px] px-4 py-3 border border-[var(--stroke-soft)] bg-white/45 dark:bg-white/[0.06] ${className}`}
    >
      <p className="text-[12px] text-[var(--text-2)]">{label}</p>
      <div className="mt-1 text-[20px] font-medium text-[var(--text-1)] tabular-nums leading-tight">
        {value}
      </div>
      {subValue && (
        <p className="mt-0.5 text-[12px] text-[var(--text-3)] tabular-nums">{subValue}</p>
      )}
    </div>
  );
}

export function DeviceImageFrame({
  src,
  alt,
  category,
  isOn = true,
  size = 'md',
}: {
  src: string;
  alt: string;
  category: DeviceCategory;
  isOn?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [errored, setErrored] = useState(false);

  const model3dUrl = useMemo(
    () => getDevice3DThumbnailUrl(category, isOn),
    [category, isOn]
  );

  const displaySrc = model3dUrl ?? src;

  useEffect(() => {
    setErrored(false);
  }, [displaySrc]);

  const dims =
    size === 'sm'
      ? 'w-14 h-14 rounded-[15px]'
      : size === 'lg'
        ? 'w-44 h-44 sm:w-48 sm:h-48 rounded-[22px]'
        : 'w-16 h-16 rounded-[18px]';

  return (
    <div
      className={`${dims} device-3d-stage ${
        isOn ? 'device-3d-stage-on' : ''
      } shrink-0 overflow-hidden flex items-center justify-center`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 device-3d-stage-floor"
      />
      {!errored && displaySrc ? (
        <img
          src={displaySrc}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setErrored(true)}
          className="relative z-10 w-full h-full object-contain p-1 select-none drop-shadow-[0_4px_8px_rgba(10,16,36,0.28)]"
        />
      ) : (
        <div className="relative z-10 flex flex-col items-center justify-center text-[var(--text-2)] p-1.5 text-center">
          <Plug className="w-4 h-4" />
          <span className="text-[9px] capitalize mt-0.5">{category.replace('_', ' ')}</span>
        </div>
      )}
    </div>
  );
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'warning' | 'error' | 'info';
  text: string;
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  return (
    <div
      aria-live="polite"
      className="fixed bottom-24 min-[900px]:bottom-6 right-5 z-50 flex flex-col gap-2 max-w-[360px] w-[calc(100vw-2.5rem)] pointer-events-none"
    >
      <AnimatePresence>
        {toasts.map((t) => {
          const Icon =
            t.type === 'success'
              ? CheckCircle2
              : t.type === 'warning' || t.type === 'error'
                ? AlertTriangle
                : Info;
          const colorStyle =
            t.type === 'success'
              ? { color: 'var(--ok)' }
              : t.type === 'warning'
                ? { color: 'var(--warn)' }
                : t.type === 'error'
                  ? { color: 'var(--danger)' }
                  : { color: 'var(--accent)' };

          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.97 }}
              transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
              className="pointer-events-auto glass-l3 rounded-[18px] px-4 py-3 flex items-start gap-3 text-sm text-[var(--text-1)]"
            >
              <Icon className="w-4 h-4 mt-0.5 shrink-0" style={colorStyle} />
              <p className="flex-1 leading-snug text-[13px]">{t.text}</p>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => onDismiss(t.id)}
                className="text-[var(--text-3)] hover:text-[var(--text-1)] p-1 -mr-1 rounded-full cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

export function SafetyConfirmModal({
  open,
  title,
  message,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="safety-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
            className="glass-l3 rounded-[28px] max-w-md w-full p-6"
          >
            <div className="flex items-start gap-3.5">
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--warn-soft)', color: 'var(--warn)' }}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 id="safety-modal-title" className="text-lg font-medium text-[var(--text-1)]">
                  {title}
                </h2>
                <p className="mt-2 text-sm text-[var(--text-2)] leading-relaxed">{message}</p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[40px] px-4 rounded-full text-sm font-medium text-[var(--text-2)] hover:text-[var(--text-1)] bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
              >
                Keep On
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className="min-h-[40px] px-5 rounded-full text-sm font-medium cursor-pointer transition-opacity hover:opacity-90"
                style={{ backgroundColor: 'var(--warn)', color: '#0b0e18' }}
              >
                Confirm Turn Off
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
