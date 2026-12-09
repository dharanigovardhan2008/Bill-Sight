import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';
import {
  AlertItem,
  AppStatePayload,
  DEVICE_CATEGORY_CATALOG,
  DailyDeviceUsage,
  DeviceCategory,
  DeviceCommand,
  HomeConfig,
  PlugReading,
  SavingTip,
  SmartPlugDevice,
  UserSession,
  WeatherDay,
} from './src/lib/types';
import {
  calculateBill,
  estimateDeviceCostShare,
  formatIstDate,
  round2,
} from './src/lib/tariff';
import { parseSmartPlugCsv } from './src/lib/csv';
import { COMMAND_TTL_MS, canRetryCommand, evaluateDeviceToggleSafety, isCommandExpired } from './src/lib/control';
import {
  buildWhyHigherBreakdown,
  generateForecast,
  generateRuleBasedTips,
} from './src/lib/forecasting';
import { createDemoSeedData, createEmptyHomeData } from './src/server/demoSeed';
import {
  invokeCollectorCollect,
  invokeCollectorCommand,
  invokeForecasterPipeline,
} from './src/server/serviceBindings';
import { getSupabaseConfig, syncDemoDataToSupabase } from './src/server/supabaseSync';

interface StoredUser {
  id: string;
  homeId: string;
  name: string;
  email: string;
  passwordHash: string;
  salt: string;
  isDemo: boolean;
}

interface HomeWorkspace {
  home: HomeConfig;
  devices: SmartPlugDevice[];
  dailyUsage: DailyDeviceUsage[];
  readings: PlugReading[];
  commands: DeviceCommand[];
  weather: WeatherDay[];
  alerts: AlertItem[];
  customTips: SavingTip[] | null;
}

interface DatabaseSchema {
  users: StoredUser[];
  homes: Record<string, HomeWorkspace>;
  sessions: Record<string, UserSession>;
}

const isVercelRuntime = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
const DB_PATH = isVercelRuntime
  ? path.join('/tmp', 'billsight_db.json')
  : path.resolve(process.cwd(), 'data', 'billsight_db.json');
const PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE = 'billsight_session';

// Simple per-home sliding window rate limiter for device switching commands
const commandRateMap = new Map<string, number[]>();
const MAX_COMMANDS_PER_MIN = 15;

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const s = salt ?? crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, s, 64).toString('hex');
  return { hash, salt: s };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function parseCookies(req: Request): Record<string, string> {
  const raw = req.headers.cookie;
  if (!raw) return {};
  const result: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      result[k] = v;
    }
  }
  return result;
}

function createInitialDatabase(): DatabaseSchema {
  const demoHomeId = 'home_demo_indiranagar';
  const demoUserId = 'user_demo_1';
  const { hash, salt } = hashPassword('BillSight2026!');
  const seed = createDemoSeedData(demoHomeId, 'Ananya Sharma', 'demo@billsight.app');

  return {
    users: [
      {
        id: demoUserId,
        homeId: demoHomeId,
        name: 'Ananya Sharma',
        email: 'demo@billsight.app',
        passwordHash: hash,
        salt,
        isDemo: true,
      },
    ],
    homes: {
      [demoHomeId]: {
        ...seed,
        customTips: null,
      },
    },
    sessions: {},
  };
}

function loadDatabase(): DatabaseSchema {
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseSchema;
      if (parsed && parsed.users && parsed.homes) {
        return parsed;
      }
    }
  } catch {
    // Re-seed if corrupted
  }
  const initial = createInitialDatabase();
  saveDatabase(initial);
  return initial;
}

