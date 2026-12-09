import { SmartPlugDevice } from './types';

export type PlugSortBy = 'power' | 'today' | 'name';

/**
 * Formats an integer or decimal rupee value with Indian digit grouping (e.g. ₹1,23,456).
 */
export function formatInr(amount: number, decimals = 0): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const absFormatted = Math.abs(safe).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${safe < 0 ? '-' : ''}₹${absFormatted}`;
}

export function formatInrDigits(amount: number, decimals = 0): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return Math.abs(safe).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/**
 * Returns calm time-of-day greeting for Asia/Kolkata or local clock.
 */
export function getTimeGreeting(date = new Date()): string {
  const hourStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    hour12: false,
  }).format(date);
  const hour = Number(hourStr);
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  if (hour >= 17 && hour < 22) return 'Good evening';
  return 'Good night';
}

export interface LiveShareSegment {
  id: string;
  name: string;
  watts: number;
  pct: number;
  toneIndex: number;
}

/**
 * Computes top live power share segments for the horizontal stacked bar.
 */
export function computeLiveShareSegments(
  devices: SmartPlugDevice[],
  maxPrimary = 4
): LiveShareSegment[] {
  const active = devices
    .filter((d) => d.isOn && d.connectionStatus === 'online' && (d.watts ?? 0) > 0)
    .sort((a, b) => (b.watts ?? 0) - (a.watts ?? 0));

  const totalWatts = active.reduce((s, d) => s + (d.watts ?? 0), 0);
  if (totalWatts <= 0) return [];

  const primary = active.slice(0, maxPrimary);
  const rest = active.slice(maxPrimary);

  const segments: LiveShareSegment[] = primary.map((d, idx) => ({
    id: d.id,
    name: d.name,
    watts: d.watts ?? 0,
    pct: Math.round(((d.watts ?? 0) / totalWatts) * 100),
    toneIndex: idx,
  }));

  const restWatts = rest.reduce((s, d) => s + (d.watts ?? 0), 0);
  if (restWatts > 0) {
    segments.push({
      id: 'other_active',
      name: `${rest.length} other${rest.length > 1 ? 's' : ''}`,
      watts: restWatts,
      pct: Math.max(1, Math.round((restWatts / totalWatts) * 100)),
      toneIndex: maxPrimary,
    });
  }

  return segments;
}

/**
 * Sorts and filters smart plugs cleanly for the dashboard grid.
 * Default sort puts highest live power first.
 */
export function sortAndFilterPlugs(
  devices: SmartPlugDevice[],
  options: { room: string; search: string; sortBy: PlugSortBy }
): SmartPlugDevice[] {
  const q = options.search.trim().toLowerCase();
  const filtered = devices.filter((d) => {
    const roomOk = options.room === 'All' || d.room === options.room;
    if (!roomOk) return false;
    if (!q) return true;
    return (
      d.name.toLowerCase().includes(q) ||
      d.room.toLowerCase().includes(q)
    );
  });

  return [...filtered].sort((a, b) => {
    if (options.sortBy === 'power') {
      const wa = a.isOn && a.watts !== null ? a.watts : -1;
      const wb = b.isOn && b.watts !== null ? b.watts : -1;
      if (wb !== wa) return wb - wa;
      return b.todayKwh - a.todayKwh;
    }
    if (options.sortBy === 'today') {
      if (b.todayKwh !== a.todayKwh) return b.todayKwh - a.todayKwh;
      return (b.watts ?? 0) - (a.watts ?? 0);
    }
    return a.name.localeCompare(b.name);
  });
}

/**
 * Builds deterministic 24-point sparkline series (hourly) for a plug card,
 * anchored to its current live watts when ON.
 */
export function buildDeviceMiniSparkline(device: SmartPlugDevice): number[] {
  if (!device.isOn && device.todayKwh <= 0) {
    return Array.from({ length: 16 }, () => 0);
  }
  const base = device.isOn && device.watts !== null && device.watts > 0 ? device.watts : Math.max(8, Math.round((device.todayKwh * 1000) / 10));
  const seed = device.name.split('').reduce((s, ch) => s + ch.charCodeAt(0), 0);
  const pts: number[] = [];
  for (let i = 0; i < 16; i += 1) {
    if (i === 15) {
      pts.push(device.isOn ? (device.watts ?? base) : 0);
      continue;
    }
    const wave = 0.68 + 0.32 * Math.sin((i + (seed % 7)) * 0.65);
    const activeWindow =
      device.category === 'ac'
        ? i >= 10 || i <= 4
          ? 1
          : 0.25
        : device.category === 'water_heater'
          ? i === 3 || i === 4
            ? 1
            : 0.04
          : device.category === 'refrigerator' || device.category === 'wifi_router'
            ? 0.92
            : 0.72;
    pts.push(Math.round(base * wave * activeWindow));
  }
  return pts;
}

/**
 * Builds deterministic 60-minute total live power sparkline ending on current totalWatts.
 */
export function buildLivePowerSparkline(totalWatts: number): number[] {
  if (totalWatts <= 0) {
    return Array.from({ length: 20 }, () => 0);
  }
  const baseline = Math.max(20, totalWatts);
  const points: number[] = [];
  for (let i = 0; i < 20; i += 1) {
    if (i === 19) {
      points.push(totalWatts);
      continue;
    }
    const ripple = Math.sin(i * 0.55) * 0.045 + Math.cos(i * 0.28) * 0.025;
    points.push(Math.max(0, Math.round(baseline * (0.97 + ripple))));
  }
  return points;
}
