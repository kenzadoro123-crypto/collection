import React, { useMemo, useState } from 'react';
import { Search, Trash2 } from 'lucide-react';
import { EntryType, LedgerEntry } from '../types';
import { formatDateLabel, formatNumber, formatPHP } from '../utils/formatters';

interface LedgerTableProps {
  entries: LedgerEntry[];
  loading: boolean;
  fixedFilter?: EntryType | 'all';
  onDeleteEntry: (entry: LedgerEntry) => Promise<void>;
  hasMore?: boolean;
  onLoadMore?: () => void;
  loadingMore?: boolean;
}

export const LedgerTable: React.FC<LedgerTableProps> = ({
  entries,
  loading,
  fixedFilter,
  onDeleteEntry,
  hasMore = false,
  onLoadMore,
  loadingMore = false,
}) => {
  const [filter, setFilter] = useState<EntryType | 'all'>(fixedFilter ?? 'all');
  const [search, setSearch] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string>('');

  const activeFilter = fixedFilter ?? filter;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (activeFilter !== 'all' && entry.type !== activeFilter) return false;
      if (!q) return true;
      return (
        entry.note.toLowerCase().includes(q) ||
        entry.paymentMethod.toLowerCase().includes(q) ||
        entry.reason.toLowerCase().includes(q) ||
        entry.dateKey.includes(q)
      );
    });
  }, [entries, activeFilter, search]);

  async function handleConfirmDelete(entry: LedgerEntry) {
    setDeleteError('');
    setDeletingId(entry.id);
    try {
      await onDeleteEntry(entry);
      setConfirmId(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete entry.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {fixedFilter === 'sale'
              ? 'Sales Transactions'
              : fixedFilter === 'production'
              ? 'Production Batch History'
              : 'Recent Ledger Activity'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {formatNumber(filtered.length)} record{filtered.length === 1 ? '' : 's'} shown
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

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes or method..."
              aria-label="Search ledger entries"
              className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg w-48 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600 focus:bg-white"
            />
          </div>
        </div>
      </div>

      {deleteError && (
        <div className="px-5 py-2.5 bg-red-50 border-b border-red-200 text-xs text-red-700 flex items-center justify-between gap-2">
          <span>{deleteError}</span>
          <button
            type="button"
            onClick={() => setDeleteError('')}
            className="font-medium underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <div className="divide-y divide-slate-100">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="px-5 py-3 flex items-center justify-between gap-4">
              <div className="h-4 w-36 bg-slate-100 rounded animate-pulse" />
              <div className="h-4 w-24 bg-slate-100 rounded animate-pulse" />
              <div className="h-4 w-20 bg-slate-100 rounded animate-pulse" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-12 px-6 text-center">
          <p className="text-sm font-medium text-slate-800">No ledger entries found</p>
          <p className="text-xs text-slate-500 mt-1">
            {entries.length === 0
              ? 'Log a boiled production batch first, then record your ₱15 egg sales.'
              : 'Try clearing your search or switching the filter tab.'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-5">Date</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">Details &amp; Note</th>
                <th className="py-2.5 px-4 text-right">Qty</th>
                <th className="py-2.5 px-4 text-right">Revenue</th>
                <th className="py-2.5 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map((entry) => {
                const isConfirming = confirmId === entry.id;
                const isDeleting = deletingId === entry.id;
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

                const detailParts: string[] = [];
                if (entry.type === 'sale') {
                  detailParts.push(`${entry.paymentMethod} · ${formatPHP(entry.unitPrice)}/pc`);
                } else if (entry.type === 'wastage') {
                  detailParts.push(entry.reason);
                } else {
                  detailParts.push('Boiled batch');
                }
                if (entry.note) detailParts.push(entry.note);

                return (
                  <tr key={entry.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-5 whitespace-nowrap">
                      <span className="font-medium text-slate-900">
                        {formatDateLabel(entry.dateKey)}
                      </span>
                      <span className="block text-[11px] font-mono text-slate-400">
                        {entry.dateKey}
                      </span>
                    </td>
                    <td className={`py-2.5 px-4 whitespace-nowrap ${typeTextColor}`}>
                      {typeLabel}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 max-w-xs truncate">
                      {detailParts.join(' · ')}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-medium text-slate-900 whitespace-nowrap">
                      {qtyPrefix}
                      {formatNumber(entry.quantity)} pcs
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {entry.type === 'sale' ? formatPHP(entry.totalAmount) : '—'}
                    </td>
                    <td className="py-2.5 px-5 text-right whitespace-nowrap">
                      {isConfirming ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => handleConfirmDelete(entry)}
                            className="text-red-700 font-semibold hover:underline cursor-pointer disabled:opacity-50"
                          >
                            {isDeleting ? 'Deleting...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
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

      {hasMore && onLoadMore && (
        <div className="p-3 border-t border-slate-100 text-center bg-slate-50/50">
          <button
            type="button"
            disabled={loadingMore}
            onClick={onLoadMore}
            className="px-4 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
          >
            {loadingMore ? 'Loading older entries...' : 'Load Older Entries'}
          </button>
        </div>
      )}
    </section>
  );
};
