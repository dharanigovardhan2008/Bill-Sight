import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, ShieldAlert, X } from 'lucide-react';
import { DEVICE_CATEGORY_CATALOG, SmartPlugDevice } from '../lib/types';
import { evaluateDeviceToggleSafety } from '../lib/control';
import { formatIstTime } from '../lib/tariff';
import { PlugSwitch } from './GlassPanel';
import { Device3DViewer } from './Device3DViewer';

export function Device3DModal({
  device,
  pending,
  onClose,
  onTogglePlug,
  onOpenFullDetail,
}: {
  device: SmartPlugDevice | null;
  pending: boolean;
  onClose: () => void;
  onTogglePlug: (device: SmartPlugDevice) => void;
  onOpenFullDetail: (plugId: string) => void;
}) {
  return (
    <AnimatePresence>
      {device && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="device-3d-modal-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="glass-l3 rounded-[28px] max-w-xl w-full p-5 sm:p-6 max-h-[92vh] overflow-y-auto text-[var(--text-1)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[12px] font-medium text-[var(--text-2)]">
                  3D Appliance View · {DEVICE_CATEGORY_CATALOG[device.category].label} · {device.room}
                </p>
                <h2 id="device-3d-modal-title" className="mt-0.5 text-[20px] font-medium text-[var(--text-1)]">
                  {device.name}
                </h2>
              </div>

              <button
                type="button"
                aria-label="Close 3D viewer"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.15] flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="mt-4">
              <Device3DViewer
                category={device.category}
                deviceName={device.name}
                isOn={device.isOn && device.connectionStatus === 'online'}
                watts={device.watts}
                fallbackImageUrl={device.imageUrl}
                heightClass="h-[290px] sm:h-[340px]"
              />
            </div>

            {(() => {
              const safety = evaluateDeviceToggleSafety(device, device.isOn ? 'off' : 'on');
              return (
                <>
                  <div className="mt-4 grid grid-cols-3 gap-3 rounded-[18px] bg-white/[0.05] border border-[var(--stroke-soft)] p-3.5 text-[12px]">
                    <div>
                      <span className="text-[var(--text-2)] block">Live Power</span>
                      <span className="mt-0.5 block tabular-nums text-[15px] font-medium text-[var(--text-1)]">
                        {device.watts !== null ? `${device.watts} W` : 'Unavailable'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-2)] block">Current Draw</span>
                      <span className="mt-0.5 block tabular-nums text-[15px] font-medium text-[var(--text-1)]">
                        {device.currentAmps !== null ? `${device.currentAmps.toFixed(2)} A` : 'Unavailable'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-2)] block">Updated (IST)</span>
                      <span className="mt-0.5 block tabular-nums text-[15px] font-medium text-[var(--text-1)]">
                        {formatIstTime(device.lastUpdatedAt)}
                      </span>
                    </div>
                  </div>

                  {!device.loadCompatible && (
                    <div className="mt-3 flex items-start gap-2 text-[12px]" style={{ color: 'var(--warn)' }}>
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                      <span>{safety.reason}</span>
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <PlugSwitch
                        checked={device.isOn}
                        pending={pending}
                        disabled={!safety.allowed}
                        disabledReason={safety.reason}
                        label={`Power switch for ${device.name}`}
                        onToggle={() => onTogglePlug(device)}
                      />
                      <span className="text-[12px] text-[var(--text-2)]">
                        {pending
                          ? 'Awaiting plug confirmation...'
                          : !safety.allowed
                            ? 'Locked for load safety'
                            : device.isOn
                              ? 'Switch Off'
                              : 'Switch On'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const id = device.id;
                        onClose();
                        onOpenFullDetail(id);
                      }}
                      className="min-h-[40px] px-4 rounded-full text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                    >
                      <span>Usage & Commands</span>
                      <ArrowUpRight className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  </div>
                </>
              );
            })()}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
