import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AppStatePayload,
  DEVICE_CATEGORY_CATALOG,
  DeviceCategory,
  SmartPlugDevice,
} from '../lib/types';
import { formatIstTime } from '../lib/tariff';
import { DeviceImageFrame, GlassPanel } from './GlassPanel';
import { Device3DViewer } from './Device3DViewer';

const SAMPLE_CSV_TEMPLATE = `timestamp,watts,current_amps,energy_kwh
2026-11-24T08:00:00+05:30,145,0.63,24.10
2026-11-24T09:00:00+05:30,160,0.70,24.26
2026-11-24T10:00:00+05:30,152,0.66,24.41`;

export function AddOrEditPlugModal({
  open,
  editingPlug,
  onClose,
  onSave,
}: {
  open: boolean;
  editingPlug: SmartPlugDevice | null;
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    name: string;
    category: DeviceCategory;
    room: string;
    plugMaxAmps: number;
    ratedAmps: number;
  }) => Promise<void>;
}) {
  const [name, setName] = useState(editingPlug?.name ?? '');
  const [category, setCategory] = useState<DeviceCategory>(editingPlug?.category ?? 'other');
  const [room, setRoom] = useState(editingPlug?.room ?? 'Living Room');
  const [plugMaxAmps, setPlugMaxAmps] = useState<number>(editingPlug?.plugMaxAmps ?? 10);
  const [ratedAmps, setRatedAmps] = useState<string>(
    String(editingPlug?.ratedAmps ?? DEVICE_CATEGORY_CATALOG.other.defaultRatedAmps)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [show3DPreview, setShow3DPreview] = useState(true);

  React.useEffect(() => {
    if (open) {
      setName(editingPlug?.name ?? '');
      const cat = editingPlug?.category ?? 'other';
      setCategory(cat);
      setRoom(editingPlug?.room ?? 'Living Room');
      setPlugMaxAmps(editingPlug?.plugMaxAmps ?? 10);
      setRatedAmps(
        String(editingPlug?.ratedAmps ?? DEVICE_CATEGORY_CATALOG[cat].defaultRatedAmps)
      );
      setError(null);
    }
  }, [open, editingPlug]);

  const handleCategoryChange = (nextCat: DeviceCategory) => {
    setCategory(nextCat);
    if (!editingPlug) {
      setRatedAmps(String(DEVICE_CATEGORY_CATALOG[nextCat].defaultRatedAmps));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Please enter a device name (at least 2 characters).');
      return;
    }
    const parsedAmps = Number(ratedAmps);
    if (!Number.isFinite(parsedAmps) || parsedAmps <= 0 || parsedAmps > 50) {
      setError('Appliance rated current must be between 0.05A and 50A.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave({
        id: editingPlug?.id,
        name: name.trim(),
        category,
        room: room.trim() || 'Living Room',
        plugMaxAmps,
        ratedAmps: parsedAmps,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save smart plug.');
    } finally {
      setSaving(false);
    }
  };

  const fieldClass =
    'w-full min-h-[42px] px-4 rounded-full bg-white/[0.06] border border-[var(--stroke-soft)] text-[14px] text-[var(--text-1)] focus:outline-none focus:border-[var(--accent)]';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="plug-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
            className="glass-l3 rounded-[28px] max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto text-[var(--text-1)]"
          >
            <div className="flex items-center justify-between">
              <h2 id="plug-modal-title" className="text-[18px] font-medium text-[var(--text-1)]">
                {editingPlug ? 'Edit Smart Plug' : 'Add Smart Plug'}
              </h2>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.15] flex items-center justify-center text-[var(--text-2)] cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="plug-category" className="block text-[12px] font-medium text-[var(--text-2)]">
                    Appliance Category & 3D Model
                  </label>
                  <button
                    type="button"
                    onClick={() => setShow3DPreview((v) => !v)}
                    className="text-[12px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    {show3DPreview ? 'Show Thumbnail' : 'Show 3D Model'}
                  </button>
                </div>

                {show3DPreview ? (
                  <Device3DViewer
                    category={category}
                    deviceName={DEVICE_CATEGORY_CATALOG[category].label}
                    isOn={true}
                    heightClass="h-[175px]"
                    compact
                  />
                ) : (
                  <div className="h-[175px] rounded-[20px] bg-white/[0.05] border border-[var(--stroke-soft)] flex items-center justify-center">
                    <DeviceImageFrame
                      src={DEVICE_CATEGORY_CATALOG[category].imageUrl}
                      alt={DEVICE_CATEGORY_CATALOG[category].label}
                      category={category}
                      isOn={true}
                      size="lg"
                    />
                  </div>
                )}

                <select
                  id="plug-category"
                  value={category}
                  onChange={(e) => handleCategoryChange(e.target.value as DeviceCategory)}
                  className={fieldClass}
                  style={{ backgroundColor: 'var(--glass-solid)' }}
                >
                  {Object.values(DEVICE_CATEGORY_CATALOG).map((meta) => (
                    <option key={meta.id} value={meta.id}>
                      {meta.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="plug-name" className="block text-[12px] font-medium text-[var(--text-2)] mb-1">
                  Device Name
                </label>
                <input
                  id="plug-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Guest Bedroom AC"
                  className={fieldClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="plug-room" className="block text-[12px] font-medium text-[var(--text-2)] mb-1">
                    Room
                  </label>
                  <input
                    id="plug-room"
                    type="text"
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder="Living Room"
                    className={fieldClass}
                  />
                </div>

                <div>
                  <label htmlFor="plug-rating" className="block text-[12px] font-medium text-[var(--text-2)] mb-1">
                    Plug Max Rating
                  </label>
                  <select
                    id="plug-rating"
                    value={plugMaxAmps}
                    onChange={(e) => setPlugMaxAmps(Number(e.target.value))}
                    className={fieldClass}
                    style={{ backgroundColor: 'var(--glass-solid)' }}
                  >
                    <option value={10}>10 A Standard Smart Plug</option>
                    <option value={16}>16 A Heavy-Duty Smart Plug</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="plug-load-amps" className="block text-[12px] font-medium text-[var(--text-2)] mb-1">
                  Appliance Rated Current (Amps)
                </label>
                <input
                  id="plug-load-amps"
                  type="number"
                  step="0.1"
                  value={ratedAmps}
                  onChange={(e) => setRatedAmps(e.target.value)}
                  className={`${fieldClass} tabular-nums`}
                />
                {Number(ratedAmps) > plugMaxAmps && (
                  <p className="mt-1.5 text-[12px]" style={{ color: 'var(--warn)' }}>
                    Safety note: Rated load exceeds {plugMaxAmps}A plug rating—remote switching will stay locked.
                  </p>
                )}
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-[16px] px-4 py-2.5 text-[12px]"
                  style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                >
                  {error}
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] px-5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-[13px] font-medium text-[var(--text-2)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[40px] px-6 rounded-full text-[13px] font-medium cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  {saving ? 'Saving...' : editingPlug ? 'Save Changes' : 'Add Plug'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SmartPlugsPage({
  state,
  onOpenAddModal,
  onOpenEditModal,
  onDeletePlug,
  onOpenDevice,
  onInspect3D,
  onImportCsv,
}: {
  state: AppStatePayload;
  onOpenAddModal: () => void;
  onOpenEditModal: (plug: SmartPlugDevice) => void;
  onDeletePlug: (plugId: string) => Promise<void>;
  onOpenDevice: (plugId: string) => void;
  onInspect3D: (plugId: string) => void;
  onImportCsv: (
    plugId: string,
    csvText: string
  ) => Promise<{
    acceptedCount: number;
    rejectedDuplicates: number;
    rejectedInvalid: number;
    errors: string[];
  }>;
}) {
  const [selectedPlugForCsv, setSelectedPlugForCsv] = useState<string>(
    state.devices[0]?.id ?? ''
  );

  React.useEffect(() => {
    if (!state.devices.some((d) => d.id === selectedPlugForCsv)) {
      setSelectedPlugForCsv(state.devices[0]?.id ?? '');
    }
  }, [state.devices, selectedPlugForCsv]);

  const [csvText, setCsvText] = useState('');
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvResult, setCsvResult] = useState<{
    acceptedCount: number;
    rejectedDuplicates: number;
    rejectedInvalid: number;
    errors: string[];
  } | null>(null);
  const [importing, setImporting] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result ?? ''));
    };
    reader.readAsText(file);
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlugForCsv || !csvText.trim()) return;
    setImporting(true);
    try {
      const res = await onImportCsv(selectedPlugForCsv, csvText);
      setCsvResult(res);
    } finally {
      setImporting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0.94, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
      className="space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[22px] sm:text-[26px] font-medium tracking-tight text-[var(--text-1)]">
            Smart Plugs
          </h2>
          <p className="text-[13px] text-[var(--text-2)] mt-0.5">
            {state.devices.length} monitored outlets · Click thumbnail to inspect 3D hardware
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowCsvImport((v) => !v)}
            className="text-[13px] font-medium text-[var(--text-2)] hover:text-[var(--text-1)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" strokeWidth={1.5} />
            <span>{showCsvImport ? 'Hide CSV Import' : 'Import CSV'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="min-h-[40px] px-4 rounded-full text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            <span>Add Plug</span>
          </button>
        </div>
      </div>

      {/* Plug List */}
      <GlassPanel elevation="l1" className="p-6">
        <h3 className="text-[15px] font-medium text-[var(--text-1)]">
          Connected Plugs ({state.devices.length})
        </h3>

        {state.devices.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-[14px] font-medium text-[var(--text-1)]">
              No smart plugs added yet.
            </p>
            <p className="mt-1 text-[13px] text-[var(--text-2)]">
              Add your first smart plug to monitor live wattage, inspect its 3D model, and import history.
            </p>
            <button
              type="button"
              onClick={onOpenAddModal}
              className="mt-4 min-h-[40px] px-5 rounded-full text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer transition-opacity hover:opacity-90"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              <Plus className="w-4 h-4" strokeWidth={1.75} />
              <span>Add Smart Plug</span>
            </button>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-[var(--stroke-soft)]">
            {state.devices.map((plug) => (
              <div
                key={plug.id}
                className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <button
                    type="button"
                    aria-label={`Inspect ${plug.name} in 3D`}
                    title="View 3D appliance"
                    onClick={() => onInspect3D(plug.id)}
                    className="cursor-pointer rounded-[14px] transition-transform hover:scale-[1.04] shrink-0"
                  >
                    <DeviceImageFrame
                      src={plug.imageUrl}
                      alt={plug.name}
                      category={plug.category}
                      isOn={plug.isOn && plug.connectionStatus === 'online'}
                      size="sm"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenDevice(plug.id)}
                    className="min-w-0 text-left cursor-pointer group"
                  >
                    <p className="text-[15px] font-medium text-[var(--text-1)] group-hover:text-[var(--accent)] transition-colors">
                      {plug.name}
                    </p>
                    <p className="text-[12px] text-[var(--text-2)] mt-0.5">
                      {plug.room} · {DEVICE_CATEGORY_CATALOG[plug.category].label} ·{' '}
                      <span
                        style={{
                          color: plug.connectionStatus === 'online' ? 'var(--ok)' : 'var(--warn)',
                        }}
                      >
                        {plug.connectionStatus === 'online' ? 'Online' : 'Offline'}
                      </span>{' '}
                      · {formatIstTime(plug.lastUpdatedAt)} IST
                    </p>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
                  <span className="text-[13px] font-medium tabular-nums text-[var(--text-1)] mr-2">
                    {plug.watts !== null ? `${plug.watts} W` : 'Unavailable'} · {plug.plugMaxAmps}A
                  </span>

                  <button
                    type="button"
                    aria-label={`Edit ${plug.name}`}
                    onClick={() => onOpenEditModal(plug)}
                    className="min-h-[36px] px-3.5 rounded-full glass-l2 text-[12px] font-medium text-[var(--text-1)] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    aria-label={`Remove ${plug.name}`}
                    onClick={() => onDeletePlug(plug.id)}
                    className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-[var(--stroke-soft)] text-[var(--text-3)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassPanel>

      {/* CSV Backup Import (on demand) */}
      {showCsvImport && (
        <GlassPanel elevation="l1" className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-medium text-[var(--text-1)] flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
                <span>CSV Backup Import</span>
              </h3>
              <p className="mt-0.5 text-[12px] text-[var(--text-2)]">
                Format: timestamp, watts, current_amps, energy_kwh
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCsvText(SAMPLE_CSV_TEMPLATE)}
              className="min-h-[34px] px-4 rounded-full glass-l2 text-[12px] font-medium text-[var(--text-1)] cursor-pointer self-start sm:self-auto whitespace-nowrap"
            >
              Load Sample
            </button>
          </div>

          <form onSubmit={handleImportSubmit} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="csv-plug-select" className="block text-[12px] font-medium text-[var(--text-2)] mb-1">
                  Target Smart Plug
                </label>
                <select
                  id="csv-plug-select"
                  value={selectedPlugForCsv}
                  onChange={(e) => setSelectedPlugForCsv(e.target.value)}
                  className="w-full min-h-[42px] px-4 rounded-full border border-[var(--stroke-soft)] text-[13px] text-[var(--text-1)]"
                  style={{ backgroundColor: 'var(--glass-solid)' }}
                >
                  {state.devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.room})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="csv-file-input" className="block text-[12px] font-medium text-[var(--text-2)] mb-1">
                  Upload .CSV File
                </label>
                <label
                  htmlFor="csv-file-input"
                  className="w-full min-h-[42px] px-4 rounded-full glass-l2 text-[13px] text-[var(--text-1)] flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
                  <span>Choose CSV file</span>
                  <input
                    id="csv-file-input"
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            <div>
              <label htmlFor="csv-textarea" className="block text-[12px] font-medium text-[var(--text-2)] mb-1">
                CSV Content
              </label>
              <textarea
                id="csv-textarea"
                rows={4}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={SAMPLE_CSV_TEMPLATE}
                className="w-full p-3.5 rounded-[18px] bg-white/[0.06] border border-[var(--stroke-soft)] text-[12px] tabular-nums text-[var(--text-1)]"
              />
            </div>

            <button
              type="submit"
              disabled={importing || !csvText.trim() || !selectedPlugForCsv}
              className="min-h-[40px] px-5 rounded-full text-[13px] font-medium cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              {importing ? 'Validating & Importing...' : 'Import Backup Readings'}
            </button>
          </form>

          {csvResult && (
            <div className="mt-4 pt-4 border-t border-[var(--stroke-soft)] text-[12px] space-y-1.5">
              <div className="flex flex-wrap items-center gap-4 font-medium">
                <span className="flex items-center gap-1" style={{ color: 'var(--ok)' }}>
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                  Accepted: {csvResult.acceptedCount}
                </span>
                <span className="text-[var(--text-2)]">
                  Rejected duplicates: {csvResult.rejectedDuplicates}
                </span>
                <span style={{ color: 'var(--warn)' }}>
                  Rejected invalid: {csvResult.rejectedInvalid}
                </span>
              </div>
              {csvResult.errors.length > 0 && (
                <ul className="list-disc pl-5 text-[var(--text-2)] space-y-0.5">
                  {csvResult.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </GlassPanel>
      )}
    </motion.div>
  );
}
