import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Check, Trash2 } from 'lucide-react';
import {
  CapitalChannel,
  CapitalRemittance,
  MAX_CUSTOMER_NAME_LENGTH,
  MAX_NOTE_LENGTH,
} from '../types';
import { BusinessRuleError } from '../services/ledgerService';
import {
  formatDateLabel,
  formatMonthLabel,
  formatNumber,
  formatPHP,
  getLocalDateKey,
} from '../utils/formatters';

interface CapitalRemittancePanelProps {
  remittances: CapitalRemittance[];
  periodRevenue: number;
  periodSoldQty: number;
  periodProductionCost: number;
  allTimeRevenue: number;
  allTimeTotalRemitted: number;
  allTimeProductionCost: number;
  remainingCapitalToRemit: number;
  avgCostPerTray: number;
  costedTraysCount: number;
  selectedMonth: string;
  selectedDate: string;
  compact?: boolean;
  onAddRemittance: (
    amount: number,
    dateKey: string,
    channel: CapitalChannel,
    recipient?: string,
    note?: string
  ) => void;
  onDeleteRemittance: (id: string) => void;
  onOpenFullView?: () => void;
}

const CHANNELS: CapitalChannel[] = ['Cash', 'MariBank QR', 'GCash', 'Maya'];

export const CapitalRemittancePanel: React.FC<CapitalRemittancePanelProps> = ({
  remittances,
  periodRevenue,
  periodSoldQty,
  periodProductionCost,
  allTimeRevenue,
  allTimeTotalRemitted,
  allTimeProductionCost,
  remainingCapitalToRemit,
  avgCostPerTray,
  costedTraysCount,
  selectedMonth,
  selectedDate,
  compact = false,
  onAddRemittance,
  onDeleteRemittance,
  onOpenFullView,
}) => {
  const [amountStr, setAmountStr] = useState<string>(
    remainingCapitalToRemit > 0 ? String(remainingCapitalToRemit) : ''
  );
  const [dateKey, setDateKey] = useState<string>(() => selectedDate || getLocalDateKey());
  const [channel, setChannel] = useState<CapitalChannel>('Cash');
  const [recipient, setRecipient] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  const filteredRemittances = useMemo(() => {
    return remittances.filter((r) => {
      if (selectedDate && r.dateKey !== selectedDate) return false;
      if (!selectedDate && selectedMonth !== 'all' && !r.dateKey.startsWith(selectedMonth)) {
        return false;
      }
      return true;
    });
  }, [remittances, selectedMonth, selectedDate]);

  const periodRemitted = useMemo(() => {
    return Math.round(
      filteredRemittances.reduce((sum, r) => sum + r.amount, 0) * 100
    ) / 100;
  }, [filteredRemittances]);

  const periodCashLeft = Math.round((periodRevenue - periodRemitted) * 100) / 100;
  const periodCostOfSold =
    costedTraysCount > 0
      ? Math.round((periodSoldQty / 30) * avgCostPerTray * 100) / 100
      : 0;
  const periodNetProfit =
    costedTraysCount > 0
      ? Math.round((periodRevenue - periodCostOfSold) * 100) / 100
      : 0;

  const parsedAmount = Math.max(0, Math.round((Number(amountStr) || 0) * 100) / 100);
  const projectedAllTimeCashLeft =
    Math.round((allTimeRevenue - allTimeTotalRemitted - parsedAmount) * 100) / 100;

  const visibleRows = compact ? filteredRemittances.slice(0, 5) : filteredRemittances;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    try {
      onAddRemittance(parsedAmount, dateKey, channel, recipient, note);
      setSuccessMsg(
        `Remitted ${formatPHP(parsedAmount)} capital via ${channel} on ${dateKey}`
      );
      setAmountStr('');
      setNote('');
      setTimeout(() => setSuccessMsg(''), 3500);
    } catch (err) {
      setErrorMsg(
        err instanceof BusinessRuleError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'Unable to record capital remittance.'
      );
    }
  }

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Capital Remittance &amp; Profit Tracker
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {selectedDate ? selectedDate : formatMonthLabel(selectedMonth)}
            <span aria-hidden="true" className="mx-1.5">·</span>
            {allTimeProductionCost > 0 ? (
              remainingCapitalToRemit > 0 ? (
                <span className="text-amber-700 font-medium">
                  Remaining tray capital to remit: {formatPHP(remainingCapitalToRemit)}
                </span>
              ) : (
                <span className="text-emerald-700 font-medium">
                  All recorded tray capital remitted ({formatPHP(allTimeTotalRemitted)})
                </span>
              )
            ) : (
              <span>Log capital remitted to track net cash profit left</span>
            )}
          </p>
        </div>

        {compact && onOpenFullView && (
          <button
            type="button"
            onClick={onOpenFullView}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            View Capital Ledger ({remittances.length})
          </button>
        )}
      </div>

      {/* 4-Column Capital vs Profit Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 px-5 py-4 bg-slate-50/70 border-b border-slate-200">
        <div>
          <p className="text-[11px] font-medium text-slate-500">Paid Sales Collected</p>
          <p className="text-base font-bold font-mono text-slate-900 mt-0.5">
            {formatPHP(periodRevenue)}
          </p>
          <p className="text-[11px] text-slate-500 font-mono mt-0.5">
            {formatNumber(periodSoldQty)} pcs sold
          </p>
        </div>

        <div>
          <p className="text-[11px] font-medium text-slate-500">Capital Remitted</p>
          <p className="text-base font-bold font-mono text-slate-900 mt-0.5">
            {formatPHP(periodRemitted)}
          </p>
          <p className="text-[11px] text-slate-500 font-mono mt-0.5">
            {periodProductionCost > 0
              ? `Tray cost: ${formatPHP(periodProductionCost)}`
              : `${filteredRemittances.length} remit${filteredRemittances.length === 1 ? '' : 's'}`}
          </p>
        </div>

        <div>
          <p className="text-[11px] font-medium text-slate-500">Profit Left (After Remit)</p>
          <p
            className={`text-base font-bold font-mono mt-0.5 ${
              periodCashLeft >= 0 ? 'text-amber-700' : 'text-red-700'
            }`}
          >
            {formatPHP(periodCashLeft)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Sales minus capital remitted
          </p>
        </div>

        <div>
          <p className="text-[11px] font-medium text-slate-500">Est. Net Profit (Eggs Sold)</p>
          <p
            className={`text-base font-bold font-mono mt-0.5 ${
              costedTraysCount === 0
                ? 'text-slate-400'
                : periodNetProfit >= 0
                ? 'text-emerald-700'
                : 'text-red-700'
            }`}
          >
            {costedTraysCount > 0 ? formatPHP(periodNetProfit) : '—'}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {costedTraysCount > 0
              ? `Tray cost/sold: ${formatPHP(periodCostOfSold)}`
              : 'Add tray prices to compute'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* Left: Remit Capital Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-5 p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-900">Record Capital Remittance</h3>
            {remainingCapitalToRemit > 0 && (
              <button
                type="button"
                onClick={() => {
                  setAmountStr(String(remainingCapitalToRemit));
                  setErrorMsg('');
                }}
                className="px-2 py-1 text-[11px] font-mono font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded hover:bg-amber-100 cursor-pointer"
              >
                Use Remaining ({formatPHP(remainingCapitalToRemit)})
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="capital-amount" className="block text-xs font-medium text-slate-700 mb-1">
                Amount to Remit (₱)
              </label>
              <input
                id="capital-amount"
                type="number"
                min={1}
                max={10000000}
                step="0.5"
                required
                placeholder="e.g., 1200"
                value={amountStr}
                onChange={(e) => {
                  setAmountStr(e.target.value);
                  setErrorMsg('');
                }}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
              />
            </div>

            <div>
              <label htmlFor="capital-date" className="block text-xs font-medium text-slate-700 mb-1">
                Remit Date
              </label>
              <input
                id="capital-date"
                type="date"
                required
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              Remittance Channel
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {CHANNELS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setChannel(c)}
                  className={`py-1.5 px-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    channel === c
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {c === 'MariBank QR' ? 'MariBank' : c}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="capital-recipient" className="block text-xs font-medium text-slate-700 mb-1">
                Remit To (optional)
              </label>
              <input
                id="capital-recipient"
                type="text"
                maxLength={MAX_CUSTOMER_NAME_LENGTH}
                placeholder="e.g., Capital Fund, Supplier"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
              />
            </div>

            <div>
              <label htmlFor="capital-note" className="block text-xs font-medium text-slate-700 mb-1">
                Note (optional)
              </label>
              <input
                id="capital-note"
                type="text"
                maxLength={MAX_NOTE_LENGTH}
                placeholder="e.g., Returned 5 trays capital"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-600">All-time cash left after remit</span>
            <span
              className={`font-mono font-semibold text-sm ${
                projectedAllTimeCashLeft >= 0 ? 'text-slate-900' : 'text-red-700'
              }`}
            >
              {formatPHP(projectedAllTimeCashLeft)}
            </span>
          </div>

          {errorMsg && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {errorMsg}
            </p>
          )}

          {successMsg && (
            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{successMsg}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={parsedAmount < 1}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowUpRight className="w-4 h-4" />
            Remit Capital · {formatPHP(parsedAmount)}
          </button>
        </form>

        {/* Right: Remittance History */}
        <div className="lg:col-span-7">
          {visibleRows.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <p className="text-sm font-medium text-slate-800">
                No capital remittances recorded in this period
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Enter an amount on the left whenever you remit capital back to track your exact profit left.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/40 text-[11px] font-semibold text-slate-500">
                    <th className="py-2.5 px-5">Date &amp; Details</th>
                    <th className="py-2.5 px-4">Channel</th>
                    <th className="py-2.5 px-4 text-right">Capital Remitted</th>
                    <th className="py-2.5 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {visibleRows.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-5">
                        <span className="font-semibold text-slate-900 block">
                          {formatDateLabel(item.dateKey)}
                          {item.recipient ? ` · ${item.recipient}` : ''}
                        </span>
                        <span className="text-[11px] text-slate-500 block">
                          {item.dateKey}
                          {item.note ? ` · ${item.note}` : ''}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {item.channel}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {formatPHP(item.amount)}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onDeleteRemittance(item.id)}
                          aria-label={`Delete capital remittance from ${item.dateKey}`}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900">
                    <td className="py-3 px-5" colSpan={2}>
                      Total Remitted ({selectedDate || formatMonthLabel(selectedMonth)})
                    </td>
                    <td className="py-3 px-4 text-right font-mono">
                      {formatPHP(periodRemitted)}
                    </td>
                    <td className="py-3 px-5" />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
