export type DeviceCategory =
  | 'ac'
  | 'refrigerator'
  | 'tv'
  | 'table_fan'
  | 'led_bulb'
  | 'laptop'
  | 'air_purifier'
  | 'wifi_router'
  | 'water_heater'
  | 'microwave'
  | 'washing_machine'
  | 'other';

export interface DeviceCategoryMeta {
  id: DeviceCategory;
  label: string;
  imageUrl: string;
  defaultRatedAmps: number;
  defaultWatts: number;
  criticalConfirmation?: string;
}

export const DEVICE_CATEGORY_CATALOG: Record<DeviceCategory, DeviceCategoryMeta> = {
  ac: {
    id: 'ac',
    label: 'Air Conditioner',
    imageUrl: '/src/assets/images/device_ac_3d_1795578487457.jpg',
    defaultRatedAmps: 8.5,
    defaultWatts: 1580,
  },
  refrigerator: {
    id: 'refrigerator',
    label: 'Refrigerator',
    imageUrl: '/src/assets/images/device_fridge_3d_1795578487253.jpg',
    defaultRatedAmps: 1.4,
    defaultWatts: 165,
    criticalConfirmation: 'Turning off the refrigerator can spoil food and raise internal temperature.',
  },
  tv: {
    id: 'tv',
    label: 'Television',
    imageUrl: '/src/assets/images/device_tv_3d_1795578488492.jpg',
    defaultRatedAmps: 0.7,
    defaultWatts: 120,
  },
  table_fan: {
    id: 'table_fan',
    label: 'Table Fan',
    imageUrl: '/src/assets/images/device_fan_3d_1795578489435.jpg',
    defaultRatedAmps: 0.3,
    defaultWatts: 55,
  },
  led_bulb: {
    id: 'led_bulb',
    label: 'LED Bulb',
    imageUrl: '/src/assets/images/device_bulb_3d_1795578488944.jpg',
    defaultRatedAmps: 0.1,
    defaultWatts: 12,
  },
  laptop: {
    id: 'laptop',
    label: 'Laptop',
    imageUrl: '/src/assets/images/device_laptop_3d_1795578489481.jpg',
    defaultRatedAmps: 0.4,
    defaultWatts: 65,
  },
  air_purifier: {
    id: 'air_purifier',
    label: 'Air Purifier',
    imageUrl: '/src/assets/images/device_purifier_3d_1795578489844.jpg',
    defaultRatedAmps: 0.25,
    defaultWatts: 42,
  },
  wifi_router: {
    id: 'wifi_router',
    label: 'Wi-Fi Router',
    imageUrl: '/src/assets/images/device_router_3d_1795578491221.jpg',
    defaultRatedAmps: 0.12,
    defaultWatts: 14,
    criticalConfirmation: 'Turning off the Wi-Fi router may disconnect smart plugs and stop remote control.',
  },
  water_heater: {
    id: 'water_heater',
    label: 'Water Heater',
    imageUrl: '/src/assets/images/device_heater_3d_1795578491612.jpg',
    defaultRatedAmps: 14.5,
    defaultWatts: 2200,
  },
  microwave: {
    id: 'microwave',
    label: 'Microwave',
    imageUrl: '/src/assets/images/device_microwave_3d_1795578492056.jpg',
    defaultRatedAmps: 6.2,
    defaultWatts: 1250,
  },
  washing_machine: {
    id: 'washing_machine',
    label: 'Washing Machine',
    imageUrl: '/src/assets/images/device_washer_3d_1795578492492.jpg',
    defaultRatedAmps: 4.5,
    defaultWatts: 540,
  },
  other: {
    id: 'other',
    label: 'Other Appliance',
    imageUrl: '/src/assets/images/device_plug_3d_1795578492907.jpg',
    defaultRatedAmps: 1.0,
    defaultWatts: 100,
  },
};

export type PlugConnectionStatus = 'online' | 'offline' | 'degraded';
export type DataSourceMode = 'demo_simulator' | 'csv_import' | 'hardware_live';
export type CommandStatus = 'pending' | 'sent' | 'confirmed' | 'failed' | 'expired';

export interface SmartPlugDevice {
  id: string;
  homeId: string;
  name: string;
  category: DeviceCategory;
  room: string;
  imageUrl: string;
  isOn: boolean;
  connectionStatus: PlugConnectionStatus;
  sourceMode: DataSourceMode;
  plugMaxAmps: number;
  ratedAmps: number;
  loadCompatible: boolean;
  currentAmps: number | null;
  watts: number | null;
  todayKwh: number;
  cycleKwh: number;
  prevCycleKwh: number;
  lastUpdatedAt: string;
  hardwareModel?: string;
}

export interface PlugReading {
  id: string;
  plugId: string;
  timestamp: string; // ISO string
  istDate: string;   // YYYY-MM-DD in Asia/Kolkata
  watts: number | null;
  currentAmps: number | null;
  energyKwh: number | null; // cumulative or interval
  isCounterReset?: boolean;
  source: DataSourceMode;
}

export interface DailyDeviceUsage {
  date: string; // YYYY-MM-DD (Asia/Kolkata)
  plugId: string;
  kwh: number;
  avgWatts: number;
  missingIntervals: number;
}

