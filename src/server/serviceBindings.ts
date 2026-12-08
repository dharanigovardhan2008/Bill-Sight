export interface CollectorRecord {
  plug_id: string;
  recorded_at: string;
  ist_date: string;
  watts: number | null;
  current_amps: number | null;
  energy_kwh: number | null;
  is_counter_reset: boolean;
  source: string;
}

export interface CollectorCommandResponse {
  plugId: string;
  targetState: 'on' | 'off';
  status: 'confirmed' | 'failed' | 'expired';
}

export interface ForecasterResponse {
  method: string;
  selected_model?: string;
  daily_forecast_kwh?: number;
  limited_history_notice?: string;
  comparisons?: Array<{ name?: string; model?: string; mae_kwh: number | null; mape_pct: number | null }>;
  shap_factors?: Array<{ feature: string; impact_kwh: number }>;
  shap_disclaimer?: string;
}

/**
 * Safely builds an internal service URL from a Vercel service binding env var.
 * Returns null if the binding URL is missing or invalid.
 */
export function buildServiceUrl(baseUrl: string | undefined, endpointPath: string): URL | null {
  const trimmed = baseUrl?.trim();
  if (!trimmed) return null;
  try {
    const normalizedBase = trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
    const normalizedPath = endpointPath.replace(/^\/+/, '');
    return new URL(normalizedPath, normalizedBase);
  } catch {
    return null;
  }
}

function buildInternalHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = process.env.COLLECTOR_SERVICE_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function invokeCollectorCollect(
  plugIds: string[],
  baseUrl: string | undefined = process.env.COLLECTOR_URL
): Promise<CollectorRecord[] | null> {
  const target = buildServiceUrl(baseUrl, 'collect');
  if (!target || plugIds.length === 0) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const resp = await fetch(target, {
      method: 'POST',
      headers: buildInternalHeaders(),
      body: JSON.stringify({ plugIds }),
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { records?: CollectorRecord[] };
    return Array.isArray(data.records) ? data.records : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function invokeCollectorCommand(
  payload: { plugId: string; targetState: 'on' | 'off'; expiresAt: string },
  baseUrl: string | undefined = process.env.COLLECTOR_URL
): Promise<CollectorCommandResponse | null> {
  const target = buildServiceUrl(baseUrl, 'commands/execute');
  if (!target) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const resp = await fetch(target, {
      method: 'POST',
      headers: buildInternalHeaders(),
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    return (await resp.json()) as CollectorCommandResponse;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function invokeForecasterPipeline(
  payload: {
    dailyUsage: Array<{ date: string; kwh: number }>;
    weather: Array<{ date: string; tempMaxC: number; tempMeanC: number; humidityPct: number }>;
    latitude: number;
    longitude: number;
  },
  baseUrl: string | undefined = process.env.FORECASTER_URL
): Promise<ForecasterResponse | null> {
  const target = buildServiceUrl(baseUrl, 'forecast');
  if (!target) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(target, {
      method: 'POST',
      headers: buildInternalHeaders(),
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    return (await resp.json()) as ForecasterResponse;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
