import { PlugReading } from './types';
import { formatIstDate } from './tariff';

export interface CsvParseResult {
  accepted: PlugReading[];
  rejectedDuplicates: number;
  rejectedInvalid: number;
  errors: string[];
}

/**
 * Parses smart plug CSV backup history.
 * Expected header (case-insensitive): timestamp,watts,current_amps,energy_kwh
 * Rejects invalid rows (bad date, negative values, NaN) and duplicate timestamps.
 */
export function parseSmartPlugCsv(
  csvText: string,
  plugId: string,
  existingTimestamps: Set<string> = new Set()
): CsvParseResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return {
      accepted: [],
      rejectedDuplicates: 0,
      rejectedInvalid: 0,
      errors: ['CSV file is empty.'],
    };
  }

  const headerParts = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const hasHeader =
    headerParts.includes('timestamp') ||
    headerParts.includes('watts') ||
    headerParts.includes('energy_kwh');

  const startIdx = hasHeader ? 1 : 0;
  const tsIdx = hasHeader ? headerParts.indexOf('timestamp') : 0;
  const wattsIdx = hasHeader ? headerParts.indexOf('watts') : 1;
  const ampsIdx = hasHeader ? headerParts.indexOf('current_amps') : 2;
  const energyIdx = hasHeader ? headerParts.indexOf('energy_kwh') : 3;

  if (tsIdx === -1 || wattsIdx === -1 || energyIdx === -1) {
    return {
      accepted: [],
      rejectedDuplicates: 0,
      rejectedInvalid: lines.length,
      errors: ['Missing required columns: timestamp, watts, energy_kwh (optional current_amps).'],
    };
  }

  const accepted: PlugReading[] = [];
  const seenKeys = new Set<string>(existingTimestamps);
  let rejectedDuplicates = 0;
  let rejectedInvalid = 0;
  const errors: string[] = [];

  for (let i = startIdx; i < lines.length; i += 1) {
    const rowNum = i + 1;
    const cols = lines[i].split(',').map((c) => c.trim());
    const rawTs = cols[tsIdx] ?? '';
    const parsedDate = new Date(rawTs);

    if (!rawTs || Number.isNaN(parsedDate.getTime())) {
      rejectedInvalid += 1;
      if (errors.length < 6) errors.push(`Row ${rowNum}: Invalid timestamp "${rawTs}".`);
      continue;
    }

    const isoTs = parsedDate.toISOString();
    const key = `${plugId}::${isoTs}`;
    if (seenKeys.has(key)) {
      rejectedDuplicates += 1;
      if (errors.length < 6) errors.push(`Row ${rowNum}: Duplicate timestamp ${rawTs}.`);
      continue;
    }

    const wattsRaw = cols[wattsIdx];
    const energyRaw = cols[energyIdx];
    const ampsRaw = ampsIdx >= 0 ? cols[ampsIdx] : '';

    const watts = wattsRaw === '' || wattsRaw === undefined ? null : Number(wattsRaw);
    const energyKwh = energyRaw === '' || energyRaw === undefined ? null : Number(energyRaw);
    const currentAmps = ampsRaw === '' || ampsRaw === undefined ? null : Number(ampsRaw);

    if (
      (watts !== null && (!Number.isFinite(watts) || watts < 0 || watts > 15000)) ||
      (energyKwh !== null && (!Number.isFinite(energyKwh) || energyKwh < 0)) ||
      (currentAmps !== null && (!Number.isFinite(currentAmps) || currentAmps < 0 || currentAmps > 65)) ||
      (watts === null && energyKwh === null)
    ) {
      rejectedInvalid += 1;
      if (errors.length < 6) errors.push(`Row ${rowNum}: Negative or out-of-range electrical values.`);
      continue;
    }

    seenKeys.add(key);
    accepted.push({
      id: `csv_${plugId}_${parsedDate.getTime()}`,
      plugId,
      timestamp: isoTs,
      istDate: formatIstDate(parsedDate),
      watts,
      currentAmps,
      energyKwh,
      source: 'csv_import',
    });
  }

  return {
    accepted,
    rejectedDuplicates,
    rejectedInvalid,
    errors,
  };
}