export interface DeviceCommand {
  id: string;
  plugId: string;
  plugName: string;
  targetState: 'on' | 'off';
  status: CommandStatus;
  createdAt: string;
  expiresAt: string;
  updatedAt: string;
  retryCount: number;
  errorMessage?: string;
}

export interface SlabRate {
  id: string;
  upToKwh: number | null; // null means infinity (remaining units)
  ratePerKwh: number;
}

export interface TariffConfig {
  mode: 'slab' | 'flat';
  flatRatePerKwh: number;
  slabs: SlabRate[];
  fixedChargeMonthly: number;
  taxPercent: number;
  currencySymbol: string;
}

export interface HomeMember {
  id: string;
  name: string;
  role: 'Owner' | 'Member';
  email: string;
}

export interface HomeConfig {
  id: string;
  name: string;
  ownerName: string;
  ownerEmail: string;
  city: string;
  latitude: number;
  longitude: number;
  timezone: string;
  billingCycleStartDay: number;
  monthlyBudget: number;
  members: HomeMember[];
  tariff: TariffConfig;
  hardwareStatus: {
    model: string | null;
    collectorConnected: boolean;
    physicalSwitchNotice: string;
  };
}

export interface WeatherDay {
  date: string;
  tempMaxC: number;
  tempMeanC: number;
  humidityPct: number;
  source: 'open-meteo' | 'fallback';
}

export interface BillBreakdown {
  totalKwh: number;
  energyCharge: number;
  fixedCharge: number;
  taxAmount: number;
  totalBill: number;
  effectiveRatePerKwh: number;
  marginalRatePerKwh: number;
  slabBreakdown: Array<{
    label: string;
    units: number;
    rate: number;
    cost: number;
  }>;
}

export interface ModelComparisonRow {
  modelName: 'Simple Daily Average' | 'Prophet (Seasonal + Weather)' | 'XGBoost (Tree Ensemble)';
  maeKwh: number;
  mapePercent: number;
  selected: boolean;
}

export interface ForecastDayPoint {
  date: string;
  dayLabel: string;
  actualKwh: number | null;
  predictedKwh: number | null;
  lowerKwh: number | null;
  upperKwh: number | null;
  prevCycleKwh: number | null;
  cumulativeActualCost: number | null;
  cumulativePredictedCost: number | null;
  budgetLineCost: number;
}

export interface ForecastResult {
  method: 'baseline_daily_avg' | 'ml_ensemble';
  methodLabel: string;
  historyDaysCount: number;
  limitedHistoryNotice: string | null;
  cycleStartDate: string;
  cycleEndDate: string;
  daysElapsed: number;
  totalCycleDays: number;
  actualKwhToDate: number;
  predictedTotalKwh: number;
  predictedLowKwh: number;
  predictedHighKwh: number;
  actualCostToDate: number;
  predictedTotalCost: number;
  predictedLowCost: number;
  predictedHighCost: number;
  prevCycleTotalKwh: number;
  prevCycleTotalCost: number;
  lastCalculatedAt: string;
  modelComparison: ModelComparisonRow[];
  dailySeries: ForecastDayPoint[];
}

export interface DeviceDeltaItem {
  plugId: string;
  name: string;
  category: DeviceCategory;
  room: string;
  currentCycleKwh: number;
  projectedCycleKwh: number;
  prevCycleKwh: number;
  deltaKwh: number;
  estimatedDeltaCost: number;
}

export interface ShapFactor {
  feature: string;
  impactKwh: number;
  impactCost: number;
  detail: string;
}

export interface WhyHigherBreakdown {
  extraCost: number;
  extraKwh: number;
  percentChange: number;
  plainSummary: string;
  deviceDeltas: DeviceDeltaItem[];
  shapFactors: ShapFactor[];
  shapDisclaimer: string;
}

export interface AlertItem {
  id: string;
  type: 'budget' | 'unusual_usage' | 'offline';
  severity: 'warning' | 'info' | 'critical';
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  plugId?: string;
}

export interface SavingTip {
  id: string;
  title: string;
  description: string;
  estimatedMonthlyKwhSaved: number;
  estimatedMonthlyCostSaved: number;
  assumption: string;
  source: 'gemini' | 'rule_based';
  category: DeviceCategory | 'general';
}

export interface UserSession {
  userId: string;
  homeId: string;
  name: string;
  email: string;
  isDemo: boolean;
}

export interface AppStatePayload {
  session: UserSession;
  home: HomeConfig;
  devices: SmartPlugDevice[];
  dailyUsage: DailyDeviceUsage[];
  commands: DeviceCommand[];
  weather: WeatherDay[];
  forecast: ForecastResult;
  whyHigher: WhyHigherBreakdown;
  alerts: AlertItem[];
  tips: SavingTip[];
  totals: {
    activeDevicesCount: number;
    onlineDevicesCount: number;
    totalCurrentAmps: number;
    totalWatts: number;
    todayKwh: number;
    todayEstimatedCost: number;
    cycleKwh: number;
    cycleCost: number;
    budgetUsedPercent: number;
    projectedBudgetPercent: number;
    monitoredNotice: string;
  };
}
