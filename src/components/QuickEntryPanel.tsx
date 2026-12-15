import React, { useEffect, useState } from 'react';
import { Check, Loader2, MinusCircle, PlusCircle, ShoppingBag } from 'lucide-react';
import {
  EGGS_PER_TRAY,
  EntryType,
  MAX_NOTE_LENGTH,
  PaymentMethod,
  WastageReason,
} from '../types';
import { BusinessRuleError, recordLedgerEntry } from '../services/ledgerService';
import { formatNumber, formatPHP, formatTrayBreakdown, getLocalDateKey } from '../utils/formatters';

interface QuickEntryPanelProps {
  uid: string;
  unitPrice: number;
  currentStock: number;
  initialMode?: EntryType;
  lockedMode?: boolean;
  onSuccess?: (message: string) => void;
}

const SALE_PRESETS = [
  { qty: 1, label: '1 pc' },
  { qty: 2, label: '2 pcs' },
  { qty: 3, label: '3 pcs' },
  { qty: 5, label: '5 pcs' },
  { qty: 10, label: '10 pcs' },
  { qty: 12, label: '12 (1 doz)' },
  { qty: 30, label: '30 (1 tray)' },
];

const PRODUCTION_PRESETS = [
  { qty: 15, label: '15 (½ tray)' },
  { qty: 30, label: '30 (1 tray)' },
  { qty: 60, label: '60 (2 trays)' },
  { qty: 90, label: '90 (3 trays)' },
  { qty: 150, label: '150 (5 trays)' },
];

const PAYMENT_METHODS: Exclude<PaymentMethod, 'N/A'>[] = ['Cash', 'GCash', 'Maya', 'Credit'];
const WASTAGE_REASONS: Exclude<WastageReason, 'None'>[] = ['Cracked', 'Spoiled', 'Personal', 'Other'];

