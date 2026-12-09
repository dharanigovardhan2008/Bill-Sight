import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBill, estimateDeviceCostShare, formatIstDate, processEnergyReadings } from './tariff';
import { parseSmartPlugCsv } from './csv';
import { canRetryCommand, evaluateDeviceToggleSafety, isCommandExpired } from './control';
import { buildWhyHigherBreakdown, generateForecast, generateRuleBasedTips } from './forecasting';
import { DailyDeviceUsage, HomeConfig, PlugReading, SmartPlugDevice, TariffConfig, WeatherDay } from './types';

const sampleSlabTariff: TariffConfig = {
  mode: 'slab',
  flatRatePerKwh: 7.5,
  slabs: [
    { id: 's1', upToKwh: 100, ratePerKwh: 4.5 },
    { id: 's2', upToKwh: 200, ratePerKwh: 6.5 },
    { id: 's3', upToKwh: null, ratePerKwh: 8.5 },
  ],
  fixedChargeMonthly: 120,
  taxPercent: 5,
  currencySymbol: '₹',
};

test('calculateBill applies slab rates to total household units + fixed + tax', () => {
  // 250 kWh: 100*4.5 (450) + 100*6.5 (650) + 50*8.5 (425) = 1525 energy
  // + 120 fixed = 1645 subtotal; + 5% tax (82.25) = 1727.25
  const bill = calculateBill(250, sampleSlabTariff);
  assert.equal(bill.energyCharge, 1525);
  assert.equal(bill.fixedCharge, 120);
  assert.equal(bill.taxAmount, 82.25);
  assert.equal(bill.totalBill, 1727.25);
  assert.equal(bill.marginalRatePerKwh, 8.5);
  assert.equal(bill.slabBreakdown.length, 3);
});

test('calculateBill handles flat tariff mode', () => {
  const flatTariff: TariffConfig = { ...sampleSlabTariff, mode: 'flat', flatRatePerKwh: 8 };
  const bill = calculateBill(100, flatTariff);
  // 800 + 120 = 920 + 5% (46) = 966
  assert.equal(bill.energyCharge, 800);
  assert.equal(bill.totalBill, 966);
});

test('estimateDeviceCostShare allocates proportionally without negative values', () => {
  const share = estimateDeviceCostShare(50, 200, 1000);
  assert.equal(share, 250);
  assert.equal(estimateDeviceCostShare(10, 0, 1000), 0);
});

test('processEnergyReadings deduplicates timestamps, handles counter resets, and counts missing values', () => {
  const readings: PlugReading[] = [
    { id: '1', plugId: 'p1', timestamp: '2026-11-10T06:00:00Z', istDate: '2026-11-10', watts: 100, currentAmps: 0.4, energyKwh: 10.0, source: 'demo_simulator' },
    { id: '2', plugId: 'p1', timestamp: '2026-11-10T06:00:00Z', istDate: '2026-11-10', watts: 100, currentAmps: 0.4, energyKwh: 10.0, source: 'demo_simulator' }, // duplicate
    { id: '3', plugId: 'p1', timestamp: '2026-11-10T07:00:00Z', istDate: '2026-11-10', watts: 120, currentAmps: 0.5, energyKwh: 11.5, source: 'demo_simulator' }, // +1.5
    { id: '4', plugId: 'p1', timestamp: '2026-11-10T08:00:00Z', istDate: '2026-11-10', watts: null, currentAmps: null, energyKwh: null, source: 'demo_simulator' }, // missing
    { id: '5', plugId: 'p1', timestamp: '2026-11-10T09:00:00Z', istDate: '2026-11-10', watts: 110, currentAmps: 0.45, energyKwh: 0.8, source: 'demo_simulator' }, // counter reset -> +0.8
  ];
  const res = processEnergyReadings(readings);
  assert.equal(res.duplicateCount, 1);
  assert.equal(res.missingCount, 1);
  assert.equal(res.resetCount, 1);
  assert.equal(res.totalDeltaKwh, 2.3);
});

test('formatIstDate converts UTC timestamp cleanly to Asia/Kolkata calendar date', () => {
  // 2026-11-10T20:00:00Z is 2026-11-11 01:30 IST
  assert.equal(formatIstDate('2026-11-10T20:00:00Z'), '2026-11-11');
});

