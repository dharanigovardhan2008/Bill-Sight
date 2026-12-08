import React, { useState } from 'react';
import { motion } from 'motion/react';
import { CloudSun, PanelLeft, Plus, Save, Trash2, Type, Users } from 'lucide-react';
import { AppStatePayload, HomeConfig, SlabRate } from '../lib/types';
import { calculateBill } from '../lib/tariff';
import { formatInr } from '../lib/format';
import { APP_FONT_OPTIONS, AppFontId, resolveFontOption } from '../lib/fonts';
import { GlassPanel, PlugSwitch } from './GlassPanel';

export function HomeSetupPage({
  state,
  railPinned,
  onToggleRailPinned,
  appFont,
  onChangeAppFont,
  onSaveHome,
  onRefreshWeather,
}: {
  state: AppStatePayload;
  railPinned: boolean;
  onToggleRailPinned: () => void;
  appFont: AppFontId;
  onChangeAppFont: (fontId: AppFontId) => void;
  onSaveHome: (updated: Partial<HomeConfig>) => Promise<void>;
  onRefreshWeather: (lat: number, lon: number) => Promise<{ source: string }>;
}) {
  const [name, setName] = useState(state.home.name);
  const [ownerName, setOwnerName] = useState(state.home.ownerName);
  const [city, setCity] = useState(state.home.city);
  const [latitude, setLatitude] = useState(String(state.home.latitude));
  const [longitude, setLongitude] = useState(String(state.home.longitude));
  const [cycleStartDay, setCycleStartDay] = useState(String(state.home.billingCycleStartDay));
  const [monthlyBudget, setMonthlyBudget] = useState(String(state.home.monthlyBudget));
  const [members, setMembers] = useState(state.home.members);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');

  const [tariffMode, setTariffMode] = useState<'slab' | 'flat'>(state.home.tariff.mode);
  const [flatRate, setFlatRate] = useState(String(state.home.tariff.flatRatePerKwh));
  const [fixedCharge, setFixedCharge] = useState(String(state.home.tariff.fixedChargeMonthly));
  const [taxPercent, setTaxPercent] = useState(String(state.home.tariff.taxPercent));
  const [slabs, setSlabs] = useState<SlabRate[]>(state.home.tariff.slabs);

  const [saving, setSaving] = useState(false);
  const [showAdvancedLoc, setShowAdvancedLoc] = useState(false);
  const [weatherStatus, setWeatherStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const previewTariff = {
    mode: tariffMode,
    flatRatePerKwh: Math.max(0.1, Number(flatRate) || 7),
    slabs,
    fixedChargeMonthly: Math.max(0, Number(fixedCharge) || 0),
    taxPercent: Math.max(0, Number(taxPercent) || 0),
    currencySymbol: state.home.tariff.currencySymbol,
  };
  const previewBill = calculateBill(state.forecast.predictedTotalKwh, previewTariff);

  const handleAddMember = () => {
    if (newMemberName.trim().length < 2) return;
    setMembers((prev) => [
      ...prev,
      {
        id: `m_${Date.now()}`,
        name: newMemberName.trim(),
        role: 'Member',
        email: newMemberEmail.trim() || 'member@home.local',
      },
    ]);
    setNewMemberName('');
    setNewMemberEmail('');
  };

  const handleAddSlab = () => {
    setSlabs((prev) => [
      ...prev,
      { id: `slab_${Date.now()}`, upToKwh: 300, ratePerKwh: 8.5 },
    ]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError('Home name must be at least 2 characters.');
      return;
    }
    const budgetNum = Number(monthlyBudget);
    if (!Number.isFinite(budgetNum) || budgetNum <= 0) {
      setError('Monthly budget must be greater than zero.');
      return;
    }

    setSaving(true);
    try {
      await onSaveHome({
        name: name.trim(),
        ownerName: ownerName.trim() || state.home.ownerName,
        city: city.trim() || state.home.city,
        latitude: Number(latitude) || state.home.latitude,
        longitude: Number(longitude) || state.home.longitude,
        billingCycleStartDay: Math.min(28, Math.max(1, Number(cycleStartDay) || 1)),
        monthlyBudget: budgetNum,
        members,
        tariff: previewTariff,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save home configuration.');
    } finally {
      setSaving(false);
    }
  };

  const handleFetchWeather = async () => {
    setWeatherStatus('Fetching Open-Meteo weather...');
    const res = await onRefreshWeather(
      Number(latitude) || state.home.latitude,
      Number(longitude) || state.home.longitude
    );
    setWeatherStatus(
      res.source === 'open-meteo'
        ? 'Updated live temperature & humidity from Open-Meteo.'
        : 'Using cached local weather profile (Open-Meteo unreachable).'
    );
  };

  const fieldClass =
    'w-full min-h-[42px] px-4 rounded-full bg-white/[0.06] border border-[var(--stroke-soft)] text-[14px] text-[var(--text-1)] focus:outline-none focus:border-[var(--accent)]';

  return (
    <motion.div
      initial={{ opacity: 0.94, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
      className="space-y-6"
    >
      <div>
        <h2 className="text-[22px] sm:text-[26px] font-medium tracking-tight text-[var(--text-1)]">
          Home Setup
        </h2>
      </div>

      {/* Navigation Rail Pin Preference */}
      <GlassPanel elevation="l1" className="p-6 flex items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <PanelLeft className="w-5 h-5 text-[var(--accent)] mt-0.5 shrink-0" strokeWidth={1.5} />
          <div>
            <p className="text-[15px] font-medium text-[var(--text-1)]">Pin Navigation Rail</p>
            <p className="text-[12px] text-[var(--text-2)] mt-0.5">
              Keep the floating desktop rail expanded with labels instead of hovering to reveal.
            </p>
          </div>
        </div>
        <PlugSwitch
          checked={railPinned}
          label="Pin navigation rail"
          onToggle={onToggleRailPinned}
        />
      </GlassPanel>

      {/* Typography / App Font Picker */}
      <GlassPanel elevation="l1" className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-3">
            <Type className="w-5 h-5 text-[var(--accent)] mt-0.5 shrink-0" strokeWidth={1.5} />
            <div>
              <h3 className="text-[15px] font-medium text-[var(--text-1)]">App Font</h3>
              <p className="text-[12px] text-[var(--text-2)] mt-0.5">
                Choose your preferred typeface across dashboards, charts, and device cards.
              </p>
            </div>
          </div>
          <span className="text-[12px] font-medium text-[var(--accent)]">
            Active: {resolveFontOption(appFont).label}
          </span>
        </div>

        <div
          role="radiogroup"
          aria-label="Select application font"
          className="rounded-[20px] border border-[var(--stroke-soft)] bg-white/45 dark:bg-white/[0.04] divide-y divide-[var(--stroke-soft)] overflow-hidden"
        >
          {APP_FONT_OPTIONS.map((opt) => {
            const selected = appFont === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChangeAppFont(opt.id)}
                className={`w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer ${
                  selected
                    ? 'bg-white/55 dark:bg-white/[0.08]'
                    : 'hover:bg-white/35 dark:hover:bg-white/[0.05]'
                }`}
              >
                <span
                  className="text-[16px] text-[var(--text-1)] leading-snug"
                  style={{ fontFamily: opt.cssFamily }}
                >
                  {opt.label}
                </span>

                <span
                  aria-hidden="true"
                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-all ${
                    selected
                      ? 'border-2 border-[var(--accent)]'
                      : 'border-2 border-[var(--text-3)]'
                  }`}
                >
                  {selected && (
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: 'var(--accent)' }}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </GlassPanel>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Profile & Location */}
        <GlassPanel elevation="l1" className="p-6 space-y-4">
          <h3 className="text-[15px] font-medium text-[var(--text-1)]">Home & Location</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="setup-home-name" className="block text-[12px] font-medium text-[var(--text-2)] mb-1">
                Home Name
              </label>
              <input
                id="setup-home-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={fieldClass}
              />
            </div>

            <div>
              <label htmlFor="setup-owner-name" className="block text-[12px] font-medium text-[var(--text-2)] mb-1">
                Profile Name
              </label>
              <input
                id="setup-owner-name"
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className={fieldClass}
              />
            </div>

            <div>
              <label htmlFor="setup-city" className="block text-[12px] font-medium text-[var(--text-2)] mb-1">
                City (Asia/Kolkata)
              </label>
              <input
                id="setup-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className={fieldClass}
              />
            </div>

            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={handleFetchWeather}
                className="min-h-[42px] px-4 rounded-full glass-l2 text-[12px] font-medium text-[var(--text-1)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CloudSun className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
                <span>Sync Weather</span>
              </button>

              <button
                type="button"
                onClick={() => setShowAdvancedLoc((v) => !v)}
                className="min-h-[42px] px-4 rounded-full glass-l2 text-[12px] font-medium text-[var(--text-2)] cursor-pointer"
              >
                {showAdvancedLoc ? 'Hide Coordinates' : 'Coordinates'}
              </button>
            </div>
          </div>

          {showAdvancedLoc && (
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div>
                <label htmlFor="setup-lat" className="block text-[12px] font-medium text-[var(--text-2)] mb-1">
                  Latitude
                </label>
                <input
                  id="setup-lat"
                  type="number"
                  step="0.0001"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  className={`${fieldClass} tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="setup-lon" className="block text-[12px] font-medium text-[var(--text-2)] mb-1">
                  Longitude
                </label>
                <input
                  id="setup-lon"
                  type="number"
                  step="0.0001"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  className={`${fieldClass} tabular-nums`}
                />
              </div>
            </div>
          )}

          {weatherStatus && <p className="text-[12px] text-[var(--accent)]">{weatherStatus}</p>}
        </GlassPanel>

        {/* Billing Cycle & Budget */}
        <GlassPanel elevation="l1" className="p-6 space-y-4">
          <h3 className="text-[15px] font-medium text-[var(--text-1)]">Billing Cycle & Monthly Budget</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="setup-cycle-day" className="block text-[12px] font-medium text-[var(--text-2)] mb-1">
                Billing Cycle Start Day (1–28)
              </label>
              <input
                id="setup-cycle-day"
                type="number"
                min={1}
                max={28}
                value={cycleStartDay}
                onChange={(e) => setCycleStartDay(e.target.value)}
                className={`${fieldClass} tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="setup-budget" className="block text-[12px] font-medium text-[var(--text-2)] mb-1">
                Monthly Electricity Budget ({state.home.tariff.currencySymbol})
              </label>
              <input
                id="setup-budget"
                type="number"
                min={100}
                step={50}
                value={monthlyBudget}
                onChange={(e) => setMonthlyBudget(e.target.value)}
                className={`${fieldClass} tabular-nums`}
              />
            </div>
          </div>
        </GlassPanel>

        {/* Electricity Tariff Editor */}
        <GlassPanel elevation="l1" className="p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-medium text-[var(--text-1)]">
                Electricity Tariff (Slab & Flat Rates)
              </h3>
              <p className="text-[12px] text-[var(--text-2)]">
                Slab rates are applied only to total monitored household units, never per device.
              </p>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-full border border-[var(--stroke-soft)] bg-white/[0.05] self-start">
              {(['slab', 'flat'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTariffMode(m)}
                  className={`min-h-[32px] px-4 rounded-full text-[12px] font-medium capitalize cursor-pointer ${
                    tariffMode === m ? 'bg-white/[0.15] text-[var(--text-1)]' : 'text-[var(--text-2)]'
                  }`}
                >
                  {m === 'slab' ? 'Slab Rates' : 'Flat Rate'}
                </button>
              ))}
            </div>
          </div>

          {tariffMode === 'flat' ? (
            <div>
              <label htmlFor="setup-flat-rate" className="block text-[12px] font-medium text-[var(--text-2)] mb-1">
                Flat Rate ({state.home.tariff.currencySymbol}/kWh)
              </label>
              <input
                id="setup-flat-rate"
                type="number"
                step="0.05"
                value={flatRate}
                onChange={(e) => setFlatRate(e.target.value)}
                className={`${fieldClass} sm:w-64 tabular-nums`}
              />
            </div>
          ) : (
            <div className="space-y-3">
              {slabs.map((slab, idx) => (
                <div key={slab.id} className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-5">
                    <label className="block text-[11px] text-[var(--text-2)] mb-1">
                      Up to kWh (blank = ∞)
                    </label>
                    <input
                      type="number"
                      placeholder="Unlimited"
                      value={slab.upToKwh ?? ''}
                      onChange={(e) => {
                        const val = e.target.value === '' ? null : Number(e.target.value);
                        setSlabs((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, upToKwh: val } : s))
                        );
                      }}
                      className={`${fieldClass} tabular-nums`}
                    />
                  </div>
                  <div className="col-span-5">
                    <label className="block text-[11px] text-[var(--text-2)] mb-1">
                      Rate ({state.home.tariff.currencySymbol}/kWh)
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      value={slab.ratePerKwh}
                      onChange={(e) => {
                        const rate = Number(e.target.value) || 0;
                        setSlabs((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, ratePerKwh: rate } : s))
                        );
                      }}
                      className={`${fieldClass} tabular-nums`}
                    />
                  </div>
                  <div className="col-span-2 flex justify-end pt-4">
                    {slabs.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove slab ${idx + 1}`}
                        onClick={() => setSlabs((prev) => prev.filter((_, i) => i !== idx))}
                        className="w-9 h-9 rounded-full hover:bg-white/[0.1] text-[var(--text-3)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                    )}
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={handleAddSlab}
                className="min-h-[36px] px-4 rounded-full glass-l2 text-[12px] font-medium text-[var(--text-1)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Add Slab Tier</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--stroke-soft)]">
            <div>
              <label htmlFor="setup-fixed" className="block text-[12px] font-medium text-[var(--text-2)] mb-1">
                Monthly Fixed Charges ({state.home.tariff.currencySymbol})
              </label>
              <input
                id="setup-fixed"
                type="number"
                step="5"
                value={fixedCharge}
                onChange={(e) => setFixedCharge(e.target.value)}
                className={`${fieldClass} tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="setup-tax" className="block text-[12px] font-medium text-[var(--text-2)] mb-1">
                Electricity Duty / Tax (%)
              </label>
              <input
                id="setup-tax"
                type="number"
                step="0.5"
                value={taxPercent}
                onChange={(e) => setTaxPercent(e.target.value)}
                className={`${fieldClass} tabular-nums`}
              />
            </div>
          </div>

          <div className="rounded-[16px] bg-white/[0.05] border border-[var(--stroke-soft)] px-4 py-3 text-[12px] text-[var(--text-2)] flex flex-wrap items-center justify-between gap-2">
            <span>
              Live tariff preview on {state.forecast.predictedTotalKwh.toFixed(1)} forecasted kWh:
            </span>
            <span className="tabular-nums font-medium text-[var(--text-1)]">
              Energy {formatInr(previewBill.energyCharge)} + Fixed {formatInr(previewBill.fixedCharge)} + Tax{' '}
              {formatInr(previewBill.taxAmount)} = {formatInr(previewBill.totalBill)}
            </span>
          </div>
        </GlassPanel>

        {/* Household Members */}
        <GlassPanel elevation="l1" className="p-6 space-y-4">
          <h3 className="text-[15px] font-medium text-[var(--text-1)] flex items-center gap-2">
            <Users className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
            <span>Home Members</span>
          </h3>

          <div className="divide-y divide-[var(--stroke-soft)]">
            {members.map((m) => (
              <div key={m.id} className="py-2.5 flex items-center justify-between text-[13px]">
                <div>
                  <span className="font-medium text-[var(--text-1)]">{m.name}</span>
                  <span className="text-[12px] text-[var(--text-2)] ml-2">
                    {m.role} · {m.email}
                  </span>
                </div>
                {m.role !== 'Owner' && (
                  <button
                    type="button"
                    aria-label={`Remove ${m.name}`}
                    onClick={() => setMembers((prev) => prev.filter((x) => x.id !== m.id))}
                    className="w-8 h-8 rounded-full hover:bg-white/[0.1] text-[var(--text-3)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              placeholder="Member name"
              value={newMemberName}
              onChange={(e) => setNewMemberName(e.target.value)}
              className={`${fieldClass} flex-1`}
            />
            <input
              type="email"
              placeholder="Email (optional)"
              value={newMemberEmail}
              onChange={(e) => setNewMemberEmail(e.target.value)}
              className={`${fieldClass} flex-1`}
            />
            <button
              type="button"
              onClick={handleAddMember}
              className="min-h-[42px] px-5 rounded-full glass-l2 text-[12px] font-medium text-[var(--text-1)] cursor-pointer whitespace-nowrap"
            >
              Add Member
            </button>
          </div>
        </GlassPanel>

        {error && (
          <div
            role="alert"
            className="rounded-[16px] px-4 py-3 text-[12px]"
            style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
          >
            {error}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-6 rounded-full text-[14px] font-medium inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <Save className="w-4 h-4" strokeWidth={1.5} />
            <span>{saving ? 'Saving Configuration...' : 'Save Home Setup'}</span>
          </button>
        </div>
      </form>
    </motion.div>
  );
}
