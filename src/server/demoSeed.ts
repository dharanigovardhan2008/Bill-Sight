import {
  AlertItem,
  DEVICE_CATEGORY_CATALOG,
  DailyDeviceUsage,
  DeviceCommand,
  HomeConfig,
  PlugReading,
  SmartPlugDevice,
  WeatherDay,
} from '../lib/types';
import { formatIstDate, round2 } from '../lib/tariff';

export function createEmptyHomeData(
  homeId: string,
  homeName: string,
  ownerName: string,
  ownerEmail: string
): {
  home: HomeConfig;
  devices: SmartPlugDevice[];
  dailyUsage: DailyDeviceUsage[];
  readings: PlugReading[];
  commands: DeviceCommand[];
  weather: WeatherDay[];
  alerts: AlertItem[];
} {
  const home: HomeConfig = {
    id: homeId,
    name: homeName.trim() || 'My Home',
    ownerName,
    ownerEmail,
    city: 'Bengaluru',
    latitude: 12.9716,
    longitude: 77.5946,
    timezone: 'Asia/Kolkata',
    billingCycleStartDay: 1,
    monthlyBudget: 2500,
    members: [{ id: 'm1', name: ownerName, role: 'Owner', email: ownerEmail }],
    tariff: {
      mode: 'slab',
      flatRatePerKwh: 7.2,
      slabs: [
        { id: 'slab_1', upToKwh: 100, ratePerKwh: 4.75 },
        { id: 'slab_2', upToKwh: 200, ratePerKwh: 6.75 },
        { id: 'slab_3', upToKwh: null, ratePerKwh: 8.65 },
      ],
      fixedChargeMonthly: 135,
      taxPercent: 5,
      currencySymbol: '₹',
    },
    hardwareStatus: {
      model: null,
      collectorConnected: false,
      physicalSwitchNotice:
        'No smart plugs added yet. Add your first smart plug to monitor live wattage and cycle costs.',
    },
  };

  return {
    home,
    devices: [],
    dailyUsage: [],
    readings: [],
    commands: [],
    weather: [],
    alerts: [],
  };
}

