import React, { useState } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, Bell, CheckCheck, Info, Sparkles } from 'lucide-react';
import { AppStatePayload } from '../lib/types';
import { formatIstTime } from '../lib/tariff';
import { formatInr } from '../lib/format';
import { GlassPanel } from './GlassPanel';

export function AlertsTipsPage({
  state,
  onMarkAlertRead,
  onMarkAllRead,
  onRefreshTipsWording,
}: {
  state: AppStatePayload;
  onMarkAlertRead: (alertId: string, read: boolean) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onRefreshTipsWording: () => Promise<{ usedGemini: boolean; note?: string }>;
}) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [refreshingTips, setRefreshingTips] = useState(false);
  const [tipsNote, setTipsNote] = useState<string | null>(null);

  const displayedAlerts =
    filter === 'unread' ? state.alerts.filter((a) => !a.read) : state.alerts;

  const handleRefreshTips = async () => {
    setRefreshingTips(true);
    setTipsNote(null);
    try {
      const res = await onRefreshTipsWording();
      if (res.note) {
        setTipsNote(res.note);
      } else if (res.usedGemini) {
        setTipsNote('Saving tips wording refined via server-side Gemini API. Numbers remain from our own calculations.');
      }
    } finally {
      setRefreshingTips(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0.94, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
      className="space-y-6"
    >
      <div>
        <h2 className="text-[22px] sm:text-[26px] font-medium tracking-tight text-[var(--text-1)]">
          Alerts & Saving Tips
        </h2>
      </div>

      {/* Alerts Section */}
      <GlassPanel elevation="l1" className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h3 className="text-[15px] font-medium text-[var(--text-1)] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
              <span>Alerts ({state.alerts.filter((a) => !a.read).length})</span>
            </h3>

            <div className="inline-flex items-center gap-1 p-1 rounded-full border border-[var(--stroke-soft)] bg-white/[0.05]">
              {(['all', 'unread'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`min-h-[30px] px-3.5 rounded-full text-[12px] font-medium capitalize cursor-pointer transition-colors ${
                    filter === f ? 'bg-white/[0.15] text-[var(--text-1)]' : 'text-[var(--text-2)]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onMarkAllRead}
            className="min-h-[36px] px-4 rounded-full glass-l2 text-[12px] font-medium text-[var(--text-1)] inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <CheckCheck className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Mark All Read</span>
          </button>
        </div>

        <div className="mt-4 divide-y divide-[var(--stroke-soft)]">
          {displayedAlerts.length === 0 ? (
            <p className="py-6 text-[13px] text-[var(--text-2)] text-center">
              {filter === 'unread' ? 'No unread alerts.' : 'No alerts.'}
            </p>
          ) : (
            displayedAlerts.map((alert) => {
              const Icon = alert.severity === 'warning' || alert.severity === 'critical' ? AlertTriangle : Info;
              const isWarn = alert.severity === 'warning' || alert.severity === 'critical';

              return (
                <div
                  key={alert.id}
                  className={`py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    alert.read ? 'opacity-60' : ''
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <Icon
                      className="w-4 h-4 mt-1 shrink-0"
                      strokeWidth={1.5}
                      style={{ color: isWarn ? 'var(--warn)' : 'var(--accent)' }}
                    />
                    <div>
                      <p className="text-[14px] font-medium text-[var(--text-1)]">
                        {alert.title}
                        {!alert.read && (
                          <span className="ml-2 text-[11px] font-medium" style={{ color: 'var(--warn)' }}>
                            Unread
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-[13px] text-[var(--text-2)]">{alert.message}</p>
                      <p className="mt-1 text-[11px] text-[var(--text-3)] tabular-nums">
                        {formatIstTime(alert.createdAt)} IST
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onMarkAlertRead(alert.id, !alert.read)}
                    className="min-h-[34px] px-4 rounded-full glass-l2 text-[12px] font-medium text-[var(--text-1)] shrink-0 cursor-pointer self-start sm:self-center"
                  >
                    {alert.read ? 'Unread' : 'Mark Read'}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </GlassPanel>

      {/* Saving Tips Section */}
      <GlassPanel elevation="l1" className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-medium text-[var(--text-1)]">Saving Tips</h3>
            <p className="text-[12px] text-[var(--text-2)] mt-0.5">
              Calculated from your tariff & monitored usage
            </p>
          </div>

          <button
            type="button"
            onClick={handleRefreshTips}
            disabled={refreshingTips}
            className="min-h-[40px] px-4 rounded-full text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 self-start sm:self-auto whitespace-nowrap transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <Sparkles className="w-4 h-4" strokeWidth={1.5} />
            <span>{refreshingTips ? 'Updating...' : 'Refresh Wording'}</span>
          </button>
        </div>

        {tipsNote && (
          <div
            className="mt-4 rounded-[16px] px-4 py-2.5 text-[12px]"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            {tipsNote}
          </div>
        )}

        {state.tips.length === 0 ? (
          <p className="mt-5 py-6 text-center text-[13px] text-[var(--text-2)]">
            No saving tips yet. Add smart plugs and monitor appliances to see tailored energy-saving recommendations.
          </p>
        ) : (
          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            {state.tips.map((tip) => (
              <GlassPanel key={tip.id} elevation="l2" className="p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h4 className="text-[15px] font-medium text-[var(--text-1)]">{tip.title}</h4>
                    <span
                      className="tabular-nums text-[13px] font-medium shrink-0"
                      style={{ color: 'var(--ok)' }}
                    >
                      Save {formatInr(tip.estimatedMonthlyCostSaved)}/mo
                    </span>
                  </div>
                  <p className="mt-2 text-[13px] text-[var(--text-2)] leading-relaxed">
                    {tip.description}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-[var(--stroke-soft)] text-[12px] text-[var(--text-2)] space-y-1">
                  <p className="tabular-nums font-medium text-[var(--text-1)]">
                    Est. {tip.estimatedMonthlyKwhSaved.toFixed(1)} kWh saved/mo
                  </p>
                  <p className="text-[var(--text-3)]">{tip.assumption}</p>
                </div>
              </GlassPanel>
            ))}
          </div>
        )}
      </GlassPanel>
    </motion.div>
  );
}
