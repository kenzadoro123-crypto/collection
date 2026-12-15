import React from 'react';
import { Download } from 'lucide-react';
import { DailySummary, MonthlySummary } from '../types';
import {
  formatDateLabel,
  formatMonthLabel,
  formatNumber,
  formatPHP,
} from '../utils/formatters';

interface DailySummaryTableProps {
  summaries: DailySummary[];
  monthlySummaries: MonthlySummary[];
  selectedMonth: string;
  onSelectMonth: (monthKey: string) => void;
  onSelectDate: (dateKey: string) => void;
  onExportCsv: () => void;
}

export const DailySummaryTable: React.FC<DailySummaryTableProps> = ({
  summaries,
  monthlySummaries,
  selectedMonth,
  onSelectMonth,
  onSelectDate,
  onExportCsv,
}) => {
  const visibleDays =
    selectedMonth === 'all'
      ? summaries
      : summaries.filter((s) => s.dateKey.startsWith(selectedMonth));

  const dayTotals = visibleDays.reduce(
    (acc, s) => ({
      produced: acc.produced + s.producedQty,
      sold: acc.sold + s.soldQty,
      wastage: acc.wastage + s.wastageQty,
      salesCount: acc.salesCount + s.salesCount,
      revenue: acc.revenue + s.revenue,
    }),
    { produced: 0, sold: 0, wastage: 0, salesCount: 0, revenue: 0 }
  );

  const monthTotals = monthlySummaries.reduce(
    (acc, m) => ({
      produced: acc.produced + m.producedQty,
      sold: acc.sold + m.soldQty,
      wastage: acc.wastage + m.wastageQty,
      salesCount: acc.salesCount + m.salesCount,
      revenue: acc.revenue + m.revenue,
    }),
    { produced: 0, sold: 0, wastage: 0, salesCount: 0, revenue: 0 }
  );

  return (
    <div className="space-y-6">
      {/* Monthly Rollup Sheet */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Monthly Revenue &amp; Volume</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any month row to filter the daily sheet below
            </p>
          </div>
          {selectedMonth !== 'all' && (
            <button
              type="button"
              onClick={() => onSelectMonth('all')}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              Show All Months
            </button>
          )}
        </div>

        {monthlySummaries.length === 0 ? (
          <div className="py-10 px-6 text-center">
            <p className="text-sm font-medium text-slate-800">No monthly records yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Sales and production entries automatically group by month here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-5">Month</th>
                  <th className="py-2.5 px-4 text-right">Active Days</th>
                  <th className="py-2.5 px-4 text-right">Produced</th>
                  <th className="py-2.5 px-4 text-right">Sold</th>
                  <th className="py-2.5 px-4 text-right">Wastage</th>
                  <th className="py-2.5 px-4 text-right">Transactions</th>
                  <th className="py-2.5 px-5 text-right">Monthly Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {monthlySummaries.map((m) => {
                  const isSelected = selectedMonth === m.monthKey;
                  return (
                    <tr
                      key={m.monthKey}
                      onClick={() => onSelectMonth(isSelected ? 'all' : m.monthKey)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-amber-50/70' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-2.5 px-5 whitespace-nowrap">
                        <span className="font-semibold text-slate-900">
                          {formatMonthLabel(m.monthKey)}
                        </span>
                        <span className="text-slate-400 ml-2 font-mono text-[11px]">
                          {m.monthKey}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-600">
                        {formatNumber(m.activeDays)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-700">
                        {formatNumber(m.producedQty)} pcs
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-medium text-slate-900">
                        {formatNumber(m.soldQty)} pcs
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-red-700">
                        {m.wastageQty > 0 ? `${formatNumber(m.wastageQty)} pcs` : '0'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-600">
                        {formatNumber(m.salesCount)}
                      </td>
                      <td className="py-2.5 px-5 text-right font-mono font-semibold text-amber-700">
                        {formatPHP(m.revenue)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900">
                  <td className="py-3 px-5">All-Time Total</td>
                  <td className="py-3 px-4 text-right font-mono">—</td>
                  <td className="py-3 px-4 text-right font-mono">
                    {formatNumber(monthTotals.produced)} pcs
                  </td>
                  <td className="py-3 px-4 text-right font-mono">
                    {formatNumber(monthTotals.sold)} pcs
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-red-700">
                    {formatNumber(monthTotals.wastage)} pcs
                  </td>
                  <td className="py-3 px-4 text-right font-mono">
                    {formatNumber(monthTotals.salesCount)}
                  </td>
                  <td className="py-3 px-5 text-right font-mono text-amber-700">
                    {formatPHP(monthTotals.revenue)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* Daily Breakdown Sheet */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Daily Breakdown ({formatMonthLabel(selectedMonth)})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatNumber(visibleDays.length)} recorded day{visibleDays.length === 1 ? '' : 's'}
            </p>
          </div>

          <button
            type="button"
            disabled={visibleDays.length === 0}
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download CSV
          </button>
        </div>

        {visibleDays.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <p className="text-sm font-medium text-slate-800">No daily records in this period</p>
            <p className="text-xs text-slate-500 mt-1">
              Each day you log sales or production will roll up here automatically.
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
                {visibleDays.map((day) => (
                  <tr
                    key={day.dateKey}
                    onClick={() => onSelectDate(day.dateKey)}
                    className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                  >
                    <td className="py-2.5 px-5 whitespace-nowrap">
                      <span className="font-medium text-slate-900">
                        {formatDateLabel(day.dateKey)}
                      </span>
                      <span className="text-slate-400 ml-2 font-mono text-[11px]">
                        {day.dateKey}
                      </span>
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
                  <td className="py-3 px-5">Selected Period Total</td>
                  <td className="py-3 px-4 text-right font-mono">
                    {formatNumber(dayTotals.produced)} pcs
                  </td>
                  <td className="py-3 px-4 text-right font-mono">
                    {formatNumber(dayTotals.sold)} pcs
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-red-700">
                    {formatNumber(dayTotals.wastage)} pcs
                  </td>
                  <td className="py-3 px-4 text-right font-mono">
                    {formatNumber(dayTotals.salesCount)}
                  </td>
                  <td className="py-3 px-5 text-right font-mono text-amber-700">
                    {formatPHP(dayTotals.revenue)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