export function createDemoSeedData(homeId: string, ownerName: string, ownerEmail: string, now = new Date()): {
  home: HomeConfig;
  devices: SmartPlugDevice[];
  dailyUsage: DailyDeviceUsage[];
  readings: PlugReading[];
  commands: DeviceCommand[];
  weather: WeatherDay[];
  alerts: AlertItem[];
} {
  const home: HomeConfig = {
    id: homeId,
    name: 'Indiranagar Apartment',
    ownerName,
    ownerEmail,
    city: 'Bengaluru',
    latitude: 12.9716,
    longitude: 77.5946,
    timezone: 'Asia/Kolkata',
    billingCycleStartDay: 1,
    monthlyBudget: 2600,
    members: [
      { id: 'm1', name: ownerName, role: 'Owner', email: ownerEmail },
      { id: 'm2', name: 'Rohan Kulkarni', role: 'Member', email: 'rohan@billsight.demo' },
    ],
    tariff: {
      mode: 'slab',
      flatRatePerKwh: 7.2,
      slabs: [
        { id: 'slab_1', upToKwh: 100, ratePerKwh: 4.75 },
        { id: 'slab_2', upToKwh: 200, ratePerKwh: 6.75 },
        { id: 'slab_3', upToKwh: null, ratePerKwh: 8.65 },
      ],
      fixedChargeMonthly: 135,
      taxPercent: 5,
      currencySymbol: '₹',
    },
    hardwareStatus: {
      model: null,
      collectorConnected: false,
      physicalSwitchNotice:
        'Using Demo Simulator until your smart plug model is connected. Physical buttons or vendor apps on real hardware can still toggle outlets unless disabled in vendor settings.',
    },
  };

  const nowIso = now.toISOString();

  // 9 plugs totaling 1,875 W live (6 of 9 plugs on), 13.28 kWh today, 245.6 kWh this cycle
  const devices: SmartPlugDevice[] = [
    {
      id: 'plug_ac_master',
      homeId,
      name: 'Master Bedroom AC',
      category: 'ac',
      room: 'Bedroom',
      imageUrl: DEVICE_CATEGORY_CATALOG.ac.imageUrl,
      isOn: true,
      connectionStatus: 'online',
      sourceMode: 'demo_simulator',
      plugMaxAmps: 16,
      ratedAmps: 8.4,
      loadCompatible: true,
      currentAmps: 6.46,
      watts: 1485,
      todayKwh: 7.2,
      cycleKwh: 112.4,
      prevCycleKwh: 118.2,
      lastUpdatedAt: nowIso,
    },
    {
      id: 'plug_fridge',
      homeId,
      name: 'Kitchen Refrigerator',
      category: 'refrigerator',
      room: 'Kitchen',
      imageUrl: DEVICE_CATEGORY_CATALOG.refrigerator.imageUrl,
      isOn: true,
      connectionStatus: 'online',
      sourceMode: 'demo_simulator',
      plugMaxAmps: 10,
      ratedAmps: 1.4,
      loadCompatible: true,
      currentAmps: 0.66,
      watts: 152,
      todayKwh: 1.9,
      cycleKwh: 38.6,
      prevCycleKwh: 42.5,
      lastUpdatedAt: nowIso,
    },
    {
      id: 'plug_tv',
      homeId,
      name: 'Living Room OLED TV',
      category: 'tv',
      room: 'Living Room',
      imageUrl: DEVICE_CATEGORY_CATALOG.tv.imageUrl,
      isOn: true,
      connectionStatus: 'online',
      sourceMode: 'demo_simulator',
      plugMaxAmps: 10,
      ratedAmps: 0.7,
      loadCompatible: true,
      currentAmps: 0.51,
      watts: 117,
      todayKwh: 0.6,
      cycleKwh: 16.4,
      prevCycleKwh: 17.8,
      lastUpdatedAt: nowIso,
    },
    {
      id: 'plug_router',
      homeId,
      name: 'Hallway Wi-Fi Router',
      category: 'wifi_router',
      room: 'Living Room',
      imageUrl: DEVICE_CATEGORY_CATALOG.wifi_router.imageUrl,
      isOn: true,
      connectionStatus: 'online',
      sourceMode: 'demo_simulator',
      plugMaxAmps: 10,
      ratedAmps: 0.12,
      loadCompatible: true,
      currentAmps: 0.06,
      watts: 13,
      todayKwh: 0.3,
      cycleKwh: 7.4,
      prevCycleKwh: 9.8,
      lastUpdatedAt: nowIso,
    },
    {
      id: 'plug_purifier',
      homeId,
      name: 'Bedroom Air Purifier',
      category: 'air_purifier',
      room: 'Bedroom',
      imageUrl: DEVICE_CATEGORY_CATALOG.air_purifier.imageUrl,
      isOn: true,
      connectionStatus: 'online',
      sourceMode: 'demo_simulator',
      plugMaxAmps: 10,
      ratedAmps: 0.25,
      loadCompatible: true,
      currentAmps: 0.17,
      watts: 40,
      todayKwh: 0.5,
      cycleKwh: 11.8,
      prevCycleKwh: 13.4,
      lastUpdatedAt: nowIso,
    },
    {
      id: 'plug_laptop',
      homeId,
      name: 'Study Work Desk',
      category: 'laptop',
      room: 'Study',
      imageUrl: DEVICE_CATEGORY_CATALOG.laptop.imageUrl,
      isOn: true,
      connectionStatus: 'online',
      sourceMode: 'demo_simulator',
      plugMaxAmps: 10,
      ratedAmps: 0.4,
      loadCompatible: true,
      currentAmps: 0.3,
      watts: 68,
      todayKwh: 0.48,
      cycleKwh: 13.2,
      prevCycleKwh: 14.9,
      lastUpdatedAt: nowIso,
    },
    {
      id: 'plug_washer',
      homeId,
      name: 'Utility Washing Machine',
      category: 'washing_machine',
      room: 'Utility',
      imageUrl: DEVICE_CATEGORY_CATALOG.washing_machine.imageUrl,
      isOn: false,
      connectionStatus: 'online',
      sourceMode: 'demo_simulator',
      plugMaxAmps: 16,
      ratedAmps: 4.5,
      loadCompatible: true,
      currentAmps: 0,
      watts: 0,
      todayKwh: 0.85,
      cycleKwh: 14.6,
      prevCycleKwh: 17.0,
      lastUpdatedAt: nowIso,
    },
    {
      id: 'plug_geyser',
      homeId,
      name: 'Bathroom Water Heater',
      category: 'water_heater',
      room: 'Bathroom',
      imageUrl: DEVICE_CATEGORY_CATALOG.water_heater.imageUrl,
      isOn: false,
      connectionStatus: 'online',
      sourceMode: 'demo_simulator',
      plugMaxAmps: 10,
      ratedAmps: 14.5,
      loadCompatible: false,
      currentAmps: 0,
      watts: 0,
      todayKwh: 1.45,
      cycleKwh: 29.8,
      prevCycleKwh: 31.2,
      lastUpdatedAt: nowIso,
    },
    {
      id: 'plug_lamp',
      homeId,
      name: 'Living Room Floor Lamp',
      category: 'led_bulb',
      room: 'Living Room',
      imageUrl: DEVICE_CATEGORY_CATALOG.led_bulb.imageUrl,
      isOn: false,
      connectionStatus: 'online',
      sourceMode: 'demo_simulator',
      plugMaxAmps: 10,
      ratedAmps: 0.1,
      loadCompatible: true,
      currentAmps: 0,
      watts: 0,
      todayKwh: 0.0,
      cycleKwh: 1.4,
      prevCycleKwh: 1.8,
      lastUpdatedAt: nowIso,
    },
  ];

  const dailyUsage: DailyDeviceUsage[] = [];
  const weather: WeatherDay[] = [];
  const readings: PlugReading[] = [];

  for (let daysAgo = 44; daysAgo >= 0; daysAgo -= 1) {
    const d = new Date(now.getTime() - daysAgo * 86_400_000);
    const dateStr = formatIstDate(d);
    const dow = d.getDay();
    const isWeekend = dow === 0 || dow === 6;
    const tempMean = round2(27.5 + Math.sin(daysAgo * 0.25) * 2.8 + (daysAgo < 15 ? 1.8 : 0));
    const tempMax = round2(tempMean + 4.4);
    const humidityPct = Math.round(56 + Math.cos(daysAgo * 0.3) * 14);

    weather.push({
      date: dateStr,
      tempMaxC: tempMax,
      tempMeanC: tempMean,
      humidityPct,
      source: 'fallback',
    });

    const heatFactor = Math.max(0.8, 1 + (tempMean - 27) * 0.08);
    for (const dev of devices) {
      let baseDaily = 0.5;
      switch (dev.category) {
        case 'ac':
          baseDaily = 4.6 * heatFactor * (isWeekend ? 1.25 : 1);
          break;
        case 'refrigerator':
          baseDaily = 1.6 + (tempMean - 27) * 0.05;
          break;
        case 'water_heater':
          baseDaily = 1.3;
          break;
        case 'tv':
          baseDaily = isWeekend ? 1.1 : 0.65;
          break;
        case 'laptop':
          baseDaily = isWeekend ? 0.35 : 0.7;
          break;
        case 'washing_machine':
          baseDaily = dow === 0 || dow === 3 ? 1.4 : 0.2;
          break;
        case 'air_purifier':
          baseDaily = 0.5;
          break;
        case 'wifi_router':
          baseDaily = 0.33;
          break;
        case 'led_bulb':
          baseDaily = 0.12;
          break;
        default:
          baseDaily = 0.4;
      }

      const kwh = round2(Math.max(0.05, baseDaily * (0.94 + ((daysAgo * 7 + dev.name.length) % 13) * 0.01)));
      dailyUsage.push({
        date: dateStr,
        plugId: dev.id,
        kwh,
        avgWatts: Math.round((kwh * 1000) / 24),
        missingIntervals: 0,
      });
    }
  }

  let cumMap: Record<string, number> = {};
  for (let h = 23; h >= 0; h -= 1) {
    const ts = new Date(now.getTime() - h * 3_600_000);
    const istDate = formatIstDate(ts);
    const hourOfDay = Number(
      new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        hour12: false,
      }).format(ts)
    );

    for (const dev of devices) {
      let activeRatio = 0.5;
      if (dev.category === 'ac') {
        activeRatio = hourOfDay >= 21 || hourOfDay <= 6 || (hourOfDay >= 13 && hourOfDay <= 17) ? 0.92 : 0.15;
      } else if (dev.category === 'refrigerator' || dev.category === 'wifi_router') {
        activeRatio = 0.95;
      } else if (dev.category === 'tv') {
        activeRatio = hourOfDay >= 19 && hourOfDay <= 23 ? 0.95 : 0.05;
      } else if (dev.category === 'laptop') {
        activeRatio = hourOfDay >= 9 && hourOfDay <= 18 ? 0.85 : 0.05;
      } else if (dev.category === 'water_heater') {
        activeRatio = hourOfDay === 7 || hourOfDay === 8 ? 0.75 : 0;
      } else if (dev.category === 'washing_machine') {
        activeRatio = hourOfDay === 9 ? 0.8 : 0;
      } else if (dev.category === 'led_bulb') {
        activeRatio = hourOfDay >= 19 && hourOfDay <= 22 ? 0.85 : 0;
      } else {
        activeRatio = 0.45;
      }

      const meta = DEVICE_CATEGORY_CATALOG[dev.category];
      const watts = Math.round(meta.defaultWatts * activeRatio);
      const amps = round2(watts / 230);
      const prevCum = cumMap[dev.id] ?? 12.0;
      const nextCum = round2(prevCum + watts / 1000);
      cumMap[dev.id] = nextCum;

      readings.push({
        id: `seed_${dev.id}_${ts.getTime()}`,
        plugId: dev.id,
        timestamp: ts.toISOString(),
        istDate,
        watts,
        currentAmps: amps,
        energyKwh: nextCum,
        source: 'demo_simulator',
      });
    }
  }

  const commands: DeviceCommand[] = [
    {
      id: 'cmd_seed_1',
      plugId: 'plug_ac_master',
      plugName: 'Master Bedroom AC',
      targetState: 'on',
      status: 'confirmed',
      createdAt: new Date(now.getTime() - 3 * 3_600_000).toISOString(),
      expiresAt: new Date(now.getTime() - 3 * 3_600_000 + 30_000).toISOString(),
      updatedAt: new Date(now.getTime() - 3 * 3_600_000 + 1200).toISOString(),
      retryCount: 0,
    },
    {
      id: 'cmd_seed_2',
      plugId: 'plug_laptop',
      plugName: 'Study Work Desk',
      targetState: 'on',
      status: 'confirmed',
      createdAt: new Date(now.getTime() - 55 * 60_000).toISOString(),
      expiresAt: new Date(now.getTime() - 55 * 60_000 + 30_000).toISOString(),
      updatedAt: new Date(now.getTime() - 55 * 60_000 + 900).toISOString(),
      retryCount: 0,
    },
  ];

  const alerts: AlertItem[] = [
    {
      id: 'alert_budget_pace',
      type: 'budget',
      severity: 'warning',
      title: 'Bill pacing above ₹2,600 budget',
      message:
        'At current Master Bedroom AC and afternoon cooling runtime, monitored plugs are projected to finish slightly above your ₹2,600 monthly target.',
      createdAt: new Date(now.getTime() - 2 * 3_600_000).toISOString(),
      read: false,
      plugId: 'plug_ac_master',
    },
    {
      id: 'alert_unusual_ac',
      type: 'unusual_usage',
      severity: 'info',
      title: 'Afternoon AC draw higher than 14-day baseline',
      message:
        'Master Bedroom AC averaged 1.48 kW during 2–5 PM IST today (+18% above your 14-day afternoon average) as outdoor temperatures reached 31°C.',
      createdAt: new Date(now.getTime() - 5 * 3_600_000).toISOString(),
      read: false,
      plugId: 'plug_ac_master',
    },
    {
      id: 'alert_safety_geyser',
      type: 'offline',
      severity: 'info',
      title: 'High-power switch lock active on Bathroom Water Heater',
      message:
        'Remote switching is disabled because the 14.5A heater exceeds this plug’s 10A rating. Monitoring remains active.',
      createdAt: new Date(now.getTime() - 26 * 3_600_000).toISOString(),
      read: true,
      plugId: 'plug_geyser',
    },
  ];

  return { home, devices, dailyUsage, readings, commands, weather, alerts };
}
