import React, { useMemo, useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { EGGS_PER_TRAY, LedgerEntry } from '../types';
import {
  formatDateLabel,
  formatMonthLabel,
  formatNumber,
  formatPHP,
} from '../utils/formatters';

interface TrayProfitPanelProps {
  entries: LedgerEntry[];
  unitPrice: number;
  selectedMonth: string;
  selectedDate: string;
  compact?: boolean;
  onUpdateTrayCost: (entryId: string, trayCost: number) => void;
  onOpenProductionTab?: () => void;
}

export const TrayProfitPanel: React.FC<TrayProfitPanelProps> = ({
  entries,
  unitPrice,
  selectedMonth,
  selectedDate,
  compact = false,
  onUpdateTrayCost,
  onOpenProductionTab,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPriceStr, setEditPriceStr] = useState<string>('');
  const [editError, setEditError] = useState<string>('');

  const traySellingValue = Math.round(unitPrice * EGGS_PER_TRAY * 100) / 100;

  const productionEntries = useMemo(() => {
    return entries.filter((e) => {
      if (e.type !== 'production') return false;
      if (selectedDate && e.dateKey !== selectedDate) return false;
      if (!selectedDate && selectedMonth !== 'all' && !e.dateKey.startsWith(selectedMonth)) {
        return false;
      }
      return true;
    });
  }, [entries, selectedMonth, selectedDate]);

  const periodStats = useMemo(() => {
    let totalTrays = 0;
    let costedTrays = 0;
    let totalCost = 0;
    let totalCostedSellValue = 0;

    for (const e of productionEntries) {
      const trays = e.quantity / EGGS_PER_TRAY;
      totalTrays += trays;
      if (e.trayCost && e.trayCost > 0) {
        const batchCost =
          e.totalCost && e.totalCost > 0
            ? e.totalCost
            : Math.round(trays * e.trayCost * 100) / 100;
        costedTrays += trays;
        totalCost = Math.round((totalCost + batchCost) * 100) / 100;
        totalCostedSellValue = Math.round(
          (totalCostedSellValue + e.quantity * unitPrice) * 100
        ) / 100;
      }
    }

    const avgCostPerTray =
      costedTrays > 0 ? Math.round((totalCost / costedTrays) * 100) / 100 : 0;
    const avgProfitPerTray =
      costedTrays > 0
        ? Math.round((traySellingValue - avgCostPerTray) * 100) / 100
        : 0;
    const totalExpectedProfit =
      costedTrays > 0
        ? Math.round((totalCostedSellValue - totalCost) * 100) / 100
        : 0;

    return {
      totalTrays,
      costedTrays,
      totalCost,
      avgCostPerTray,
      avgProfitPerTray,
      totalExpectedProfit,
    };
  }, [productionEntries, unitPrice, traySellingValue]);

  function startEdit(entry: LedgerEntry) {
    setEditingId(entry.id);
    setEditPriceStr(entry.trayCost ? String(entry.trayCost) : '');
    setEditError('');
  }

  function saveEdit(entryId: string) {
    const val = Math.round((Number(editPriceStr) || 0) * 100) / 100;
    if (!Number.isFinite(val) || val < 1) {
      setEditError('Enter price > ₱0');
      return;
    }
    onUpdateTrayCost(entryId, val);
    setEditingId(null);
    setEditPriceStr('');
    setEditError('');
  }

  const displayedRows = compact ? productionEntries.slice(0, 4) : productionEntries;

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Tray Cost &amp; Profit per Tray
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {selectedDate ? selectedDate : formatMonthLabel(selectedMonth)}
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span>Selling value: {formatPHP(traySellingValue)} / tray ({formatPHP(unitPrice)} × 30 pcs)</span>
          </p>
        </div>

        {compact && onOpenProductionTab && (
          <button
            type="button"
            onClick={onOpenProductionTab}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            Add / Edit Tray Prices
          </button>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 px-5 py-4 bg-slate-50/70 border-b border-slate-200">
        <div>
          <p className="text-[11px] font-medium text-slate-500">Avg Price / Tray</p>
          <p className="text-base font-bold font-mono text-slate-900 mt-0.5">
            {periodStats.costedTrays > 0 ? formatPHP(periodStats.avgCostPerTray) : '—'}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-slate-500">Avg Profit / Tray</p>
          <p
            className={`text-base font-bold font-mono mt-0.5 ${
              periodStats.costedTrays === 0
                ? 'text-slate-400'
                : periodStats.avgProfitPerTray >= 0
                ? 'text-emerald-700'
                : 'text-red-700'
            }`}
          >
            {periodStats.costedTrays > 0 ? formatPHP(periodStats.avgProfitPerTray) : '—'}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-slate-500">Total Tray Cost</p>
          <p className="text-base font-bold font-mono text-slate-900 mt-0.5">
            {periodStats.costedTrays > 0 ? formatPHP(periodStats.totalCost) : '—'}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-slate-500">Est. Batch Profit</p>
          <p
            className={`text-base font-bold font-mono mt-0.5 ${
              periodStats.costedTrays === 0
                ? 'text-slate-400'
                : periodStats.totalExpectedProfit >= 0
                ? 'text-amber-700'
                : 'text-red-700'
            }`}
          >
            {periodStats.costedTrays > 0
              ? formatPHP(periodStats.totalExpectedProfit)
              : '—'}
          </p>
        </div>
      </div>

      {displayedRows.length === 0 ? (
        <div className="py-10 px-6 text-center">
          <p className="text-sm font-medium text-slate-800">
            No tray production batches logged yet
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Add a tray batch with its cost price per tray to see your exact profit per tray.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/40 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-5">Batch Date &amp; Note</th>
                <th className="py-2.5 px-4 text-right">Trays</th>
                <th className="py-2.5 px-4 text-right">Price / Tray</th>
                <th className="py-2.5 px-4 text-right">Profit / Tray</th>
                <th className="py-2.5 px-5 text-right">Batch Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {displayedRows.map((entry) => {
                const trays = entry.quantity / EGGS_PER_TRAY;
                const traysLabel = Number.isInteger(trays)
                  ? `${formatNumber(trays)} tray${trays === 1 ? '' : 's'}`
                  : `${trays.toFixed(1)} trays`;
                const hasCost = Boolean(entry.trayCost && entry.trayCost > 0);
                const costPerTray = entry.trayCost ?? 0;
                const profitPerTray = hasCost
                  ? Math.round((traySellingValue - costPerTray) * 100) / 100
                  : 0;
                const batchProfit = hasCost
                  ? Math.round((profitPerTray * trays) * 100) / 100
                  : 0;
                const isEditing = editingId === entry.id;

                return (
                  <tr key={entry.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5">
                      <span className="font-medium text-slate-900 block">
                        {entry.isMonthlyBatch
                          ? `${entry.dateKey.slice(0, 7)} Monthly Batch`
                          : formatDateLabel(entry.dateKey)}
                      </span>
                      <span className="text-[11px] text-slate-500 block">
                        {entry.dateKey}
                        {entry.note ? ` · ${entry.note}` : ''}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <span className="font-mono font-medium text-slate-900 block">
                        {traysLabel}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {formatNumber(entry.quantity)} pcs
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex items-center justify-end gap-1">
                          <input
                            type="number"
                            min={1}
                            step="0.5"
                            autoFocus
                            placeholder="₱/tray"
                            value={editPriceStr}
                            onChange={(e) => {
                              setEditPriceStr(e.target.value);
                              setEditError('');
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                saveEdit(entry.id);
                              } else if (e.key === 'Escape') {
                                setEditingId(null);
                              }
                            }}
                            className="w-20 px-2 py-1 text-xs font-mono bg-white border border-amber-400 rounded focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => saveEdit(entry.id)}
                            className="px-2 py-1 text-[11px] font-semibold bg-amber-600 text-white rounded hover:bg-amber-700 cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-1.5 py-1 text-[11px] text-slate-500 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : hasCost ? (
                        <button
                          type="button"
                          onClick={() => startEdit(entry)}
                          className="inline-flex items-center gap-1 font-mono font-semibold text-slate-900 hover:text-amber-700 cursor-pointer"
                          title="Edit price per tray"
                        >
                          <span>{formatPHP(costPerTray)}</span>
                          <Pencil className="w-3 h-3 text-slate-400" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEdit(entry)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded hover:bg-amber-100 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          Add Price
                        </button>
                      )}
                      {isEditing && editError && (
                        <span className="block text-[10px] text-red-600 mt-0.5">
                          {editError}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono whitespace-nowrap">
                      {hasCost ? (
                        <div>
                          <span
                            className={`font-bold ${
                              profitPerTray >= 0 ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {formatPHP(profitPerTray)}
                          </span>
                          <span className="block text-[11px] text-slate-500">
                            {formatPHP(profitPerTray / EGGS_PER_TRAY)} / pc
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-5 text-right font-mono font-bold whitespace-nowrap">
                      {hasCost ? (
                        <span
                          className={
                            batchProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                          }
                        >
                          {formatPHP(batchProfit)}
                        </span>
                      ) : (
                        <span className="text-slate-400 font-normal">—</span>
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
