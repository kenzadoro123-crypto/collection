import React, { useMemo, useState } from 'react';
import { DailySummary } from '../types';
import {
  formatMonthLabel,
  formatNumber,
  formatPHP,
  formatShortDay,
  getCurrentMonthKey,
  getLocalDateKey,
  getMonthDateKeys,
  shiftDateKey,
} from '../utils/formatters';

interface PerformanceChartProps {
  summaries: DailySummary[];
  selectedMonth: string; // 'YYYY-MM' or 'all'
  selectedDate: string; // 'YYYY-MM-DD' or ''
  onSelectDate?: (dateKey: string) => void;
}

interface DayBucket {
  dateKey: string;
  label: string;
  shortNum: string;
  producedQty: number;
  soldQty: number;
  wastageQty: number;
  revenue: number;
}

export const PerformanceChart: React.FC<PerformanceChartProps> = ({
  summaries,
  selectedMonth,
  selectedDate,
  onSelectDate,
}) => {
  const [rangeMode, setRangeMode] = useState<'7d' | '14d' | 'month'>('month');
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const effectiveMonthKey =
    selectedMonth === 'all' ? getCurrentMonthKey() : selectedMonth;

  const buckets: DayBucket[] = useMemo(() => {
    const map = new Map<string, DailySummary>();
    for (const item of summaries) {
      map.set(item.dateKey, item);
    }

    let keys: string[] = [];
    if (rangeMode === 'month') {
      keys = getMonthDateKeys(effectiveMonthKey);
    } else {
      const daysCount = rangeMode === '7d' ? 7 : 14;
      const today = getLocalDateKey();
      for (let i = daysCount - 1; i >= 0; i--) {
        keys.push(shiftDateKey(today, -i));
      }
    }

    return keys.map((dk) => {
      const found = map.get(dk);
      return {
        dateKey: dk,
        label: formatShortDay(dk),
        shortNum: String(Number(dk.slice(8, 10))),
        producedQty: found?.producedQty ?? 0,
        soldQty: found?.soldQty ?? 0,
        wastageQty: found?.wastageQty ?? 0,
        revenue: found?.revenue ?? 0,
      };
    });
  }, [summaries, rangeMode, effectiveMonthKey]);

  const maxQty = useMemo(() => {
    const peak = Math.max(...buckets.map((b) => Math.max(b.producedQty, b.soldQty)), 30);
    return Math.ceil(peak / 10) * 10;
  }, [buckets]);

  const periodTotals = useMemo(() => {
    return buckets.reduce(
      (acc, b) => ({
        produced: acc.produced + b.producedQty,
        sold: acc.sold + b.soldQty,
        revenue: acc.revenue + b.revenue,
      }),
      { produced: 0, sold: 0, revenue: 0 }
    );
  }, [buckets]);

  const activeBucket =
    buckets.find((b) => b.dateKey === hoveredKey) ??
    buckets.find((b) => b.dateKey === selectedDate) ??
    buckets.find((b) => b.dateKey === getLocalDateKey()) ??
    buckets[buckets.length - 1];

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {rangeMode === 'month'
              ? `${formatMonthLabel(effectiveMonthKey)} Daily Sales & Production`
              : `Daily Production & Sales Volume`}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 font-mono">
            {formatNumber(periodTotals.sold)} sold · {formatNumber(periodTotals.produced)} boiled ·{' '}
            {formatPHP(periodTotals.revenue)}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setRangeMode('7d')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              rangeMode === '7d'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            7 Days
          </button>
          <button
            type="button"
            onClick={() => setRangeMode('14d')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              rangeMode === '14d'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            14 Days
          </button>
          <button
            type="button"
            onClick={() => setRangeMode('month')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              rangeMode === 'month'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Full Month
          </button>
        </div>
      </div>

      {/* Selected / Hovered Day Readout */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-2.5 px-3 bg-slate-50 border border-slate-200/80 rounded-lg mb-4 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-900">
            {activeBucket?.label} ({activeBucket?.dateKey})
          </span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className="font-mono text-amber-700 font-medium">
            Sold {formatNumber(activeBucket?.soldQty ?? 0)} pcs
          </span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className="font-mono text-slate-600">
            Produced {formatNumber(activeBucket?.producedQty ?? 0)} pcs
          </span>
          {(activeBucket?.wastageQty ?? 0) > 0 && (
            <>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="font-mono text-red-600">
                Wastage {formatNumber(activeBucket?.wastageQty ?? 0)}
              </span>
            </>
          )}
        </div>
        <span className="font-mono font-semibold text-slate-900">
          {formatPHP(activeBucket?.revenue ?? 0)}
        </span>
      </div>

      {/* Bar Chart */}
      <div className="relative h-56 flex flex-col justify-end">
        <div className="absolute inset-0 bottom-7 flex flex-col justify-between pointer-events-none">
          {[maxQty, Math.round(maxQty / 2), 0].map((tick) => (
            <div key={tick} className="flex items-center gap-2 w-full">
              <span className="w-8 text-[10px] font-mono text-slate-400 text-right shrink-0">
                {tick}
              </span>
              <div className="flex-1 border-b border-dashed border-slate-200" />
            </div>
          ))}
        </div>

        <div className="relative z-10 pl-10 h-full pb-7 flex items-end gap-0.5 sm:gap-1">
          {buckets.map((bucket) => {
            const prodH = Math.max(
              bucket.producedQty > 0 ? 4 : 0,
              (bucket.producedQty / maxQty) * 100
            );
            const soldH = Math.max(
              bucket.soldQty > 0 ? 4 : 0,
              (bucket.soldQty / maxQty) * 100
            );
            const isActive =
              hoveredKey === bucket.dateKey || selectedDate === bucket.dateKey;

            return (
              <button
                key={bucket.dateKey}
                type="button"
                onMouseEnter={() => setHoveredKey(bucket.dateKey)}
                onFocus={() => setHoveredKey(bucket.dateKey)}
                onClick={() => {
                  setHoveredKey(bucket.dateKey);
                  onSelectDate?.(
                    selectedDate === bucket.dateKey ? '' : bucket.dateKey
                  );
                }}
                aria-label={`${bucket.label}: ${bucket.soldQty} sold, ${bucket.producedQty} boiled, ${formatPHP(bucket.revenue)}`}
                className={`flex-1 h-full flex flex-col justify-end items-center group cursor-pointer rounded-sm transition-colors ${
                  isActive ? 'bg-amber-50/80 ring-1 ring-amber-300/60' : ''
                }`}
              >
                <div className="w-full h-full flex items-end justify-center gap-px px-px">
                  <div
                    className="w-1/2 max-w-[14px] bg-slate-300 group-hover:bg-slate-400 rounded-t transition-all duration-150"
                    style={{ height: `${prodH}%` }}
                    title={`Produced: ${bucket.producedQty}`}
                  />
                  <div
                    className="w-1/2 max-w-[14px] bg-amber-600 group-hover:bg-amber-700 rounded-t transition-all duration-150"
                    style={{ height: `${soldH}%` }}
                    title={`Sold: ${bucket.soldQty}`}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* X-axis Labels */}
        <div className="pl-10 flex items-center gap-0.5 sm:gap-1 h-6">
          {buckets.map((bucket, idx) => {
            const showLabel =
              rangeMode === '7d' ||
              (rangeMode === '14d' && (idx % 2 === 0 || idx === buckets.length - 1)) ||
              (rangeMode === 'month' &&
                (idx === 0 || (idx + 1) % 5 === 0 || idx === buckets.length - 1));
            return (
              <div
                key={bucket.dateKey}
                className="flex-1 text-center text-[10px] font-mono text-slate-500 truncate"
              >
                {showLabel
                  ? rangeMode === 'month'
                    ? bucket.shortNum
                    : bucket.label
                  : ''}
              </div>
            );
          })}
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center justify-between pt-3 mt-2 border-t border-slate-100 text-xs text-slate-600">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-amber-600 inline-block" />
            Sold (Eggs)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-300 inline-block" />
            Boiled (Production)
          </span>
        </div>
        <span className="text-[11px] text-slate-400">
          Click any bar to filter by date
        </span>
      </div>
    </section>
  );
};
