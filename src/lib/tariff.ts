import { BillBreakdown, PlugReading, TariffConfig } from './types';

export const IST_TIMEZONE = 'Asia/Kolkata';

export function formatIstDate(dateInput: Date | string): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) {
    return '1970-01-01';
  }
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function formatIstTime(dateInput: Date | string): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) {
    return 'Unavailable';
  }
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Computes household electricity bill from TOTAL monitored units (kWh).
 * Never applies slab rates to an individual device in isolation.
 */
export function calculateBill(totalKwhInput: number, tariff: TariffConfig): BillBreakdown {
  const totalKwh = Math.max(0, totalKwhInput);
  const slabBreakdown: BillBreakdown['slabBreakdown'] = [];
  let energyCharge = 0;
  let marginalRatePerKwh = tariff.flatRatePerKwh;

  if (tariff.mode === 'flat' || tariff.slabs.length === 0) {
    energyCharge = totalKwh * tariff.flatRatePerKwh;
    slabBreakdown.push({
      label: 'All monitored units (Flat)',
      units: round2(totalKwh),
      rate: tariff.flatRatePerKwh,
      cost: round2(energyCharge),
    });
    marginalRatePerKwh = tariff.flatRatePerKwh;
  } else {
    let remaining = totalKwh;
    let prevCap = 0;
    const sorted = [...tariff.slabs].sort((a, b) => {
      if (a.upToKwh === null) return 1;
      if (b.upToKwh === null) return -1;
      return a.upToKwh - b.upToKwh;
    });

    for (const slab of sorted) {
      if (remaining <= 0) break;
      const bandWidth = slab.upToKwh === null ? remaining : Math.max(0, slab.upToKwh - prevCap);
      const unitsInSlab = Math.min(remaining, bandWidth);
      const cost = unitsInSlab * slab.ratePerKwh;
      energyCharge += cost;
      marginalRatePerKwh = slab.ratePerKwh;

      const label =
        slab.upToKwh === null
          ? `Above ${prevCap} kWh`
          : `${prevCap}–${slab.upToKwh} kWh`;

      slabBreakdown.push({
        label,
        units: round2(unitsInSlab),
        rate: slab.ratePerKwh,
        cost: round2(cost),
      });

      remaining -= unitsInSlab;
      if (slab.upToKwh !== null) {
        prevCap = slab.upToKwh;
      }
    }
  }

  const fixedCharge = totalKwh > 0 || tariff.fixedChargeMonthly > 0 ? tariff.fixedChargeMonthly : 0;
  const subtotal = energyCharge + fixedCharge;
  const taxAmount = subtotal * (Math.max(0, tariff.taxPercent) / 100);
  const totalBill = subtotal + taxAmount;
  const effectiveRatePerKwh = totalKwh > 0 ? totalBill / totalKwh : 0;

  return {
    totalKwh: round2(totalKwh),
    energyCharge: round2(energyCharge),
    fixedCharge: round2(fixedCharge),
    taxAmount: round2(taxAmount),
    totalBill: round2(totalBill),
    effectiveRatePerKwh: round2(effectiveRatePerKwh),
    marginalRatePerKwh: round2(marginalRatePerKwh),
    slabBreakdown,
  };
}

/**
 * Computes proportional per-device cost estimate from total household energy charges.
 * Explicitly an estimate because slab billing applies to aggregate household units.
 */
export function estimateDeviceCostShare(
  deviceKwh: number,
  totalHouseholdKwh: number,
  totalHouseholdEnergyPlusTax: number
): number {
  if (totalHouseholdKwh <= 0 || deviceKwh <= 0) return 0;
  const ratio = Math.min(1, Math.max(0, deviceKwh / totalHouseholdKwh));
  return round2(ratio * totalHouseholdEnergyPlusTax);
}

export interface ProcessedReadingsResult {
  deduplicated: PlugReading[];
  totalDeltaKwh: number;
  resetCount: number;
  duplicateCount: number;
  missingCount: number;
}

/**
 * Processes plug readings sorted chronologically:
 * - Deduplicates identical (plugId, timestamp) entries
 * - Handles energy counter resets without producing negative consumption
 * - Counts intervals with missing/null values without inventing fake readings
 */
export function processEnergyReadings(readings: PlugReading[]): ProcessedReadingsResult {
  const seen = new Set<string>();
  const unique: PlugReading[] = [];
  let duplicateCount = 0;

  const sorted = [...readings].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  for (const r of sorted) {
    const key = `${r.plugId}::${new Date(r.timestamp).toISOString()}`;
    if (seen.has(key)) {
      duplicateCount += 1;
      continue;
    }
    seen.add(key);
    unique.push(r);
  }

  let totalDeltaKwh = 0;
  let resetCount = 0;
  let missingCount = 0;
  let prevEnergy: number | null = null;

  const annotated: PlugReading[] = unique.map((r) => {
    if (r.energyKwh === null || Number.isNaN(r.energyKwh)) {
      missingCount += 1;
      return { ...r };
    }

    if (prevEnergy === null) {
      prevEnergy = r.energyKwh;
      return { ...r };
    }

    if (r.energyKwh < prevEnergy) {
      // Counter reset detected (e.g. plug power-cycled or daily register cleared)
      resetCount += 1;
      totalDeltaKwh += Math.max(0, r.energyKwh);
      prevEnergy = r.energyKwh;
      return { ...r, isCounterReset: true };
    }

    const delta = r.energyKwh - prevEnergy;
    totalDeltaKwh += delta;
    prevEnergy = r.energyKwh;
    return { ...r };
  });

  return {
    deduplicated: annotated,
    totalDeltaKwh: round2(totalDeltaKwh),
    resetCount,
    duplicateCount,
    missingCount,
  };
}