test('parseSmartPlugCsv accepts valid rows and rejects duplicates and invalid values', () => {
  const csv = [
    'timestamp,watts,current_amps,energy_kwh',
    '2026-11-12T10:00:00+05:30,150,0.65,12.4',
    '2026-11-12T10:00:00+05:30,150,0.65,12.4', // duplicate in CSV
    'not-a-date,120,0.5,12.8',               // invalid timestamp
    '2026-11-12T11:00:00+05:30,-50,0.2,13.0',  // negative watts
    '2026-11-12T12:00:00+05:30,200,0.85,12.6',
  ].join('\n');

  const existing = new Set(['p1::2026-11-12T06:30:00.000Z']); // 12:00 IST already exists
  const res = parseSmartPlugCsv(csv, 'p1', existing);
  assert.equal(res.accepted.length, 1);
  assert.equal(res.rejectedDuplicates, 2);
  assert.equal(res.rejectedInvalid, 2);
});

test('evaluateDeviceToggleSafety enforces fridge/router confirmation and blocks incompatible high-power load', () => {
  const basePlug: SmartPlugDevice = {
    id: 'p1',
    homeId: 'h1',
    name: 'Kitchen Fridge',
    category: 'refrigerator',
    room: 'Kitchen',
    imageUrl: '',
    isOn: true,
    connectionStatus: 'online',
    sourceMode: 'demo_simulator',
    plugMaxAmps: 10,
    ratedAmps: 1.4,
    loadCompatible: true,
    currentAmps: 1.1,
    watts: 160,
    todayKwh: 1.5,
    cycleKwh: 22,
    prevCycleKwh: 21,
    lastUpdatedAt: new Date().toISOString(),
  };

  const fridgeOff = evaluateDeviceToggleSafety(basePlug, 'off');
  assert.equal(fridgeOff.allowed, true);
  assert.equal(fridgeOff.requiresConfirmation, true);

  const routerOff = evaluateDeviceToggleSafety({ ...basePlug, category: 'wifi_router', name: 'Router' }, 'off');
  assert.equal(routerOff.allowed, true);
  assert.equal(routerOff.requiresConfirmation, true);
  assert.match(routerOff.confirmationMessage ?? '', /remote control/i);

  const heater = evaluateDeviceToggleSafety(
    { ...basePlug, category: 'water_heater', name: 'Bathroom Geyser', ratedAmps: 14.5, loadCompatible: false },
    'on'
  );
  assert.equal(heater.allowed, false);
  assert.match(heater.reason ?? '', /exceeding this smart plug/i);
});

test('command expiry and retry eligibility work as expected', () => {
  const now = Date.now();
  assert.equal(
    isCommandExpired({ expiresAt: new Date(now - 1000).toISOString(), status: 'pending' }, now),
    true
  );
  assert.equal(
    canRetryCommand({
      id: 'c1',
      plugId: 'p1',
      plugName: 'TV',
      targetState: 'off',
      status: 'failed',
      createdAt: new Date(now - 5000).toISOString(),
      expiresAt: new Date(now + 20000).toISOString(),
      updatedAt: new Date(now - 2000).toISOString(),
      retryCount: 0,
    }, now),
    true
  );
});

