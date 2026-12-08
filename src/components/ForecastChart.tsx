import React, { useMemo } from 'react';
import {
  Area,
  ComposedChart,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ForecastResult } from '../lib/types';
import { formatInr } from '../lib/format';

interface ChartDatum {
  dayLabel: string;
  actualCost: number | null;
  projectedCost: number | null;
  bandRange: [number, number] | null;
}

export function ForecastChart({
  forecast,
  monthlyBudget,
}: {
  forecast: ForecastResult;
  monthlyBudget: number;
}) {
  const { data, todayPoint } = useMemo(() => {
    const series = forecast.dailySeries;
    const lastActualIdx = series.reduce(
      (acc, pt, idx) => (pt.cumulativeActualCost !== null ? idx : acc),
      0
    );
    const totalLen = Math.max(1, series.length - 1);
    const lowEnd = forecast.predictedLowCost;
    const highEnd = forecast.predictedHighCost;
    const predEnd = Math.max(1, forecast.predictedTotalCost);

    const mapped: ChartDatum[] = series.map((pt, idx) => {
      const actualCost = pt.cumulativeActualCost !== null ? Math.round(pt.cumulativeActualCost) : null;
      const projectedCost =
        pt.cumulativePredictedCost !== null
          ? Math.round(pt.cumulativePredictedCost)
          : actualCost;

      let bandRange: [number, number] | null = null;
      if (idx >= lastActualIdx && projectedCost !== null) {
        const progress =
          totalLen > lastActualIdx
            ? (idx - lastActualIdx) / (totalLen - lastActualIdx)
            : 1;
        const lowRatio = lowEnd / predEnd;
        const highRatio = highEnd / predEnd;
        const lowVal = Math.round(projectedCost * (1 - (1 - lowRatio) * progress));
        const highVal = Math.round(projectedCost * (1 + (highRatio - 1) * progress));
        bandRange = [lowVal, highVal];
      }

      return {
        dayLabel: pt.dayLabel,
        actualCost,
        projectedCost: idx >= lastActualIdx ? projectedCost : null,
        bandRange,
      };
    });

    const todayItem = mapped[lastActualIdx];
    return {
      data: mapped,
      todayPoint:
        todayItem && todayItem.actualCost !== null
          ? { dayLabel: todayItem.dayLabel, value: todayItem.actualCost }
          : null,
    };
  }, [forecast]);

  return (
    <figure className="mt-5" aria-label="Cycle spend and month-end forecast chart">
      <div className="h-[196px] sm:h-[210px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 14, right: 12, left: -12, bottom: 0 }}>
            <defs>
              <linearGradient id="actualSpendGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.32} />
                <stop offset="95%" stopColor="var(--accent)" stopOpacity={0.01} />
              </linearGradient>
            </defs>

            <XAxis
              dataKey="dayLabel"
              axisLine={false}
              tickLine={false}
              minTickGap={22}
              tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              width={56}
              tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
              tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
            />

            <Tooltip
              cursor={{ stroke: 'var(--stroke)', strokeDasharray: '3 3' }}
              content={({ active, payload, label }) => {
                if (!active || !payload || payload.length === 0) return null;
                const actualEntry = payload.find((p) => p.dataKey === 'actualCost');
                const projEntry = payload.find((p) => p.dataKey === 'projectedCost');
                const val = Number(actualEntry?.value ?? projEntry?.value ?? 0);
                const isProj = actualEntry?.value == null;
                return (
                  <div className="glass-l3 rounded-[14px] px-3 py-2 text-xs">
                    <p className="text-[var(--text-2)]">{label}</p>
                    <p className="mt-0.5 font-medium text-[var(--text-1)] tabular-nums">
                      {isProj ? 'Projected: ' : 'Spent: '}
                      {formatInr(val)}
                    </p>
                  </div>
                );
              }}
            />

            <ReferenceLine
              y={monthlyBudget}
              stroke="var(--warn)"
              strokeOpacity={0.65}
              strokeDasharray="4 4"
              label={{
                value: `Budget ${formatInr(monthlyBudget)}`,
                position: 'insideTopLeft',
                fill: 'var(--warn)',
                fontSize: 11,
              }}
            />

            <Area
              type="monotone"
              dataKey="bandRange"
              name="Confidence range"
              stroke="none"
              fill="var(--chart-band)"
              isAnimationActive={false}
            />

            <Area
              type="monotone"
              dataKey="actualCost"
              name="Actual spend"
              stroke="var(--accent)"
              strokeWidth={2.25}
              fill="url(#actualSpendGrad)"
              connectNulls={false}
              isAnimationActive={false}
            />

            <Line
              type="monotone"
              dataKey="projectedCost"
              name="Projected path"
              stroke="var(--accent)"
              strokeOpacity={0.8}
              strokeDasharray="5 5"
              strokeWidth={2}
              dot={false}
              connectNulls
              isAnimationActive={false}
            />

            {todayPoint && (
              <ReferenceDot
                x={todayPoint.dayLabel}
                y={todayPoint.value}
                r={5}
                fill="var(--accent)"
                stroke="var(--bg-0)"
                strokeWidth={2}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <figcaption className="sr-only">
        Cumulative spend through day {forecast.daysElapsed} is {formatInr(forecast.actualCostToDate)}.
        Projected month-end total is {formatInr(forecast.predictedTotalCost)} within a range of{' '}
        {formatInr(forecast.predictedLowCost)} to {formatInr(forecast.predictedHighCost)}, compared
        to a monthly budget of {formatInr(monthlyBudget)}.
      </figcaption>
    </figure>
  );
}
