import React from 'react';
import { motion } from 'motion/react';
import { ArrowDownRight, ArrowUpRight, Cpu, Plug } from 'lucide-react';
import { AppStatePayload } from '../lib/types';
import { formatInr } from '../lib/format';
import { GlassPanel } from './GlassPanel';

export function WhyHigherPage({
  state,
  onOpenDevice,
}: {
  state: AppStatePayload;
  onOpenDevice: (plugId: string) => void;
}) {
  const { whyHigher } = state;
  const isHigher = whyHigher.extraCost >= 0;

  return (
    <motion.div
      initial={{ opacity: 0.94, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
      className="space-y-6"
    >
      <div>
        <p className="text-[12px] font-medium text-[var(--text-2)]">Plug Readings · Model SHAP</p>
        <h2 className="mt-1 text-[22px] sm:text-[26px] font-medium tracking-tight text-[var(--text-1)]">
          Why Your Bill Is {isHigher ? 'Higher' : 'Lower'}
        </h2>
      </div>

      {/* Plain-Language Summary */}
      <GlassPanel elevation="l1" className="p-6 sm:p-7">
        <div>
          <span className="text-[12px] text-[var(--text-2)]">Projected vs Previous Cycle</span>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <span
              className="text-[32px] sm:text-[38px] font-medium tabular-nums tracking-tight"
              style={{ color: isHigher ? 'var(--warn)' : 'var(--ok)' }}
            >
              {isHigher ? '+' : '-'}
              {formatInr(Math.abs(whyHigher.extraCost))}
            </span>
            <span
              className="inline-flex items-center gap-1 text-[14px] font-medium"
              style={{ color: isHigher ? 'var(--warn)' : 'var(--ok)' }}
            >
              {isHigher ? (
                <ArrowUpRight className="w-4 h-4" strokeWidth={1.5} />
              ) : (
                <ArrowDownRight className="w-4 h-4" strokeWidth={1.5} />
              )}
              <span className="tabular-nums">
                {Math.abs(whyHigher.percentChange).toFixed(1)}% ({whyHigher.extraKwh >= 0 ? '+' : ''}
                {whyHigher.extraKwh.toFixed(1)} kWh)
              </span>
            </span>
          </div>
        </div>

        <p className="mt-4 pt-4 border-t border-[var(--stroke-soft)] text-[14px] sm:text-[15px] text-[var(--text-2)] leading-relaxed">
          {whyHigher.plainSummary}
        </p>
      </GlassPanel>

      {/* 1. Measured Change by Smart Plug (Physical Readings) */}
      <GlassPanel elevation="l1" className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-[15px] font-medium text-[var(--text-1)] flex items-center gap-2">
            <Plug className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
            <span>Change by Device (Plug Readings)</span>
          </h3>
          <span className="text-[12px] text-[var(--text-2)]">Per-device cost is an estimate</span>
        </div>

        {whyHigher.deviceDeltas.length === 0 ? (
          <p className="mt-4 py-6 text-center text-[13px] text-[var(--text-2)]">
            No smart plugs added yet. Add devices to compare cycle consumption by appliance.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-[13px] border-collapse min-w-[540px]">
              <thead>
                <tr className="border-b border-[var(--stroke-soft)] text-[var(--text-2)]">
                  <th className="py-2.5 font-medium">Appliance</th>
                  <th className="py-2.5 font-medium text-right">Prev</th>
                  <th className="py-2.5 font-medium text-right">Projected</th>
                  <th className="py-2.5 font-medium text-right">Delta</th>
                  <th className="py-2.5 font-medium text-right">Est. Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--stroke-soft)]">
                {whyHigher.deviceDeltas.map((d) => {
                  const up = d.deltaKwh > 0;
                  return (
                    <tr key={d.plugId} className="hover:bg-white/[0.04]">
                      <td className="py-3">
                        <button
                          type="button"
                          onClick={() => onOpenDevice(d.plugId)}
                          className="font-medium text-[var(--text-1)] hover:text-[var(--accent)] text-left cursor-pointer"
                        >
                          {d.name}
                        </button>
                        <span className="block text-[12px] text-[var(--text-2)]">{d.room}</span>
                      </td>
                      <td className="py-3 text-right tabular-nums text-[var(--text-2)]">
                        {d.prevCycleKwh.toFixed(1)} kWh
                      </td>
                      <td className="py-3 text-right tabular-nums text-[var(--text-1)]">
                        {d.projectedCycleKwh.toFixed(1)} kWh
                      </td>
                      <td
                        className="py-3 text-right tabular-nums font-medium"
                        style={{ color: up ? 'var(--warn)' : 'var(--ok)' }}
                      >
                        {up ? '+' : ''}
                        {d.deltaKwh.toFixed(1)} kWh
                      </td>
                      <td
                        className="py-3 text-right tabular-nums font-medium"
                        style={{ color: d.estimatedDeltaCost > 0 ? 'var(--warn)' : 'var(--ok)' }}
                      >
                        {d.estimatedDeltaCost > 0 ? '+' : '-'}
                        {formatInr(Math.abs(d.estimatedDeltaCost))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </GlassPanel>

      {/* 2. Separate SHAP Model Factors */}
      <GlassPanel elevation="l1" className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-[15px] font-medium text-[var(--text-1)] flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
            <span>Model Factors (SHAP)</span>
          </h3>
          <span className="text-[12px] text-[var(--text-2)]">Explains prediction, not proven cause</span>
        </div>

        {whyHigher.shapFactors.length === 0 ? (
          <p className="mt-4 py-6 text-center text-[13px] text-[var(--text-2)]">
            Model drivers will appear once your smart plugs record energy usage.
          </p>
        ) : (
          <div className="mt-5 space-y-4">
            {whyHigher.shapFactors.map((factor) => {
              const maxAbs = Math.max(
                1,
                ...whyHigher.shapFactors.map((f) => Math.abs(f.impactKwh))
              );
              const widthPct = Math.min(100, Math.round((Math.abs(factor.impactKwh) / maxAbs) * 100));
              const positive = factor.impactKwh >= 0;

              return (
                <div key={factor.feature}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[14px]">
                    <span className="font-medium text-[var(--text-1)]">{factor.feature}</span>
                    <span
                      className="tabular-nums text-[12px] font-medium"
                      style={{ color: positive ? 'var(--warn)' : 'var(--ok)' }}
                    >
                      {positive ? '+' : ''}
                      {factor.impactKwh.toFixed(1)} kWh ({positive ? '+' : '-'}
                      {formatInr(Math.abs(factor.impactCost))})
                    </span>
                  </div>
                  <p className="text-[12px] text-[var(--text-2)] mt-0.5">{factor.detail}</p>
                  <div className="mt-2 h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: positive ? 'var(--warn)' : 'var(--ok)',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </GlassPanel>
    </motion.div>
  );
}