test('generateForecast uses baseline when <14 days and ML ensemble when >=14 days', () => {
  const home: HomeConfig = {
    id: 'h1',
    name: 'Test Home',
    ownerName: 'Asha',
    ownerEmail: 'asha@example.com',
    city: 'Bengaluru',
    latitude: 12.97,
    longitude: 77.59,
    timezone: 'Asia/Kolkata',
    billingCycleStartDay: 1,
    monthlyBudget: 2500,
    members: [],
    tariff: sampleSlabTariff,
    hardwareStatus: { model: null, collectorConnected: false, physicalSwitchNotice: '' },
  };
  const devices: SmartPlugDevice[] = [
    {
      id: 'p1',
      homeId: 'h1',
      name: 'Living Room AC',
      category: 'ac',
      room: 'Living Room',
      imageUrl: '',
      isOn: true,
      connectionStatus: 'online',
      sourceMode: 'demo_simulator',
      plugMaxAmps: 16,
      ratedAmps: 8.5,
      loadCompatible: true,
      currentAmps: 6.2,
      watts: 1420,
      todayKwh: 5.5,
      cycleKwh: 85,
      prevCycleKwh: 140,
      lastUpdatedAt: '2026-11-15T10:00:00Z',
    },
  ];
  const refDate = new Date('2026-11-15T12:00:00+05:30');
  const shortUsage: DailyDeviceUsage[] = Array.from({ length: 5 }, (_, i) => ({
    date: `2026-11-${String(11 + i).padStart(2, '0')}`,
    plugId: 'p1',
    kwh: 8,
    avgWatts: 333,
    missingIntervals: 0,
  }));
  const weather: WeatherDay[] = Array.from({ length: 30 }, (_, i) => ({
    date: `2026-11-${String(i + 1).padStart(2, '0')}`,
    tempMaxC: 32,
    tempMeanC: 29,
    humidityPct: 60,
    source: 'fallback',
  }));

  const shortForecast = generateForecast(home, devices, shortUsage, weather, refDate);
  assert.equal(shortForecast.method, 'baseline_daily_avg');
  assert.ok(shortForecast.limitedHistoryNotice !== null);

  const longUsage: DailyDeviceUsage[] = Array.from({ length: 24 }, (_, i) => {
    const d = new Date('2026-10-23T00:00:00+05:30');
    d.setDate(d.getDate() + i);
    return {
      date: d.toISOString().slice(0, 10),
      plugId: 'p1',
      kwh: 7.5 + (i % 4),
      avgWatts: 340,
      missingIntervals: 0,
    };
  });
  const mlForecast = generateForecast(home, devices, longUsage, weather, refDate);
  assert.equal(mlForecast.method, 'ml_ensemble');
  assert.equal(mlForecast.modelComparison.length, 3);

  const why = buildWhyHigherBreakdown(home, devices, mlForecast, weather);
  assert.ok(why.deviceDeltas.length === 1);
  assert.ok(why.shapFactors.length >= 3);
  assert.match(why.shapDisclaimer, /not proven physical cause/i);

  const tips = generateRuleBasedTips(home, devices, mlForecast);
  assert.ok(tips.length >= 1);
  assert.ok(tips[0].assumption.length > 10);
});

import {
  buildDeviceMiniSparkline,
  buildLivePowerSparkline,
  computeLiveShareSegments,
  formatInr,
  sortAndFilterPlugs,
} from './format';

test('formatInr formats Indian grouping cleanly', () => {
  assert.equal(formatInr(2689), '₹2,689');
  assert.equal(formatInr(123456), '₹1,23,456');
  assert.equal(formatInr(13.28, 2), '₹13.28');
});

test('sparklines stay flat at zero when live power and today usage are zero', () => {
  assert.deepEqual(
    buildLivePowerSparkline(0),
    Array.from({ length: 20 }, () => 0)
  );
  const offPlug: SmartPlugDevice = {
    id: 'p_new',
    homeId: 'h',
    name: 'Living Room Fan',
    category: 'table_fan',
    room: 'Living Room',
    imageUrl: '',
    isOn: false,
    connectionStatus: 'online',
    sourceMode: 'demo_simulator',
    plugMaxAmps: 10,
    ratedAmps: 0.25,
    loadCompatible: true,
    currentAmps: 0,
    watts: 0,
    todayKwh: 0,
    cycleKwh: 0,
    prevCycleKwh: 0,
    lastUpdatedAt: '',
  };
  assert.deepEqual(
    buildDeviceMiniSparkline(offPlug),
    Array.from({ length: 16 }, () => 0)
  );
});

test('sortAndFilterPlugs defaults to highest live power first and filters by room/search', () => {
  const sample: SmartPlugDevice[] = [
    {
      id: 'p1', homeId: 'h', name: 'Router', category: 'wifi_router', room: 'Living Room',
      imageUrl: '', isOn: true, connectionStatus: 'online', sourceMode: 'demo_simulator',
      plugMaxAmps: 10, ratedAmps: 0.12, loadCompatible: true, currentAmps: 0.06, watts: 13,
      todayKwh: 0.3, cycleKwh: 7.4, prevCycleKwh: 9.8, lastUpdatedAt: ''
    },
    {
      id: 'p2', homeId: 'h', name: 'Master Bedroom AC', category: 'ac', room: 'Bedroom',
      imageUrl: '', isOn: true, connectionStatus: 'online', sourceMode: 'demo_simulator',
      plugMaxAmps: 16, ratedAmps: 8.4, loadCompatible: true, currentAmps: 6.46, watts: 1485,
      todayKwh: 7.2, cycleKwh: 112.4, prevCycleKwh: 118.2, lastUpdatedAt: ''
    },
    {
      id: 'p3', homeId: 'h', name: 'Washer', category: 'washing_machine', room: 'Utility',
      imageUrl: '', isOn: false, connectionStatus: 'online', sourceMode: 'demo_simulator',
      plugMaxAmps: 16, ratedAmps: 4.5, loadCompatible: true, currentAmps: 0, watts: 0,
      todayKwh: 0.85, cycleKwh: 14.6, prevCycleKwh: 17.0, lastUpdatedAt: ''
    },
  ];
  const sorted = sortAndFilterPlugs(sample, { room: 'All', search: '', sortBy: 'power' });
  assert.equal(sorted[0].id, 'p2');
  assert.equal(sorted[1].id, 'p1');
  assert.equal(sorted[2].id, 'p3');

  const shares = computeLiveShareSegments(sample);
  assert.equal(shares[0].id, 'p2');
  assert.equal(shares[0].pct, 99);
});

