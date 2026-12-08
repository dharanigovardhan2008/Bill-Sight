import React from 'react';
import { motion } from 'motion/react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, CheckCircle2, Info, TrendingUp } from 'lucide-react';
import { AppStatePayload } from '../lib/types';
import { formatIstTime } from '../lib/tariff';
import { formatInr } from '../lib/format';
import { AnimatedInr, GlassPanel } from './GlassPanel';
import { NavPage } from './AppShell';

export function ForecastPage({
  state,
  onNavigate,
}: {
  state: AppStatePayload;
  onNavigate: (page: NavPage) => void;
}) {
  const { forecast, home } = state;
  const curr = home.tariff.currencySymbol;
  const overBudget = forecast.predictedTotalCost > home.monthlyBudget;
  const diffVsPrev = forecast.predictedTotalCost - forecast.prevCycleTotalCost;

  const chartData = forecast.dailySeries.map((pt) => ({
    dayLabel: pt.dayLabel,
    actualKwh: pt.actualKwh,
    predictedKwh: pt.predictedKwh,
    prevCycleKwh: pt.prevCycleKwh,
    rangeBand: pt.lowerKwh !== null && pt.upperKwh !== null ? [pt.lowerKwh, pt.upperKwh] : null,
    cumulativeActualCost: pt.cumulativeActualCost,
    cumulativePredictedCost: pt.cumulativePredictedCost,
    budgetLineCost: pt.budgetLineCost,
  }));

  return (
    <motion.div
      initial={{ opacity: 0.94, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
      className="space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium text-[var(--text-2)]">
            {forecast.cycleStartDate} to {forecast.cycleEndDate} · {formatIstTime(forecast.lastCalculatedAt)} IST
          </p>
          <h2 className="mt-1 text-[22px] sm:text-[26px] font-medium tracking-tight text-[var(--text-1)]">
            Forecast
          </h2>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('why-higher')}
          className="min-h-[40px] px-4 rounded-full text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap self-start sm:self-auto transition-opacity hover:opacity-90"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
        >
          <span>Why is it higher?</span>
          <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
        </button>
      </div>

      {forecast.limitedHistoryNotice && (
        <div
          className="rounded-[18px] px-4 py-3 text-[13px] flex items-start gap-2.5"
          style={{ backgroundColor: 'var(--warn-soft)', color: 'var(--warn)' }}
        >
          <Info className="w-4 h-4 mt-0.5 shrink-0" strokeWidth={1.5} />
          <span>{forecast.limitedHistoryNotice}</span>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <GlassPanel elevation="l1" className="p-6">
          <p className="text-[12px] text-[var(--text-2)]">Month-End Forecast</p>
          <p className="mt-2 text-[32px] font-medium tracking-tight text-[var(--text-1)]">
            <AnimatedInr value={forecast.predictedTotalCost} decimals={0} />
          </p>
          <p className="mt-1.5 text-[12px] text-[var(--text-2)] tabular-nums">
            Range {formatInr(forecast.predictedLowCost)} – {formatInr(forecast.predictedHighCost)}
          </p>
        </GlassPanel>

        <GlassPanel elevation="l1" className="p-6">
          <p className="text-[12px] text-[var(--text-2)]">Monthly Budget</p>
          <p className="mt-2 text-[32px] font-medium tracking-tight text-[var(--text-1)] tabular-nums">
            {formatInr(home.monthlyBudget)}
          </p>
          <p
            className="mt-1.5 text-[12px] font-medium tabular-nums"
            style={{ color: overBudget ? 'var(--warn)' : 'var(--ok)' }}
          >
            {overBudget
              ? `${formatInr(forecast.predictedTotalCost - home.monthlyBudget)} over`
              : `${formatInr(home.monthlyBudget - forecast.predictedTotalCost)} under`}
          </p>
        </GlassPanel>

        <GlassPanel elevation="l1" className="p-6">
          <p className="text-[12px] text-[var(--text-2)]">Previous Cycle</p>
          <p className="mt-2 text-[32px] font-medium tracking-tight text-[var(--text-1)] tabular-nums">
            {formatInr(forecast.prevCycleTotalCost)}
          </p>
          <p
            className="mt-1.5 text-[12px] font-medium tabular-nums"
            style={{ color: diffVsPrev >= 0 ? 'var(--warn)' : 'var(--ok)' }}
          >
            {diffVsPrev >= 0 ? '+' : '-'}
            {formatInr(Math.abs(diffVsPrev))} ({forecast.prevCycleTotalKwh.toFixed(0)} kWh)
          </p>
        </GlassPanel>
      </div>

      {/* Cumulative Bill Pace vs Budget Chart */}
      <GlassPanel elevation="l1" className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-medium text-[var(--text-1)] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
              <span>Actual vs Predicted Bill ({curr})</span>
            </h3>
            <p className="text-[12px] text-[var(--text-2)]">
              Solid: actual · Dashed: forecast · Amber: budget
            </p>
          </div>
          <span className="text-[12px] text-[var(--text-2)]">{forecast.methodLabel}</span>
        </div>

        <div className="mt-5 h-[270px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="dayLabel" tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} minTickGap={16} axisLine={false} tickLine={false} />
              <YAxis
                tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
                tickFormatter={(v) => `${curr}${Number(v).toLocaleString('en-IN')}`}
                width={62}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                formatter={(val, name) => [
                  `${curr}${Number(val ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`,
                  String(name ?? ''),
                ]}
                contentStyle={{
                  borderRadius: '14px',
                  border: '1px solid var(--stroke)',
                  backgroundColor: 'var(--glass-solid)',
                  color: 'var(--text-1)',
                  fontSize: '12px',
                }}
              />
              <ReferenceLine
                y={home.monthlyBudget}
                stroke="var(--warn)"
                strokeDasharray="6 4"
                strokeOpacity={0.8}
                label={{
                  value: `Budget ${formatInr(home.monthlyBudget)}`,
                  position: 'insideTopRight',
                  fill: 'var(--warn)',
                  fontSize: 11,
                }}
              />
              <Line
                type="monotone"
                dataKey="cumulativePredictedCost"
                name="Projected Total"
                stroke="var(--accent)"
                strokeDasharray="5 5"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="cumulativeActualCost"
                name="Actual to Date"
                stroke="var(--text-1)"
                strokeWidth={2.5}
                dot={false}
                connectNulls={false}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </GlassPanel>

      {/* Daily kWh & Forecast Range Chart */}
      <GlassPanel elevation="l1" className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[15px] font-medium text-[var(--text-1)]">Daily kWh & Range</h3>
          <span className="text-[12px] text-[var(--text-2)]">
            Monitored plugs · {forecast.historyDaysCount}d history
          </span>
        </div>

        <div className="mt-5 h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="dayLabel" tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} minTickGap={16} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} unit=" kWh" width={54} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  borderRadius: '14px',
                  border: '1px solid var(--stroke)',
                  backgroundColor: 'var(--glass-solid)',
                  color: 'var(--text-1)',
                  fontSize: '12px',
                }}
              />
              <Area
                type="monotone"
                dataKey="rangeBand"
                name="Forecast Range (kWh)"
                fill="var(--chart-band)"
                stroke="none"
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="prevCycleKwh"
                name="Previous Cycle"
                stroke="var(--text-3)"
                strokeDasharray="4 4"
                strokeWidth={1.6}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="actualKwh"
                name="Actual Daily kWh"
                stroke="var(--text-1)"
                strokeWidth={2.2}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="predictedKwh"
                name="Forecast Daily kWh"
                stroke="var(--accent)"
                strokeWidth={2.2}
                strokeDasharray="5 4"
                dot={false}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </GlassPanel>

      {/* Time-Based Backtest Comparison */}
      <GlassPanel elevation="l1" className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[15px] font-medium text-[var(--text-1)]">Model Backtest</h3>
          <span className="text-[12px] text-[var(--text-2)]">Time-split error vs baseline</span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse min-w-[460px]">
            <thead>
              <tr className="border-b border-[var(--stroke-soft)] text-[var(--text-2)]">
                <th className="py-2.5 font-medium">Model</th>
                <th className="py-2.5 font-medium text-right">MAE (kWh/day)</th>
                <th className="py-2.5 font-medium text-right">MAPE (%)</th>
                <th className="py-2.5 font-medium text-right">Selection</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--stroke-soft)]">
              {forecast.modelComparison.map((row) => (
                <tr key={row.modelName}>
                  <td className="py-3 font-medium text-[var(--text-1)]">{row.modelName}</td>
                  <td className="py-3 text-right tabular-nums text-[var(--text-2)]">
                    {row.maeKwh.toFixed(2)} kWh
                  </td>
                  <td className="py-3 text-right tabular-nums text-[var(--text-2)]">
                    {row.mapePercent.toFixed(1)}%
                  </td>
                  <td className="py-3 text-right">
                    {row.selected ? (
                      <span className="inline-flex items-center gap-1 text-[12px] font-medium" style={{ color: 'var(--ok)' }}>
                        <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                        Active
                      </span>
                    ) : (
                      <span className="text-[12px] text-[var(--text-3)]">Benchmarked</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassPanel>
    </motion.div>
  );
}
