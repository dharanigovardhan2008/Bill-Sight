import crypto from 'node:crypto';
import {
  AlertItem,
  DailyDeviceUsage,
  DeviceCommand,
  ForecastResult,
  HomeConfig,
  PlugReading,
  ShapFactor,
  SmartPlugDevice,
} from '../lib/types';

export interface SupabaseConfig {
  url: string;
  serviceRoleKey: string;
}

export function getSupabaseConfig(env: NodeJS.ProcessEnv = process.env): SupabaseConfig | null {
  const url = env.SUPABASE_URL?.trim();
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  if (url.includes('YOUR_PROJECT') || key.includes('YOUR_SERVER_ONLY')) return null;
  if (!/^https?:\/\//i.test(url)) return null;
  return { url: url.replace(/\/+$/, ''), serviceRoleKey: key };
}

export function deterministicUuid(seed: string): string {
  const hex = crypto.createHash('sha256').update(seed).digest('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `8${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join('-');
}

export interface DemoSeedBundle {
  home: HomeConfig;
  devices: SmartPlugDevice[];
  dailyUsage: DailyDeviceUsage[];
  readings: PlugReading[];
  commands: DeviceCommand[];
  alerts: AlertItem[];
}

export function buildSupabaseDemoPayloads(
  bundle: DemoSeedBundle,
  ownerUuid: string,
  forecast?: ForecastResult,
  shapFactors?: ShapFactor[]
) {
  const homeUuid = deterministicUuid(`home:${bundle.home.id}`);
  const plugUuidMap = new Map<string, string>();

  const homeRow = {
    id: homeUuid,
    owner_id: ownerUuid,
    name: bundle.home.name,
    city: bundle.home.city,
    latitude: bundle.home.latitude,
    longitude: bundle.home.longitude,
    timezone: bundle.home.timezone,
    billing_cycle_start_day: bundle.home.billingCycleStartDay,
    monthly_budget: bundle.home.monthlyBudget,
  };

  const memberRows = bundle.home.members.map((m, idx) => ({
    id: deterministicUuid(`member:${homeUuid}:${m.id}`),
    home_id: homeUuid,
    user_id: idx === 0 ? ownerUuid : null,
    name: m.name,
    email: m.email || 'member@billsight.demo',
    role: m.role,
  }));

  const tariffRow = {
    id: deterministicUuid(`tariff:${homeUuid}`),
    home_id: homeUuid,
    mode: bundle.home.tariff.mode,
    flat_rate_per_kwh: bundle.home.tariff.flatRatePerKwh,
    slabs_json: bundle.home.tariff.slabs,
    fixed_charge_monthly: bundle.home.tariff.fixedChargeMonthly,
    tax_percent: bundle.home.tariff.taxPercent,
    currency_symbol: bundle.home.tariff.currencySymbol,
  };

  const plugRows = bundle.devices.map((d) => {
    const plugUuid = deterministicUuid(`plug:${homeUuid}:${d.id}`);
    plugUuidMap.set(d.id, plugUuid);
    return {
      id: plugUuid,
      home_id: homeUuid,
      name: d.name,
      category: d.category,
      room: d.room,
      image_url: d.imageUrl,
      is_on: d.isOn,
      connection_status: d.connectionStatus,
      source_mode: d.sourceMode,
      plug_max_amps: d.plugMaxAmps,
      rated_amps: d.ratedAmps,
      load_compatible: d.loadCompatible,
      hardware_model: 'Demo Simulator',
      hardware_device_id: d.id,
      last_updated_at: d.lastUpdatedAt,
    };
  });

  // Include both hourly telemetry readings and daily aggregate snapshots
  const readingRows: Array<Record<string, unknown>> = [];
  for (const r of bundle.readings) {
    const plugUuid = plugUuidMap.get(r.plugId);
    if (!plugUuid) continue;
    readingRows.push({
      plug_id: plugUuid,
      home_id: homeUuid,
      recorded_at: r.timestamp,
      ist_date: r.istDate,
      watts: r.watts,
      current_amps: r.currentAmps,
      energy_kwh: r.energyKwh,
      is_counter_reset: Boolean(r.isCounterReset),
      source: r.source,
    });
  }

  for (const d of bundle.dailyUsage) {
    const plugUuid = plugUuidMap.get(d.plugId);
    if (!plugUuid) continue;
    readingRows.push({
      plug_id: plugUuid,
      home_id: homeUuid,
      recorded_at: `${d.date}T22:00:00+05:30`,
      ist_date: d.date,
      watts: d.avgWatts,
      current_amps: Number((d.avgWatts / 230).toFixed(3)),
      energy_kwh: d.kwh,
      is_counter_reset: false,
      source: 'demo_simulator',
    });
  }

  const commandRows = bundle.commands
    .map((c) => {
      const plugUuid = plugUuidMap.get(c.plugId);
      if (!plugUuid) return null;
      return {
        id: deterministicUuid(`cmd:${homeUuid}:${c.id}`),
        home_id: homeUuid,
        plug_id: plugUuid,
        requested_by: ownerUuid,
        target_state: c.targetState,
        status: c.status,
        retry_count: c.retryCount,
        error_message: c.errorMessage ?? null,
        created_at: c.createdAt,
        expires_at: c.expiresAt,
        updated_at: c.updatedAt,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  const forecastRow = forecast
    ? {
        id: deterministicUuid(`forecast:${homeUuid}:latest`),
        home_id: homeUuid,
        method: forecast.method,
        predicted_total_kwh: forecast.predictedTotalKwh,
        predicted_total_cost: forecast.predictedTotalCost,
        predicted_low_cost: forecast.predictedLowCost,
        predicted_high_cost: forecast.predictedHighCost,
        model_comparison_json: forecast.modelComparison,
        shap_factors_json: shapFactors ?? [],
      }
    : null;

  const alertRows = bundle.alerts.map((a) => ({
    id: deterministicUuid(`alert:${homeUuid}:${a.id}`),
    home_id: homeUuid,
    plug_id: a.plugId ? (plugUuidMap.get(a.plugId) ?? null) : null,
    type: a.type,
    severity: a.severity,
    title: a.title,
    message: a.message,
    is_read: a.read,
    created_at: a.createdAt,
  }));

  return {
    homeUuid,
    homeRow,
    memberRows,
    tariffRow,
    plugRows,
    readingRows,
    commandRows,
    forecastRow,
    alertRows,
  };
}

async function supabaseRequest(
  cfg: SupabaseConfig,
  path: string,
  init: RequestInit
): Promise<Response> {
  const headers = new Headers(init.headers ?? {});
  headers.set('apikey', cfg.serviceRoleKey);
  headers.set('Authorization', `Bearer ${cfg.serviceRoleKey}`);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(`${cfg.url}${path}`, { ...init, headers });
}

async function ensureDemoAuthUser(
  cfg: SupabaseConfig,
  email: string,
  name: string
): Promise<string> {
  const normalizedEmail = email.trim().toLowerCase();

  const findExisting = async (): Promise<string | null> => {
    // 1. Try GoTrue filter query first
    const filteredResp = await supabaseRequest(
      cfg,
      `/auth/v1/admin/users?filter=${encodeURIComponent(normalizedEmail)}&page=1&per_page=50`,
      { method: 'GET' }
    );
    if (filteredResp.ok) {
      const data = (await filteredResp.json()) as { users?: Array<{ id: string; email?: string }> };
      const match = data.users?.find((u) => u.email?.toLowerCase() === normalizedEmail);
      if (match?.id) return match.id;
    }

    // 2. Paginate through admin user pages in case filter is unsupported
    for (let page = 1; page <= 20; page += 1) {
      const pageResp = await supabaseRequest(
        cfg,
        `/auth/v1/admin/users?page=${page}&per_page=200`,
        { method: 'GET' }
      );
      if (!pageResp.ok) break;
      const listed = (await pageResp.json()) as { users?: Array<{ id: string; email?: string }> };
      const users = listed.users ?? [];
      const match = users.find((u) => u.email?.toLowerCase() === normalizedEmail);
      if (match?.id) return match.id;
      if (users.length < 200) break;
    }

    // 3. Fallback: sign in via GoTrue password token grant
    const tokenResp = await supabaseRequest(cfg, `/auth/v1/token?grant_type=password`, {
      method: 'POST',
      body: JSON.stringify({ email: normalizedEmail, password: 'BillSight2026!' }),
    });
    if (tokenResp.ok) {
      const tokenData = (await tokenResp.json()) as { user?: { id?: string } };
      if (tokenData.user?.id) return tokenData.user.id;
    }

    return null;
  };

  const existingId = await findExisting();
  if (existingId) return existingId;

  const createResp = await supabaseRequest(cfg, `/auth/v1/admin/users`, {
    method: 'POST',
    body: JSON.stringify({
      email: normalizedEmail,
      password: 'BillSight2026!',
      email_confirm: true,
      user_metadata: { name },
    }),
  });
  if (!createResp.ok) {
    const text = await createResp.text();
    if (text.includes('email_exists')) {
      const retryId = await findExisting();
      if (retryId) return retryId;
    }
    throw new Error(`Failed creating Supabase demo user: ${createResp.status} ${text}`);
  }
  const created = (await createResp.json()) as { id?: string; user?: { id: string } };
  const uid = created.id ?? created.user?.id;
  if (!uid) throw new Error('Supabase admin create user returned no UUID');
  return uid;
}

async function upsertTable(
  cfg: SupabaseConfig,
  table: string,
  rows: unknown[],
  onConflict: string,
  ignoreDuplicates = false
): Promise<void> {
  if (rows.length === 0) return;
  const prefer = ignoreDuplicates
    ? 'resolution=ignore-duplicates,return=minimal'
    : 'resolution=merge-duplicates,return=minimal';

  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    const resp = await supabaseRequest(
      cfg,
      `/rest/v1/${table}?on_conflict=${encodeURIComponent(onConflict)}`,
      {
        method: 'POST',
        headers: { Prefer: prefer },
        body: JSON.stringify(chunk),
      }
    );
    if (!resp.ok) {
      const msg = await resp.text();
      throw new Error(`Supabase upsert into ${table} failed (${resp.status}): ${msg}`);
    }
  }
}

export interface SupabaseSeedSummary {
  synced: boolean;
  reason?: string;
  counts?: {
    homes: number;
    members: number;
    tariffs: number;
    plugs: number;
    readings: number;
    commands: number;
    forecasts: number;
    alerts: number;
  };
}

export async function syncDemoDataToSupabase(
  bundle: DemoSeedBundle,
  forecast?: ForecastResult,
  shapFactors?: ShapFactor[]
): Promise<SupabaseSeedSummary> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return {
      synced: false,
      reason: 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not configured.',
    };
  }

  const ownerUuid = await ensureDemoAuthUser(
    cfg,
    bundle.home.ownerEmail || 'demo@billsight.app',
    bundle.home.ownerName || 'Ananya Sharma'
  );
  const payloads = buildSupabaseDemoPayloads(bundle, ownerUuid, forecast, shapFactors);

  await upsertTable(cfg, 'homes', [payloads.homeRow], 'id');
  await upsertTable(cfg, 'home_members', payloads.memberRows, 'id');
  await upsertTable(cfg, 'tariffs', [payloads.tariffRow], 'home_id');
  await upsertTable(cfg, 'smart_plugs', payloads.plugRows, 'id');
  await upsertTable(cfg, 'plug_readings', payloads.readingRows, 'plug_id,recorded_at', true);
  await upsertTable(cfg, 'device_commands', payloads.commandRows, 'id');
  if (payloads.forecastRow) {
    await upsertTable(cfg, 'forecast_runs', [payloads.forecastRow], 'id');
  }
  await upsertTable(cfg, 'alerts', payloads.alertRows, 'id');

  return {
    synced: true,
    counts: {
      homes: 1,
      members: payloads.memberRows.length,
      tariffs: 1,
      plugs: payloads.plugRows.length,
      readings: payloads.readingRows.length,
      commands: payloads.commandRows.length,
      forecasts: payloads.forecastRow ? 1 : 0,
      alerts: payloads.alertRows.length,
    },
  };
}