import { APP_FONT_OPTIONS, resolveFontOption } from './fonts';
import { buildServiceUrl } from '../server/serviceBindings';

test('APP_FONT_OPTIONS exposes all 12 curated fonts and resolves defaults safely', () => {
  assert.equal(APP_FONT_OPTIONS.length, 12);
  assert.equal(resolveFontOption('poppins').label, 'Poppins');
  assert.equal(resolveFontOption('unknown-font').id, 'geist');
});

test('buildServiceUrl safely joins bound service base URL and endpoint path', () => {
  assert.equal(buildServiceUrl(undefined, 'collect'), null);
  assert.equal(buildServiceUrl('   ', 'forecast'), null);
  assert.equal(
    buildServiceUrl('https://collector.internal', '/collect')?.toString(),
    'https://collector.internal/collect'
  );
  assert.equal(
    buildServiceUrl('http://127.0.0.1:4102/', 'forecast')?.toString(),
    'http://127.0.0.1:4102/forecast'
  );
});

import { createDemoSeedData, createEmptyHomeData } from '../server/demoSeed';
import {
  buildSupabaseDemoPayloads,
  deterministicUuid,
  getSupabaseConfig,
} from '../server/supabaseSync';

test('getSupabaseConfig ignores placeholder env values and accepts real credentials', () => {
  assert.equal(getSupabaseConfig({}), null);
  assert.equal(
    getSupabaseConfig({
      SUPABASE_URL: 'https://YOUR_PROJECT.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'YOUR_SERVER_ONLY_SERVICE_ROLE_KEY',
    }),
    null
  );
  const cfg = getSupabaseConfig({
    SUPABASE_URL: 'https://abcxyz.supabase.co/',
    SUPABASE_SERVICE_ROLE_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
  });
  assert.equal(cfg?.url, 'https://abcxyz.supabase.co');
});

test('buildSupabaseDemoPayloads maps full demo dataset into valid Supabase table rows', () => {
  const bundle = createDemoSeedData('home_demo_indiranagar', 'Ananya Sharma', 'demo@billsight.app');
  const ownerUuid = deterministicUuid('demo-owner');
  const payloads = buildSupabaseDemoPayloads(bundle, ownerUuid);

  assert.equal(payloads.homeRow.name, 'Indiranagar Apartment');
  assert.equal(payloads.memberRows.length, 2);
  assert.equal(payloads.plugRows.length, 9);
  assert.equal(payloads.commandRows.length, 2);
  assert.equal(payloads.alertRows.length, 3);
  assert.ok(payloads.readingRows.length >= 400);
  assert.match(payloads.homeUuid, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('createEmptyHomeData initializes new accounts with zero demo devices, readings, alerts, or extra members', () => {
  const empty = createEmptyHomeData('home_new_1', 'Koramangala Flat', 'Priya Nair', 'priya@example.com');
  assert.equal(empty.home.name, 'Koramangala Flat');
  assert.equal(empty.home.members.length, 1);
  assert.equal(empty.home.members[0].email, 'priya@example.com');
  assert.equal(empty.devices.length, 0);
  assert.equal(empty.dailyUsage.length, 0);
  assert.equal(empty.readings.length, 0);
  assert.equal(empty.commands.length, 0);
  assert.equal(empty.weather.length, 0);
  assert.equal(empty.alerts.length, 0);

  const forecast = generateForecast(empty.home, empty.devices, empty.dailyUsage, empty.weather);
  assert.equal(forecast.actualKwhToDate, 0);
  assert.equal(forecast.predictedTotalKwh, 0);
  assert.ok(Number.isFinite(forecast.predictedTotalCost));

  const why = buildWhyHigherBreakdown(empty.home, empty.devices, forecast, empty.weather);
  assert.equal(why.deviceDeltas.length, 0);
  assert.equal(why.shapFactors.length, 0);
  assert.match(why.plainSummary, /No smart plugs have been added yet/i);

  const tips = generateRuleBasedTips(empty.home, empty.devices, forecast);
  assert.equal(tips.length, 0);
});


