import React, { useMemo, useState } from 'react';
import { Search, Trash2, X } from 'lucide-react';
import { EntryType, LedgerEntry } from '../types';
import { formatDateLabel, formatNumber, formatPHP } from '../utils/formatters';

interface LedgerTableProps {
  entries: LedgerEntry[];
  fixedFilter?: EntryType | 'all';
  selectedMonth: string;
  selectedDate: string;
  onChangeDateFilter?: (dateKey: string) => void;
  onDeleteEntry: (entryId: string) => void;
}

export const LedgerTable: React.FC<LedgerTableProps> = ({
  entries,
  fixedFilter,
  selectedMonth,
  selectedDate,
  onChangeDateFilter,
  onDeleteEntry,
}) => {
  const [filter, setFilter] = useState<EntryType | 'all'>(fixedFilter ?? 'all');
  const [search, setSearch] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const activeFilter = fixedFilter ?? filter;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (activeFilter !== 'all' && entry.type !== activeFilter) return false;
      if (selectedDate && entry.dateKey !== selectedDate) return false;
      if (!selectedDate && selectedMonth !== 'all' && !entry.dateKey.startsWith(selectedMonth)) {
        return false;
      }
      if (!q) return true;
      return (
        entry.note.toLowerCase().includes(q) ||
        entry.customerName.toLowerCase().includes(q) ||
        entry.paymentMethod.toLowerCase().includes(q) ||
        entry.reason.toLowerCase().includes(q) ||
        entry.dateKey.includes(q)
      );
    });
  }, [entries, activeFilter, selectedMonth, selectedDate, search]);

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {fixedFilter === 'sale'
              ? 'Sales Transactions'
              : fixedFilter === 'production'
              ? 'Production Tray & Batch History'
              : 'Transactions & Activity'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {formatNumber(filtered.length)} record{filtered.length === 1 ? '' : 's'} shown
            {selectedDate ? ` · Date: ${selectedDate}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!fixedFilter && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['all', 'sale', 'production', 'wastage'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    activeFilter === tab
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab === 'all'
                    ? 'All'
                    : tab === 'sale'
                    ? 'Sales'
                    : tab === 'production'
                    ? 'Production'
                    : 'Wastage'}
                </button>
              ))}
            </div>
          )}

          {onChangeDateFilter && (
            <div className="flex items-center gap-1">
              <input
                type="date"
                aria-label="Filter by specific date"
                value={selectedDate}
                onChange={(e) => onChangeDateFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600 focus:bg-white"
              />
              {selectedDate && (
                <button
                  type="button"
                  onClick={() => onChangeDateFilter('')}
                  aria-label="Clear date filter"
                  className="p-1.5 text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer or note..."
              aria-label="Search ledger entries"
              className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg w-44 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600 focus:bg-white"
            />
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 px-6 text-center">
          <p className="text-sm font-medium text-slate-800">No entries match this filter</p>
          <p className="text-xs text-slate-500 mt-1">
            {entries.length === 0
              ? 'Use the form to record your first ₱15 egg sale or tray production.'
              : 'Try clearing the date/month filter or switching tabs.'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-5">Date</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">Customer / Details</th>
                <th className="py-2.5 px-4 text-right">Qty</th>
                <th className="py-2.5 px-4 text-right">Amount</th>
                <th className="py-2.5 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map((entry) => {
                const isConfirming = confirmId === entry.id;
                const typeLabel =
                  entry.type === 'sale'
                    ? 'Sale'
                    : entry.type === 'production'
                    ? 'Production'
                    : 'Wastage';
                const typeTextColor =
                  entry.type === 'sale'
                    ? 'text-amber-700 font-semibold'
                    : entry.type === 'production'
                    ? 'text-emerald-700 font-semibold'
                    : 'text-red-700 font-semibold';
                const qtyPrefix = entry.type === 'production' ? '+' : '−';

                const balanceDue =
                  entry.type === 'sale'
                    ? Math.max(0, Math.round((entry.totalAmount - entry.paidAmount) * 100) / 100)
                    : 0;

                const detailParts: string[] = [];
                if (entry.type === 'sale') {
                  if (entry.customerName) detailParts.push(entry.customerName);
                  detailParts.push(
                    entry.paymentMethod === 'Credit'
                      ? balanceDue > 0
                        ? `Payable (Due ${formatPHP(balanceDue)})`
                        : 'Payable (Settled)'
                      : entry.paymentMethod
                  );
                } else if (entry.type === 'wastage') {
                  detailParts.push(entry.reason);
                } else if (entry.isMonthlyBatch && entry.traysCount) {
                  detailParts.push(`${entry.traysCount} trays monthly batch`);
                } else if (entry.traysCount) {
                  detailParts.push(`${entry.traysCount} trays boiled`);
                } else {
                  detailParts.push('Boiled batch');
                }
                if (entry.type === 'production' && entry.trayCost && entry.trayCost > 0) {
                  detailParts.push(`${formatPHP(entry.trayCost)}/tray`);
                }
                if (entry.note) detailParts.push(entry.note);

                return (
                  <tr key={entry.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-5 whitespace-nowrap">
                      <span className="font-medium text-slate-900">
                        {entry.isMonthlyBatch
                          ? `${entry.dateKey.slice(0, 7)} (Month)`
                          : formatDateLabel(entry.dateKey)}
                      </span>
                      <span className="block text-[11px] font-mono text-slate-400">
                        {entry.dateKey}
                      </span>
                    </td>
                    <td className={`py-2.5 px-4 whitespace-nowrap ${typeTextColor}`}>
                      {typeLabel}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 max-w-xs truncate">
                      {detailParts.join(' · ')}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-medium whitespace-nowrap">
                      {entry.type === 'sale' && balanceDue > 0 ? (
                        <div>
                          <span className="text-amber-700">
                            {formatNumber(entry.quantity)} pcs
                          </span>
                          <span className="block text-[10px] font-sans text-slate-500">
                            Pending paid
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-900">
                          {qtyPrefix}
                          {formatNumber(entry.quantity)} pcs
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold whitespace-nowrap">
                      {entry.type === 'sale' ? (
                        balanceDue > 0 ? (
                          <div>
                            <span className="text-slate-500">Not in sales yet</span>
                            <span className="block text-[11px] text-amber-700">
                              Due {formatPHP(balanceDue)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-900">{formatPHP(entry.totalAmount)}</span>
                        )
                      ) : entry.type === 'production' && entry.totalCost && entry.totalCost > 0 ? (
                        <div>
                          <span className="text-slate-700">{formatPHP(entry.totalCost)}</span>
                          <span className="block text-[10px] font-sans text-slate-400">
                            Tray cost
                          </span>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-5 text-right whitespace-nowrap">
                      {isConfirming ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteEntry(entry.id);
                              setConfirmId(null);
                            }}
                            className="text-red-700 font-semibold hover:underline cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmId(null)}
                            className="text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmId(entry.id)}
                          aria-label={`Delete ${typeLabel} entry from ${entry.dateKey}`}
                          className="inline-flex items-center justify-center p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