function saveDatabase(db: DatabaseSchema): void {
  try {
    const dir = path.dirname(DB_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
  } catch (err) {
    console.warn('Could not persist database file:', err instanceof Error ? err.message : err);
  }
}

let db: DatabaseSchema = loadDatabase();

const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  process.env.COLLECTOR_SERVICE_TOKEN ||
  crypto.createHash('sha256').update(DB_PATH).digest('hex');

function createSignedSessionToken(session: UserSession): string {
  const payload = {
    ...session,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    nonce: crypto.randomBytes(8).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySignedSessionToken(token: string): UserSession | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as UserSession & {
      exp?: number;
    };
    if (typeof decoded.exp === 'number' && decoded.exp < Date.now()) {
      return null;
    }
    if (!decoded.userId || !decoded.homeId) return null;
    if (!db.homes[decoded.homeId]) {
      // If server restarted with ephemeral DB and token is valid, fall back to demo home if isDemo
      if (decoded.isDemo) {
        const firstHomeId = Object.keys(db.homes)[0];
        if (firstHomeId) {
          return { ...decoded, homeId: firstHomeId };
        }
      }
      return null;
    }
    return {
      userId: decoded.userId,
      homeId: decoded.homeId,
      name: decoded.name,
      email: decoded.email,
      isDemo: Boolean(decoded.isDemo),
    };
  } catch {
    return null;
  }
}

function getTokenFromReq(req: Request): string | undefined {
  const cookies = parseCookies(req);
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
  return bearerToken || cookies[SESSION_COOKIE];
}

function getSessionFromReq(req: Request): UserSession | null {
  const token = getTokenFromReq(req);
  if (!token) return null;
  if (db.sessions[token]) {
    return db.sessions[token];
  }
  const verified = verifySignedSessionToken(token);
  if (verified) {
    db.sessions[token] = verified;
    return verified;
  }
  return null;
}

interface AuthedRequest extends Request {
  userSession?: UserSession;
  workspace?: HomeWorkspace;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const session = getSessionFromReq(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const workspace = db.homes[session.homeId];
  if (!workspace) {
    res.status(404).json({ error: 'Home workspace not found.' });
    return;
  }
  req.userSession = session;
  req.workspace = workspace;
  next();
}

function isSecureRequest(req: Request): boolean {
  const xfProto = req.headers['x-forwarded-proto'];
  return req.secure || xfProto === 'https' || (Array.isArray(xfProto) && xfProto.includes('https'));
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const secure = isSecureRequest(req);
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: secure ? 'none' : 'lax',
    secure,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function buildAppState(session: UserSession, ws: HomeWorkspace): AppStatePayload {
  const now = new Date();
  // Expire any stale pending/sent commands automatically
  for (const cmd of ws.commands) {
    if ((cmd.status === 'pending' || cmd.status === 'sent') && isCommandExpired(cmd, now.getTime())) {
      cmd.status = 'expired';
      cmd.updatedAt = now.toISOString();
      cmd.errorMessage = 'Command expired before plug confirmed.';
    }
  }

  const forecast = generateForecast(ws.home, ws.devices, ws.dailyUsage, ws.weather, now);
  const whyHigher = buildWhyHigherBreakdown(ws.home, ws.devices, forecast, ws.weather);
  const ruleTips = generateRuleBasedTips(ws.home, ws.devices, forecast);
  const tips = ws.customTips && ws.customTips.length > 0 ? ws.customTips : ruleTips;

  const onlineDevices = ws.devices.filter((d) => d.connectionStatus !== 'offline');
  const activeDevices = ws.devices.filter((d) => d.isOn && d.connectionStatus !== 'offline');

  const totalCurrentAmps = round2(
    ws.devices.reduce((s, d) => s + (d.currentAmps ?? 0), 0)
  );
  const totalWatts = Math.round(
    ws.devices.reduce((s, d) => s + (d.watts ?? 0), 0)
  );
  const todayKwh = round2(ws.devices.reduce((s, d) => s + d.todayKwh, 0));
  const cycleKwh = round2(ws.devices.reduce((s, d) => s + d.cycleKwh, 0));

  const cycleBill = calculateBill(cycleKwh, ws.home.tariff);
  const todayEstimatedCost = estimateDeviceCostShare(
    todayKwh,
    Math.max(todayKwh, cycleKwh),
    cycleBill.energyCharge + cycleBill.taxAmount
  );

  const budget = Math.max(1, ws.home.monthlyBudget);
  const budgetUsedPercent = round2((cycleBill.totalBill / budget) * 100);
  const projectedBudgetPercent = round2((forecast.predictedTotalCost / budget) * 100);

  return {
    session,
    home: ws.home,
    devices: ws.devices,
    dailyUsage: ws.dailyUsage,
    commands: ws.commands.slice(0, 40),
    weather: ws.weather,
    forecast,
    whyHigher,
    alerts: ws.alerts,
    tips,
    totals: {
      activeDevicesCount: activeDevices.length,
      onlineDevicesCount: onlineDevices.length,
      totalCurrentAmps,
      totalWatts,
      todayKwh,
      todayEstimatedCost,
      cycleKwh,
      cycleCost: cycleBill.totalBill,
      budgetUsedPercent,
      projectedBudgetPercent,
      monitoredNotice:
        'Totals and forecasts reflect monitored smart-plug devices only, not unmonitored household circuits.',
    },
  };
}

function advanceSimulatorForHome(ws: HomeWorkspace, minutesStep = 1): void {
  const now = new Date();
  const istDate = formatIstDate(now);
  const nowIso = now.toISOString();

  for (const dev of ws.devices) {
    if (dev.sourceMode !== 'demo_simulator' || dev.connectionStatus === 'offline') {
      continue;
    }

    if (!dev.isOn) {
      dev.watts = 0;
      dev.currentAmps = 0;
      dev.lastUpdatedAt = nowIso;
      continue;
    }

    const meta = DEVICE_CATEGORY_CATALOG[dev.category];
    // Realistic subtle compressor / standby variance
    const jitter = 0.92 + Math.random() * 0.16;
    const watts = Math.max(4, Math.round(meta.defaultWatts * jitter));
    const amps = round2(watts / 230);
    const kwhIncrement = round2((watts / 1000) * (minutesStep / 60));

    dev.watts = watts;
    dev.currentAmps = amps;
    dev.todayKwh = round2(dev.todayKwh + kwhIncrement);
    dev.cycleKwh = round2(dev.cycleKwh + kwhIncrement);
    dev.lastUpdatedAt = nowIso;

    // Update daily aggregation
    const existingDaily = ws.dailyUsage.find((d) => d.plugId === dev.id && d.date === istDate);
    if (existingDaily) {
      existingDaily.kwh = round2(existingDaily.kwh + kwhIncrement);
      existingDaily.avgWatts = Math.round((existingDaily.avgWatts + watts) / 2);
    } else {
      ws.dailyUsage.push({
        date: istDate,
        plugId: dev.id,
        kwh: kwhIncrement,
        avgWatts: watts,
        missingIntervals: 0,
      });
    }

    const prevReading = ws.readings
      .filter((r) => r.plugId === dev.id)
      .slice(-1)[0];
    const nextCum = round2((prevReading?.energyKwh ?? 10) + kwhIncrement);

    ws.readings.push({
      id: `sim_${dev.id}_${now.getTime()}`,
      plugId: dev.id,
      timestamp: nowIso,
      istDate,
      watts,
      currentAmps: amps,
      energyKwh: nextCum,
      source: 'demo_simulator',
    });
  }

  // Keep readings bounded per home to keep JSON fast
  if (ws.readings.length > 2500) {
    ws.readings = ws.readings.slice(-2500);
  }
}

async function fetchOpenMeteoWeather(lat: number, lon: number): Promise<WeatherDay[] | null> {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
      lat
    )}&longitude=${encodeURIComponent(
      lon
    )}&daily=temperature_2m_max,temperature_2m_mean,relative_humidity_2m_mean&timezone=Asia%2FKolkata&past_days=30&forecast_days=16`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      daily?: {
        time: string[];
        temperature_2m_max: Array<number | null>;
        temperature_2m_mean: Array<number | null>;
        relative_humidity_2m_mean: Array<number | null>;
      };
    };

    if (!json.daily?.time) return null;
    return json.daily.time.map((date, idx) => ({
      date,
      tempMaxC: round2(json.daily?.temperature_2m_max?.[idx] ?? 31),
      tempMeanC: round2(json.daily?.temperature_2m_mean?.[idx] ?? 27.5),
      humidityPct: Math.round(json.daily?.relative_humidity_2m_mean?.[idx] ?? 58),
      source: 'open-meteo' as const,
    }));
  } catch {
    return null;
  }
}

function createApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Health route
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      timezone: 'Asia/Kolkata',
      services: {
        collectorBound: Boolean(process.env.COLLECTOR_URL),
        forecasterBound: Boolean(process.env.FORECASTER_URL),
      },
      supabaseConfigured: Boolean(getSupabaseConfig()),
    });
  });

  // --- AUTH ROUTES ---
  app.get('/api/auth/me', (req, res) => {
    const session = getSessionFromReq(req);
    res.json({ session: session ?? null });
  });

  app.post('/api/auth/demo', (req, res) => {
    let demoUser = db.users.find((u) => u.isDemo);
    if (!demoUser || !db.homes[demoUser.homeId]) {
      const initial = createInitialDatabase();
      demoUser = initial.users[0];
      if (!db.users.some((u) => u.isDemo)) {
        db.users.unshift(demoUser);
      }
      db.homes[demoUser.homeId] = initial.homes[demoUser.homeId];
    }
    const session: UserSession = {
      userId: demoUser.id,
      homeId: demoUser.homeId,
      name: demoUser.name,
      email: demoUser.email,
      isDemo: true,
    };
    const token = createSignedSessionToken(session);
    db.sessions[token] = session;
    saveDatabase(db);
    setSessionCookie(req, res, token);
    const ws = db.homes[demoUser.homeId];
    const payload = ws ? buildAppState(session, ws) : undefined;
    if (ws && getSupabaseConfig()) {
      void syncDemoDataToSupabase(ws, payload?.forecast, payload?.whyHigher.shapFactors).catch(() => {});
    }
    res.json({ session, token, state: payload });
  });

  app.post('/api/auth/signup', (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const homeName = String(req.body?.homeName ?? '').trim() || 'My Home';

    if (name.length < 2) {
      res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const userId = `user_${crypto.randomUUID().slice(0, 8)}`;
    const homeId = `home_${crypto.randomUUID().slice(0, 8)}`;
    const { hash, salt } = hashPassword(password);

    const seed = createEmptyHomeData(homeId, homeName, name, email);

    db.users.push({
      id: userId,
      homeId,
      name,
      email,
      passwordHash: hash,
      salt,
      isDemo: false,
    });
    db.homes[homeId] = { ...seed, customTips: null };

    const session: UserSession = {
      userId,
      homeId,
      name,
      email,
      isDemo: false,
    };
    const token = createSignedSessionToken(session);
    db.sessions[token] = session;
    saveDatabase(db);
    setSessionCookie(req, res, token);
    const ws = db.homes[homeId];
    res.status(201).json({ session, token, state: ws ? buildAppState(session, ws) : undefined });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) {
      res.status(400).json({ error: 'Please provide a valid email and password.' });
      return;
    }

    const user = db.users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const session: UserSession = {
      userId: user.id,
      homeId: user.homeId,
      name: user.name,
      email: user.email,
      isDemo: user.isDemo,
    };
    const token = createSignedSessionToken(session);
    db.sessions[token] = session;
    saveDatabase(db);
    setSessionCookie(req, res, token);
    const ws = db.homes[user.homeId];
    res.json({ session, token, state: ws ? buildAppState(session, ws) : undefined });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const newPassword = String(req.body?.newPassword ?? '');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }

    const user = db.users.find((u) => u.email === email);
    if (!user) {
      // Do not leak user existence unnecessarily, or return clear demo feedback
      res.status(404).json({ error: 'No account found for that email address.' });
      return;
    }
    const { hash, salt } = hashPassword(newPassword);
    user.passwordHash = hash;
    user.salt = salt;
    saveDatabase(db);
    res.json({ ok: true, message: 'Password updated. You can now sign in.' });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = getTokenFromReq(req);
    if (token) {
      delete db.sessions[token];
      saveDatabase(db);
    }
    const secure = isSecureRequest(req);
    res.clearCookie(SESSION_COOKIE, {
      path: '/',
      sameSite: secure ? 'none' : 'lax',
      secure,
    });
    res.json({ ok: true });
  });

  // --- AUTHENTICATED HOME WORKSPACE ROUTES ---
  app.get('/api/state', requireAuth, (req: AuthedRequest, res) => {
    res.json(buildAppState(req.userSession!, req.workspace!));
  });

  app.put('/api/home', requireAuth, (req: AuthedRequest, res) => {
    const ws = req.workspace!;
    const body = req.body as Partial<HomeConfig>;

    if (body.name !== undefined) {
      const trimmed = String(body.name).trim();
      if (trimmed.length < 2) {
        res.status(400).json({ error: 'Home name must be at least 2 characters.' });
        return;
      }
      ws.home.name = trimmed;
    }
    if (body.ownerName !== undefined) {
      ws.home.ownerName = String(body.ownerName).trim() || ws.home.ownerName;
    }
    if (body.city !== undefined) {
      ws.home.city = String(body.city).trim() || ws.home.city;
    }
    if (typeof body.latitude === 'number' && Number.isFinite(body.latitude)) {
      ws.home.latitude = body.latitude;
    }
    if (typeof body.longitude === 'number' && Number.isFinite(body.longitude)) {
      ws.home.longitude = body.longitude;
    }
    if (typeof body.billingCycleStartDay === 'number') {
      ws.home.billingCycleStartDay = Math.min(28, Math.max(1, Math.round(body.billingCycleStartDay)));
    }
    if (typeof body.monthlyBudget === 'number' && body.monthlyBudget > 0) {
      ws.home.monthlyBudget = round2(body.monthlyBudget);
    }
    if (Array.isArray(body.members)) {
      ws.home.members = body.members
        .filter((m) => m && typeof m.name === 'string' && m.name.trim().length > 0)
        .map((m, idx) => ({
          id: m.id || `m_${idx}_${Date.now()}`,
          name: m.name.trim(),
          role: m.role === 'Owner' ? 'Owner' : 'Member',
          email: String(m.email ?? '').trim(),
        }));
    }
    if (body.tariff) {
      const t = body.tariff;
      ws.home.tariff = {
        mode: t.mode === 'flat' ? 'flat' : 'slab',
        flatRatePerKwh: Math.max(0.1, Number(t.flatRatePerKwh) || ws.home.tariff.flatRatePerKwh),
        slabs: Array.isArray(t.slabs) && t.slabs.length > 0
          ? t.slabs.map((s, idx) => ({
              id: s.id || `slab_${idx + 1}`,
              upToKwh: s.upToKwh === null || s.upToKwh === undefined || Number(s.upToKwh) <= 0
                ? null
                : Number(s.upToKwh),
              ratePerKwh: Math.max(0, Number(s.ratePerKwh) || 0),
            }))
          : ws.home.tariff.slabs,
        fixedChargeMonthly: Math.max(0, Number(t.fixedChargeMonthly) || 0),
        taxPercent: Math.max(0, Math.min(50, Number(t.taxPercent) || 0)),
        currencySymbol: t.currencySymbol || '₹',
      };
    }

    ws.customTips = null; // Invalidate wording cache when tariff changes
    saveDatabase(db);
    res.json(buildAppState(req.userSession!, ws));
  });

  app.get('/api/weather', requireAuth, async (req: AuthedRequest, res) => {
    const ws = req.workspace!;
    const lat = Number(req.query.lat ?? ws.home.latitude);
    const lon = Number(req.query.lon ?? ws.home.longitude);
    const live = await fetchOpenMeteoWeather(lat, lon);
    if (live && live.length > 0) {
      ws.weather = live;
      saveDatabase(db);
      res.json({ weather: live, source: 'open-meteo' });
      return;
    }
    res.json({ weather: ws.weather, source: 'fallback' });
  });

  // --- SMART PLUGS CRUD ---
  app.post('/api/plugs', requireAuth, (req: AuthedRequest, res) => {
    const ws = req.workspace!;
    const name = String(req.body?.name ?? '').trim();
    const category = String(req.body?.category ?? 'other') as DeviceCategory;
    const room = String(req.body?.room ?? '').trim() || 'Living Room';
    const plugMaxAmps = Number(req.body?.plugMaxAmps ?? 10);
    const ratedAmpsInput = req.body?.ratedAmps;
    const customImageUrl = req.body?.imageUrl ? String(req.body.imageUrl) : undefined;

    if (name.length < 2) {
      res.status(400).json({ error: 'Device name must be at least 2 characters.' });
      return;
    }
    if (!(category in DEVICE_CATEGORY_CATALOG)) {
      res.status(400).json({ error: 'Invalid device category.' });
      return;
    }

    const meta = DEVICE_CATEGORY_CATALOG[category];
    const ratedAmps = Number.isFinite(Number(ratedAmpsInput)) && Number(ratedAmpsInput) > 0
      ? Number(ratedAmpsInput)
      : meta.defaultRatedAmps;
    const maxAmps = plugMaxAmps === 16 ? 16 : 10;
    const loadCompatible = ratedAmps <= maxAmps;

    const newPlug: SmartPlugDevice = {
      id: `plug_${crypto.randomUUID().slice(0, 8)}`,
      homeId: ws.home.id,
      name,
      category,
      room,
      imageUrl: customImageUrl || meta.imageUrl,
      isOn: false,
      connectionStatus: 'online',
      sourceMode: 'demo_simulator',
      plugMaxAmps: maxAmps,
      ratedAmps,
      loadCompatible,
      currentAmps: 0,
      watts: 0,
      todayKwh: 0,
      cycleKwh: 0,
      prevCycleKwh: 0,
      lastUpdatedAt: new Date().toISOString(),
    };

    ws.devices.push(newPlug);
    ws.customTips = null;
    saveDatabase(db);
    res.status(201).json({ plug: newPlug, state: buildAppState(req.userSession!, ws) });
  });

  app.patch('/api/plugs/:id', requireAuth, (req: AuthedRequest, res) => {
    const ws = req.workspace!;
    const plug = ws.devices.find((d) => d.id === req.params.id);
    if (!plug) {
      res.status(404).json({ error: 'Smart plug not found in your home.' });
      return;
    }

    if (req.body?.name !== undefined) {
      const name = String(req.body.name).trim();
      if (name.length < 2) {
        res.status(400).json({ error: 'Device name must be at least 2 characters.' });
        return;
      }
      plug.name = name;
    }
    if (req.body?.room !== undefined) {
      plug.room = String(req.body.room).trim() || plug.room;
    }
    if (req.body?.category !== undefined && req.body.category in DEVICE_CATEGORY_CATALOG) {
      const cat = req.body.category as DeviceCategory;
      plug.category = cat;
      plug.imageUrl = req.body.imageUrl || DEVICE_CATEGORY_CATALOG[cat].imageUrl;
    }
    if (req.body?.imageUrl !== undefined) {
      plug.imageUrl = String(req.body.imageUrl);
    }
    if (req.body?.plugMaxAmps !== undefined) {
      plug.plugMaxAmps = Number(req.body.plugMaxAmps) === 16 ? 16 : 10;
    }
    if (req.body?.ratedAmps !== undefined && Number(req.body.ratedAmps) > 0) {
      plug.ratedAmps = Number(req.body.ratedAmps);
    }
    plug.loadCompatible = plug.ratedAmps <= plug.plugMaxAmps;
    plug.lastUpdatedAt = new Date().toISOString();

    saveDatabase(db);
    res.json({ plug, state: buildAppState(req.userSession!, ws) });
  });

  app.delete('/api/plugs/:id', requireAuth, (req: AuthedRequest, res) => {
    const ws = req.workspace!;
    const idx = ws.devices.findIndex((d) => d.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Smart plug not found.' });
      return;
    }
    const [removed] = ws.devices.splice(idx, 1);
    ws.dailyUsage = ws.dailyUsage.filter((u) => u.plugId !== removed.id);
    ws.readings = ws.readings.filter((r) => r.plugId !== removed.id);
    ws.customTips = null;
    saveDatabase(db);
    res.json({ ok: true, state: buildAppState(req.userSession!, ws) });
  });

  // --- DEVICE DETAIL TELEMETRY SERIES ---
  app.get('/api/plugs/:id/readings', requireAuth, (req: AuthedRequest, res) => {
    const ws = req.workspace!;
    const plug = ws.devices.find((d) => d.id === req.params.id);
    if (!plug) {
      res.status(404).json({ error: 'Smart plug not found.' });
      return;
    }

    const hourly = ws.readings
      .filter((r) => r.plugId === plug.id)
      .slice(-24)
      .map((r) => ({
        label: new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).format(new Date(r.timestamp)),
        watts: r.watts ?? 0,
        amps: r.currentAmps ?? 0,
        energyKwh: r.energyKwh ?? 0,
      }));

    const daily = ws.dailyUsage
      .filter((d) => d.plugId === plug.id)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-7)
      .map((d) => ({
        label: new Date(`${d.date}T00:00:00+05:30`).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
        }),
        kwh: d.kwh,
        avgWatts: d.avgWatts,
      }));

    const monthly = ws.dailyUsage
      .filter((d) => d.plugId === plug.id)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-30)
      .map((d) => ({
        label: new Date(`${d.date}T00:00:00+05:30`).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
        }),
        kwh: d.kwh,
      }));

    res.json({ hourly, daily, monthly });
  });

  // --- CSV BACKUP IMPORT ---
  app.post('/api/plugs/:id/import-csv', requireAuth, (req: AuthedRequest, res) => {
    const ws = req.workspace!;
    const plug = ws.devices.find((d) => d.id === req.params.id);
    if (!plug) {
      res.status(404).json({ error: 'Smart plug not found.' });
      return;
    }

    const csvText = String(req.body?.csvText ?? '');
    const existingSet = new Set(
      ws.readings
        .filter((r) => r.plugId === plug.id)
        .map((r) => `${plug.id}::${new Date(r.timestamp).toISOString()}`)
    );

    const parsed = parseSmartPlugCsv(csvText, plug.id, existingSet);
    if (parsed.accepted.length > 0) {
      ws.readings.push(...parsed.accepted);
      // Fold accepted energy into dailyUsage carefully
      const grouped = new Map<string, PlugReading[]>();
      for (const r of parsed.accepted) {
        const list = grouped.get(r.istDate) ?? [];
        list.push(r);
        grouped.set(r.istDate, list);
      }
      for (const [istDate, list] of grouped.entries()) {
        const wattsVals = list.map((x) => x.watts).filter((w): w is number => w !== null);
        const avgW = wattsVals.length > 0 ? Math.round(wattsVals.reduce((a, b) => a + b, 0) / wattsVals.length) : 0;
        // Compute delta from energyKwh if multiple rows or fallback to watts estimate
        let kwhSum = 0;
        if (list.length >= 2) {
          const sorted = [...list].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
          for (let i = 1; i < sorted.length; i++) {
            const prev = sorted[i - 1].energyKwh;
            const curr = sorted[i].energyKwh;
            if (prev !== null && curr !== null) {
              kwhSum += curr >= prev ? curr - prev : curr; // handle counter reset
            }
          }
        }
        if (kwhSum <= 0 && avgW > 0) {
          kwhSum = round2((avgW / 1000) * list.length);
        }

        const existingDaily = ws.dailyUsage.find((d) => d.plugId === plug.id && d.date === istDate);
        if (existingDaily) {
          existingDaily.kwh = round2(existingDaily.kwh + kwhSum);
        } else {
          ws.dailyUsage.push({
            date: istDate,
            plugId: plug.id,
            kwh: round2(kwhSum),
            avgWatts: avgW,
            missingIntervals: 0,
          });
        }
      }
      saveDatabase(db);
    }

    res.json({
      acceptedCount: parsed.accepted.length,
      rejectedDuplicates: parsed.rejectedDuplicates,
      rejectedInvalid: parsed.rejectedInvalid,
      errors: parsed.errors,
      state: buildAppState(req.userSession!, ws),
    });
  });

  // --- ON/OFF COMMAND LIFECYCLE (pending -> sent -> confirmed | failed) ---
  app.post('/api/plugs/:id/command', requireAuth, (req: AuthedRequest, res) => {
    const ws = req.workspace!;
    const plug = ws.devices.find((d) => d.id === req.params.id);
    if (!plug) {
      res.status(404).json({ error: 'Smart plug not found.' });
      return;
    }

    // Rate limit check
    const nowMs = Date.now();
    const recent = (commandRateMap.get(ws.home.id) ?? []).filter((ts) => nowMs - ts < 60_000);
    if (recent.length >= MAX_COMMANDS_PER_MIN) {
      res.status(429).json({
        error: 'Too many switching commands in one minute. Please wait a few seconds.',
      });
      return;
    }
    recent.push(nowMs);
    commandRateMap.set(ws.home.id, recent);

    const targetState = req.body?.targetState === 'on' ? 'on' : 'off';
    const confirmedCritical = Boolean(req.body?.confirmedCritical);
    const simulateFailure = Boolean(req.body?.simulateFailure);

    const safety = evaluateDeviceToggleSafety(plug, targetState);
    if (!safety.allowed) {
      res.status(400).json({ error: safety.reason });
      return;
    }
    if (safety.requiresConfirmation && !confirmedCritical) {
      res.status(409).json({
        requiresConfirmation: true,
        confirmationTitle: safety.confirmationTitle,
        confirmationMessage: safety.confirmationMessage,
      });
      return;
    }

    const now = new Date();
    const cmd: DeviceCommand = {
      id: `cmd_${crypto.randomUUID().slice(0, 8)}`,
      plugId: plug.id,
      plugName: plug.name,
      targetState,
      status: 'pending',
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + COMMAND_TTL_MS).toISOString(),
      updatedAt: now.toISOString(),
      retryCount: 0,
    };

    ws.commands.unshift(cmd);
    saveDatabase(db);

    // Simulator adapter processes pending -> sent -> confirmed (never switches UI before confirmed!)
    setTimeout(() => {
      const targetCmd = ws.commands.find((c) => c.id === cmd.id);
      if (!targetCmd || isCommandExpired(targetCmd)) return;
      targetCmd.status = 'sent';
      targetCmd.updatedAt = new Date().toISOString();
      saveDatabase(db);

      setTimeout(async () => {
        const finalCmd = ws.commands.find((c) => c.id === cmd.id);
        const targetPlug = ws.devices.find((d) => d.id === plug.id);
        if (!finalCmd || !targetPlug) return;

        if (isCommandExpired(finalCmd)) {
          finalCmd.status = 'expired';
          finalCmd.errorMessage = 'Command expired before plug confirmed.';
          finalCmd.updatedAt = new Date().toISOString();
          saveDatabase(db);
          return;
        }

        if (simulateFailure) {
          finalCmd.status = 'failed';
          finalCmd.errorMessage = 'Plug did not acknowledge command within timeout.';
          finalCmd.updatedAt = new Date().toISOString();
          saveDatabase(db);
          return;
        }

        const collectorResult = await invokeCollectorCommand({
          plugId: targetPlug.id,
          targetState: finalCmd.targetState,
          expiresAt: finalCmd.expiresAt,
        });

        if (collectorResult && collectorResult.status !== 'confirmed') {
          finalCmd.status = collectorResult.status;
          finalCmd.errorMessage =
            collectorResult.status === 'expired'
              ? 'Command expired before plug confirmed.'
              : 'Plug did not acknowledge command within timeout.';
          finalCmd.updatedAt = new Date().toISOString();
          saveDatabase(db);
          return;
        }

        finalCmd.status = 'confirmed';
        finalCmd.updatedAt = new Date().toISOString();

        // Update device state ONLY after device confirms
        targetPlug.isOn = finalCmd.targetState === 'on';
        const meta = DEVICE_CATEGORY_CATALOG[targetPlug.category];
        if (targetPlug.isOn) {
          const watts = Math.round(meta.defaultWatts * 0.96);
          targetPlug.watts = watts;
          targetPlug.currentAmps = round2(watts / 230);
        } else {
          targetPlug.watts = 0;
          targetPlug.currentAmps = 0;
        }
        targetPlug.lastUpdatedAt = new Date().toISOString();
        saveDatabase(db);
      }, 450);
    }, 250);

    res.status(202).json({ command: cmd, state: buildAppState(req.userSession!, ws) });
  });

  app.post('/api/plugs/:id/command/:cmdId/retry', requireAuth, (req: AuthedRequest, res) => {
    const ws = req.workspace!;
    const cmd = ws.commands.find((c) => c.id === req.params.cmdId && c.plugId === req.params.id);
    const plug = ws.devices.find((d) => d.id === req.params.id);
    if (!cmd || !plug) {
      res.status(404).json({ error: 'Command not found.' });
      return;
    }

    if (!canRetryCommand(cmd)) {
      cmd.status = 'expired';
      cmd.errorMessage = 'Command expired and will not run late.';
      saveDatabase(db);
      res.status(400).json({ error: 'Command expired and cannot be retried.' });
      return;
    }

    cmd.status = 'sent';
    cmd.retryCount += 1;
    cmd.errorMessage = undefined;
    cmd.updatedAt = new Date().toISOString();
    saveDatabase(db);

    setTimeout(() => {
      if (isCommandExpired(cmd)) {
        cmd.status = 'expired';
        cmd.updatedAt = new Date().toISOString();
      } else {
        cmd.status = 'confirmed';
        cmd.updatedAt = new Date().toISOString();
        plug.isOn = cmd.targetState === 'on';
        const meta = DEVICE_CATEGORY_CATALOG[plug.category];
        plug.watts = plug.isOn ? meta.defaultWatts : 0;
        plug.currentAmps = plug.isOn ? round2(meta.defaultWatts / 230) : 0;
        plug.lastUpdatedAt = new Date().toISOString();
      }
      saveDatabase(db);
    }, 500);

    res.json({ command: cmd, state: buildAppState(req.userSession!, ws) });
  });

  app.post('/api/simulator/tick', requireAuth, async (req: AuthedRequest, res) => {
    const ws = req.workspace!;
    const activeIds = ws.devices.filter((d) => d.isOn && d.connectionStatus !== 'offline').map((d) => d.id);
    const collectorRecords = await invokeCollectorCollect(activeIds);

    if (collectorRecords && collectorRecords.length > 0) {
      for (const rec of collectorRecords) {
        const dev = ws.devices.find((d) => d.id === rec.plug_id);
        if (!dev) continue;
        const watts = rec.watts ?? dev.watts ?? 0;
        const amps = rec.current_amps ?? round2(watts / 230);
        const kwhInc = round2((watts / 1000) * (1 / 60));
        dev.watts = Math.round(watts);
        dev.currentAmps = amps;
        dev.todayKwh = round2(dev.todayKwh + kwhInc);
        dev.cycleKwh = round2(dev.cycleKwh + kwhInc);
        dev.lastUpdatedAt = rec.recorded_at;
        ws.readings.push({
          id: `col_${dev.id}_${Date.now()}`,
          plugId: dev.id,
          timestamp: rec.recorded_at,
          istDate: rec.ist_date,
          watts: dev.watts,
          currentAmps: amps,
          energyKwh: rec.energy_kwh,
          source: 'demo_simulator',
        });
      }
      if (ws.readings.length > 2500) {
        ws.readings = ws.readings.slice(-2500);
      }
    } else {
      advanceSimulatorForHome(ws, 1);
    }

    saveDatabase(db);
    res.json(buildAppState(req.userSession!, ws));
  });

  app.post('/api/forecast/refresh', requireAuth, async (req: AuthedRequest, res) => {
    const ws = req.workspace!;
    const dailyTotals = new Map<string, number>();
    for (const row of ws.dailyUsage) {
      dailyTotals.set(row.date, round2((dailyTotals.get(row.date) ?? 0) + row.kwh));
    }
    const dailySeries = Array.from(dailyTotals.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, kwh]) => ({ date, kwh }));

    const remoteForecast = await invokeForecasterPipeline({
      dailyUsage: dailySeries,
      weather: ws.weather,
      latitude: ws.home.latitude,
      longitude: ws.home.longitude,
    });

    res.json({
      source: remoteForecast ? 'forecaster-service' : 'built-in',
      remoteForecast,
      state: buildAppState(req.userSession!, ws),
    });
  });

  app.post('/api/admin/seed-demo', requireAuth, async (req: AuthedRequest, res) => {
    const demoUser = db.users.find((u) => u.isDemo) ?? db.users[0];
    const seed = createDemoSeedData(
      demoUser.homeId,
      demoUser.name,
      demoUser.email
    );
    db.homes[demoUser.homeId] = { ...seed, customTips: null };
    saveDatabase(db);

    const activeWs = db.homes[req.userSession!.homeId] ?? db.homes[demoUser.homeId];
    const appState = buildAppState(req.userSession!, activeWs);
    const supabase = await syncDemoDataToSupabase(
      db.homes[demoUser.homeId],
      appState.forecast,
      appState.whyHigher.shapFactors
    ).catch((err) => ({
      synced: false,
      reason: err instanceof Error ? err.message : 'Supabase sync failed',
    }));

    res.json({
      ok: true,
      local: {
        devices: seed.devices.length,
        dailyUsage: seed.dailyUsage.length,
        readings: seed.readings.length,
        commands: seed.commands.length,
        alerts: seed.alerts.length,
      },
      supabase,
      state: appState,
    });
  });

  // --- ALERTS ---
  app.patch('/api/alerts/:id', requireAuth, (req: AuthedRequest, res) => {
    const ws = req.workspace!;
    const alert = ws.alerts.find((a) => a.id === req.params.id);
    if (!alert) {
      res.status(404).json({ error: 'Alert not found.' });
      return;
    }
    alert.read = Boolean(req.body?.read);
    saveDatabase(db);
    res.json({ alert, state: buildAppState(req.userSession!, ws) });
  });

  app.post('/api/alerts/mark-all-read', requireAuth, (req: AuthedRequest, res) => {
    const ws = req.workspace!;
    for (const a of ws.alerts) {
      a.read = true;
    }
    saveDatabase(db);
    res.json(buildAppState(req.userSession!, ws));
  });

  // --- GEMINI SERVER-SIDE SAVING TIPS WORDING (with rule-based fallback) ---
  app.post('/api/tips/wording', requireAuth, async (req: AuthedRequest, res) => {
    const ws = req.workspace!;
    const forecast = generateForecast(ws.home, ws.devices, ws.dailyUsage, ws.weather, new Date());
    const baseTips = generateRuleBasedTips(ws.home, ws.devices, forecast);

    if (baseTips.length === 0) {
      ws.customTips = [];
      saveDatabase(db);
      res.json({
        tips: [],
        usedGemini: false,
        note: 'Add at least one smart plug to generate tailored energy-saving tips.',
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      ws.customTips = baseTips;
      saveDatabase(db);
      res.json({ tips: baseTips, usedGemini: false, note: 'Rule-based tips shown (GEMINI_API_KEY not configured).' });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const promptPayload = baseTips.map((t) => ({
        id: t.id,
        title: t.title,
        description: t.description,
        estimatedMonthlyKwhSaved: t.estimatedMonthlyKwhSaved,
        estimatedMonthlyCostSaved: t.estimatedMonthlyCostSaved,
        assumption: t.assumption,
      }));

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Rewrite the title and description for each electricity-saving tip below so they are clear, practical, and encouraging for a household in ${ws.home.city}. Do NOT alter any numbers, kWh values, currency amounts, or assumptions—keep those exact.\n\nTips JSON:\n${JSON.stringify(promptPayload)}`,
        config: {
          systemInstruction:
            'You are a concise home energy advisor. Improve readability of the provided tips without changing any numerical values or assumptions.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                title: { type: Type.STRING },
                description: { type: Type.STRING },
              },
              required: ['id', 'title', 'description'],
            },
          },
        },
      });

      const rawText = (response.text ?? '[]').trim();
      const rewritten = JSON.parse(rawText) as Array<{ id: string; title: string; description: string }>;

      const merged: SavingTip[] = baseTips.map((tip) => {
        const match = rewritten.find((r) => r.id === tip.id);
        if (!match) return tip;
        return {
          ...tip,
          title: match.title || tip.title,
          description: match.description || tip.description,
          source: 'gemini',
        };
      });

      ws.customTips = merged;
      saveDatabase(db);
      res.json({ tips: merged, usedGemini: true });
    } catch {
      ws.customTips = baseTips;
      saveDatabase(db);
      res.json({
        tips: baseTips,
        usedGemini: false,
        note: 'Gemini wording unavailable right now; showing deterministic rule-based tips.',
      });
    }
  });

  return app;
}

export const app = createApp();
export default app;

async function startLocalServer(): Promise<void> {
  // Background 60-second simulator polling loop for local standalone mode
  setInterval(() => {
    for (const ws of Object.values(db.homes)) {
      advanceSimulatorForHome(ws, 1);
    }
    saveDatabase(db);
  }, 60_000);

  // Mount Vite middleware in dev, or serve dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BillSight server listening on http://0.0.0.0:${PORT}`);
  });
}

if (!isVercelRuntime) {
  startLocalServer().catch((err) => {
    console.error('Failed to start BillSight server:', err);
    process.exit(1);
  });
}
