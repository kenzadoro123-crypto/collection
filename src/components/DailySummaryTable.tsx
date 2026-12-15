import React from 'react';
import { Download } from 'lucide-react';
import { DailySummary } from '../types';
import { formatDateLabel, formatNumber, formatPHP } from '../utils/formatters';

interface DailySummaryTableProps {
  summaries: DailySummary[];
  loading: boolean;
  onExportCsv: () => void;
}

export const DailySummaryTable: React.FC<DailySummaryTableProps> = ({
  summaries,
  loading,
  onExportCsv,
}) => {
  const totals = summaries.reduce(
    (acc, s) => ({
      produced: acc.produced + s.producedQty,
      sold: acc.sold + s.soldQty,
      wastage: acc.wastage + s.wastageQty,
      salesCount: acc.salesCount + s.salesCount,
      revenue: acc.revenue + s.revenue,
    }),
    { produced: 0, sold: 0, wastage: 0, salesCount: 0, revenue: 0 }
  );

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Daily Production &amp; Revenue Sheet</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Day-by-day totals across {formatNumber(summaries.length)} recorded day
            {summaries.length === 1 ? '' : 's'}
          </p>
        </div>

        <button
          type="button"
          disabled={summaries.length === 0}
          onClick={onExportCsv}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Download CSV
        </button>
      </div>

      {loading ? (
        <div className="p-6 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-5 bg-slate-100 rounded animate-pulse" />
          ))}
        </div>
      ) : summaries.length === 0 ? (
        <div className="py-12 px-6 text-center">
          <p className="text-sm font-medium text-slate-800">No daily summaries yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Each day you log production or egg sales will automatically roll up here.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-5">Date</th>
                <th className="py-2.5 px-4 text-right">Produced</th>
                <th className="py-2.5 px-4 text-right">Sold</th>
                <th className="py-2.5 px-4 text-right">Wastage</th>
                <th className="py-2.5 px-4 text-right">Transactions</th>
                <th className="py-2.5 px-5 text-right">Gross Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {summaries.map((day) => (
                <tr key={day.dateKey} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-2.5 px-5 whitespace-nowrap">
                    <span className="font-medium text-slate-900">{formatDateLabel(day.dateKey)}</span>
                    <span className="text-slate-400 ml-2 font-mono text-[11px]">{day.dateKey}</span>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-slate-700">
                    {formatNumber(day.producedQty)} pcs
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-medium text-slate-900">
                    {formatNumber(day.soldQty)} pcs
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-red-700">
                    {day.wastageQty > 0 ? `${formatNumber(day.wastageQty)} pcs` : '0'}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-slate-600">
                    {formatNumber(day.salesCount)}
                  </td>
                  <td className="py-2.5 px-5 text-right font-mono font-semibold text-slate-900">
                    {formatPHP(day.revenue)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900">
                <td className="py-3 px-5">Period Total</td>
                <td className="py-3 px-4 text-right font-mono">{formatNumber(totals.produced)} pcs</td>
                <td className="py-3 px-4 text-right font-mono">{formatNumber(totals.sold)} pcs</td>
                <td className="py-3 px-4 text-right font-mono text-red-700">
                  {formatNumber(totals.wastage)} pcs
                </td>
                <td className="py-3 px-4 text-right font-mono">{formatNumber(totals.salesCount)}</td>
                <td className="py-3 px-5 text-right font-mono text-amber-700">
                  {formatPHP(totals.revenue)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
};