export const QuickEntryPanel: React.FC<QuickEntryPanelProps> = ({
  uid,
  unitPrice,
  currentStock,
  initialMode = 'sale',
  lockedMode = false,
  onSuccess,
}) => {
  const [mode, setMode] = useState<EntryType>(initialMode);
  const [quantityStr, setQuantityStr] = useState<string>(initialMode === 'production' ? '30' : '2');
  const [dateKey, setDateKey] = useState<string>(getLocalDateKey());
  const [paymentMethod, setPaymentMethod] = useState<Exclude<PaymentMethod, 'N/A'>>('Cash');
  const [reason, setReason] = useState<Exclude<WastageReason, 'None'>>('Cracked');
  const [note, setNote] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  useEffect(() => {
    setMode(initialMode);
    setQuantityStr(initialMode === 'production' ? '30' : initialMode === 'wastage' ? '1' : '2');
    setErrorMsg('');
  }, [initialMode]);

  const parsedQty = Math.max(0, Math.floor(Number(quantityStr) || 0));
  const saleTotal = Math.round(parsedQty * unitPrice * 100) / 100;
  const stockAfter =
    mode === 'production'
      ? currentStock + parsedQty
      : currentStock - parsedQty;
  const insufficientStock = mode !== 'production' && parsedQty > currentStock;

  function switchMode(nextMode: EntryType) {
    setMode(nextMode);
    setErrorMsg('');
    setSuccessMsg('');
    if (nextMode === 'production') {
      setQuantityStr('30');
    } else if (nextMode === 'sale') {
      setQuantityStr('2');
    } else {
      setQuantityStr('1');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (parsedQty < 1) {
      setErrorMsg('Enter at least 1 egg.');
      return;
    }

    setSubmitting(true);
    try {
      await recordLedgerEntry(uid, {
        type: mode,
        dateKey,
        quantity: parsedQty,
        unitPrice: mode === 'sale' ? unitPrice : 0,
        paymentMethod: mode === 'sale' ? paymentMethod : 'N/A',
        reason: mode === 'wastage' ? reason : 'None',
        note,
      });

      const confirmation =
        mode === 'sale'
          ? `Recorded sale of ${parsedQty} pc${parsedQty === 1 ? '' : 's'} (${formatPHP(saleTotal)})`
          : mode === 'production'
          ? `Added ${parsedQty} boiled egg${parsedQty === 1 ? '' : 's'} to stock`
          : `Logged ${parsedQty} wastage egg${parsedQty === 1 ? '' : 's'} (${reason})`;

      setSuccessMsg(confirmation);
      setNote('');
      onSuccess?.(confirmation);
      setTimeout(() => setSuccessMsg(''), 3500);
    } catch (err) {
      if (err instanceof BusinessRuleError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to save entry.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {mode === 'sale'
              ? `Record Egg Sale (${formatPHP(unitPrice)} / pc)`
              : mode === 'production'
              ? 'Log Boiled Production Batch'
              : 'Record Wastage / Adjustment'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Ready stock: <span className="font-mono font-medium text-slate-800">{formatNumber(currentStock)} pcs</span>
            {' · '}
            <span>{formatTrayBreakdown(currentStock)}</span>
          </p>
        </div>
      </div>

      {!lockedMode && (
        <div
          role="tablist"
          aria-label="Entry type"
          className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg mb-5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'sale'}
            onClick={() => switchMode('sale')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'sale'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            Sell Eggs
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'production'}
            onClick={() => switchMode('production')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'production'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Boil Batch
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'wastage'}
            onClick={() => switchMode('wastage')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'wastage'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MinusCircle className="w-3.5 h-3.5" />
            Wastage
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode !== 'wastage' && (
          <div>
            <span className="block text-xs font-medium text-slate-600 mb-2">
              {mode === 'sale' ? 'Quick Quantity Presets' : 'Batch Tray Presets'}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {(mode === 'sale' ? SALE_PRESETS : PRODUCTION_PRESETS).map((preset) => {
                const isSelected = parsedQty === preset.qty;
                return (
                  <button
                    key={preset.qty}
                    type="button"
                    onClick={() => {
                      setQuantityStr(String(preset.qty));
                      setErrorMsg('');
                    }}
                    className={`px-3 py-1.5 text-xs font-mono font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="entry-qty" className="block text-xs font-medium text-slate-700 mb-1">
              Quantity (eggs)
            </label>
            <input
              id="entry-qty"
              type="number"
              min={1}
              max={100000}
              step={1}
              required
              value={quantityStr}
              onChange={(e) => {
                setQuantityStr(e.target.value);
                setErrorMsg('');
              }}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
            />
            {mode === 'production' && parsedQty > 0 && (
              <p className="text-[11px] text-slate-500 mt-1 font-mono">
                = {(parsedQty / EGGS_PER_TRAY).toFixed(parsedQty % EGGS_PER_TRAY === 0 ? 0 : 1)} trays
              </p>
            )}
          </div>

          <div>
            <label htmlFor="entry-date" className="block text-xs font-medium text-slate-700 mb-1">
              Date
            </label>
            <input
              id="entry-date"
              type="date"
              required
              value={dateKey}
              onChange={(e) => setDateKey(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
            />
          </div>
        </div>

        {mode === 'sale' && (
          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Payment Method</span>
            <div className="grid grid-cols-4 gap-1.5">
              {PAYMENT_METHODS.map((pm) => (
                <button
                  key={pm}
                  type="button"
                  onClick={() => setPaymentMethod(pm)}
                  className={`py-2 px-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    paymentMethod === pm
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {pm}
                </button>
              ))}
            </div>
          </div>
        )}

        {mode === 'wastage' && (
          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Reason</span>
            <div className="grid grid-cols-4 gap-1.5">
              {WASTAGE_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReason(r)}
                  className={`py-2 px-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    reason === r
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label htmlFor="entry-note" className="block text-xs font-medium text-slate-700 mb-1">
            Note (optional)
          </label>
          <input
            id="entry-note"
            type="text"
            maxLength={MAX_NOTE_LENGTH}
            placeholder={
              mode === 'sale'
                ? 'e.g., Sari-sari store reorder, office merienda'
                : mode === 'production'
                ? 'e.g., Morning batch, large eggs'
                : 'e.g., Cracked shell during boiling'
            }
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
          />
        </div>

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
          <span className="text-slate-600">
            {mode === 'sale'
              ? `${formatNumber(parsedQty)} × ${formatPHP(unitPrice)}`
              : mode === 'production'
              ? 'Inventory after batch'
              : 'Inventory after deduction'}
          </span>
          <span
            className={`font-mono font-semibold text-sm ${
              insufficientStock
                ? 'text-red-600'
                : mode === 'sale'
                ? 'text-slate-900'
                : 'text-slate-800'
            }`}
          >
            {mode === 'sale'
              ? formatPHP(saleTotal)
              : `${formatNumber(Math.max(0, stockAfter))} pcs`}
          </span>
        </div>

        {insufficientStock && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            Only {formatNumber(currentStock)} boiled egg{currentStock === 1 ? '' : 's'} available in
            ready stock. Log a production batch first or reduce quantity.
          </p>
        )}

        {errorMsg && !insufficientStock && (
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
          disabled={submitting || parsedQty < 1 || insufficientStock}
          className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 disabled:text-slate-500 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Saving...
            </>
          ) : mode === 'sale' ? (
            `Record Sale · ${formatPHP(saleTotal)}`
          ) : mode === 'production' ? (
            `Add ${formatNumber(parsedQty)} Boiled Eggs`
          ) : (
            `Deduct ${formatNumber(parsedQty)} Wastage`
          )}
        </button>
      </form>
    </section>
  );
};
