import React, { useEffect, useState } from 'react';
import { Check, MinusCircle, PlusCircle, QrCode, ShoppingBag } from 'lucide-react';
import {
  EGGS_PER_TRAY,
  EntryType,
  MARIBANK_QR_PATH,
  MAX_CUSTOMER_NAME_LENGTH,
  MAX_NOTE_LENGTH,
  PaymentMethod,
  WastageReason,
} from '../types';
import { BusinessRuleError, RecordEntryInput } from '../services/ledgerService';
import {
  formatMonthLabel,
  formatNumber,
  formatPHP,
  formatTrayBreakdown,
  getCurrentMonthKey,
  getLocalDateKey,
} from '../utils/formatters';

interface QuickEntryPanelProps {
  unitPrice: number;
  currentStock: number;
  totalProduced: number;
  knownCustomers?: string[];
  initialMode?: EntryType;
  lockedMode?: boolean;
  selectedDateFilter?: string;
  selectedMonth?: string;
  onRecordEntry: (input: RecordEntryInput) => void;
  onSetMonthlyTrays: (
    monthKey: string,
    trays: number,
    note?: string,
    trayCost?: number
  ) => void;
  onShowQr: (amountDue?: number, customerName?: string) => void;
}

const SALE_PRESETS = [
  { qty: 1, label: '1 pc' },
  { qty: 2, label: '2 pcs' },
  { qty: 5, label: '5 pcs' },
  { qty: 10, label: '10 pcs' },
  { qty: 12, label: '12 (1 doz)' },
  { qty: 30, label: '30 (1 tray)' },
];

const PRODUCTION_TRAY_PRESETS = [
  { trays: 1, label: '1 tray (30)' },
  { trays: 2, label: '2 trays (60)' },
  { trays: 5, label: '5 trays (150)' },
  { trays: 10, label: '10 trays (300)' },
  { trays: 20, label: '20 trays (600)' },
  { trays: 30, label: '30 trays (900)' },
];

const PAYMENT_METHODS: Exclude<PaymentMethod, 'N/A'>[] = [
  'Cash',
  'MariBank QR',
  'GCash',
  'Maya',
  'Credit',
];

const WASTAGE_REASONS: Exclude<WastageReason, 'None'>[] = [
  'Cracked',
  'Spoiled',
  'Personal',
  'Other',
];

export const QuickEntryPanel: React.FC<QuickEntryPanelProps> = ({
  unitPrice,
  currentStock,
  totalProduced,
  knownCustomers = [],
  initialMode = 'sale',
  lockedMode = false,
  selectedDateFilter,
  selectedMonth,
  onRecordEntry,
  onSetMonthlyTrays,
  onShowQr,
}) => {
  const [mode, setMode] = useState<EntryType>(initialMode);
  const [quantityStr, setQuantityStr] = useState<string>(
    initialMode === 'production' ? '1' : initialMode === 'wastage' ? '1' : '2'
  );
  const [productionScope, setProductionScope] = useState<'monthly' | 'daily'>('daily');
  const [productionUnit, setProductionUnit] = useState<'trays' | 'pieces'>('trays');
  const [trayCostStr, setTrayCostStr] = useState<string>('');
  const [monthKey, setMonthKey] = useState<string>(
    selectedMonth && selectedMonth !== 'all' ? selectedMonth : getCurrentMonthKey()
  );
  const [dateKey, setDateKey] = useState<string>(selectedDateFilter || getLocalDateKey());

  const [paymentMethod, setPaymentMethod] = useState<Exclude<PaymentMethod, 'N/A'>>('Cash');
  const [customerName, setCustomerName] = useState<string>('');
  const [upfrontPaidStr, setUpfrontPaidStr] = useState<string>('0');
  const [reason, setReason] = useState<Exclude<WastageReason, 'None'>>('Cracked');
  const [note, setNote] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  useEffect(() => {
    setMode(initialMode);
    setQuantityStr(
      initialMode === 'production' ? '1' : initialMode === 'wastage' ? '1' : '2'
    );
    setErrorMsg('');
  }, [initialMode]);

  useEffect(() => {
    if (selectedDateFilter) {
      setDateKey(selectedDateFilter);
    }
  }, [selectedDateFilter]);

  useEffect(() => {
    if (selectedMonth && selectedMonth !== 'all') {
      setMonthKey(selectedMonth);
    }
  }, [selectedMonth]);

  const rawNum = Math.max(0, Math.floor(Number(quantityStr) || 0));
  const productionEggQty =
    mode === 'production'
      ? productionScope === 'monthly' || productionUnit === 'trays'
        ? rawNum * EGGS_PER_TRAY
        : rawNum
      : rawNum;

  const parsedQty = mode === 'production' ? productionEggQty : rawNum;
  const parsedTrayCost = Math.max(0, Math.round((Number(trayCostStr) || 0) * 100) / 100);
  const traySellingValue = Math.round(unitPrice * EGGS_PER_TRAY * 100) / 100;
  const profitPerTray =
    parsedTrayCost > 0 ? Math.round((traySellingValue - parsedTrayCost) * 100) / 100 : 0;
  const batchTrays = productionEggQty / EGGS_PER_TRAY;
  const totalBatchCost =
    parsedTrayCost > 0 ? Math.round(batchTrays * parsedTrayCost * 100) / 100 : 0;
  const totalBatchProfit =
    parsedTrayCost > 0
      ? Math.round((productionEggQty * unitPrice - totalBatchCost) * 100) / 100
      : 0;

  const saleTotal = Math.round(rawNum * unitPrice * 100) / 100;
  const upfrontPaid =
    paymentMethod === 'Credit'
      ? Math.min(saleTotal, Math.max(0, Number(upfrontPaidStr) || 0))
      : saleTotal;
  const payableCreated = Math.max(0, Math.round((saleTotal - upfrontPaid) * 100) / 100);

  const stockAfter =
    mode === 'production'
      ? currentStock + productionEggQty
      : mode === 'sale' && paymentMethod === 'Credit' && payableCreated > 0
      ? currentStock
      : currentStock - rawNum;

  function switchMode(nextMode: EntryType) {
    setMode(nextMode);
    setErrorMsg('');
    setSuccessMsg('');
    if (nextMode === 'production') {
      setQuantityStr(productionScope === 'monthly' ? '10' : '1');
    } else if (nextMode === 'sale') {
      setQuantityStr('2');
    } else {
      setQuantityStr('1');
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (rawNum < 1) {
      setErrorMsg(
        mode === 'production' && (productionScope === 'monthly' || productionUnit === 'trays')
          ? 'Enter at least 1 tray.'
          : 'Enter at least 1 egg.'
      );
      return;
    }

    try {
      if (mode === 'production' && productionScope === 'monthly') {
        onSetMonthlyTrays(
          monthKey,
          rawNum,
          note,
          parsedTrayCost > 0 ? parsedTrayCost : undefined
        );
        const msg =
          parsedTrayCost > 0
            ? `Saved ${formatNumber(rawNum)} trays (${formatNumber(rawNum * EGGS_PER_TRAY)} pcs) at ${formatPHP(parsedTrayCost)}/tray (${formatPHP(profitPerTray)} profit/tray)`
            : `Saved ${formatNumber(rawNum)} tray${rawNum === 1 ? '' : 's'} (${formatNumber(rawNum * EGGS_PER_TRAY)} pcs) for ${formatMonthLabel(monthKey)}`;
        setSuccessMsg(msg);
        setNote('');
        setTrayCostStr('');
        setTimeout(() => setSuccessMsg(''), 3500);
        return;
      }

      onRecordEntry({
        type: mode,
        dateKey,
        quantity: parsedQty,
        traysCount:
          mode === 'production' && productionUnit === 'trays' ? rawNum : undefined,
        trayCost:
          mode === 'production' && parsedTrayCost > 0 ? parsedTrayCost : undefined,
        unitPrice: mode === 'sale' ? unitPrice : 0,
        paidAmount: mode === 'sale' ? upfrontPaid : 0,
        paymentMethod: mode === 'sale' ? paymentMethod : 'N/A',
        customerName: mode === 'sale' ? customerName : '',
        reason: mode === 'wastage' ? reason : 'None',
        note,
      });

      const confirmation =
        mode === 'sale'
          ? paymentMethod === 'Credit'
            ? `Recorded ${formatPHP(payableCreated)} payable for ${customerName.trim()} (${rawNum} pcs)`
            : `Recorded sale of ${rawNum} pc${rawNum === 1 ? '' : 's'} (${formatPHP(saleTotal)})`
          : mode === 'production'
          ? parsedTrayCost > 0
            ? `Added ${formatNumber(parsedQty)} eggs at ${formatPHP(parsedTrayCost)}/tray · ${formatPHP(profitPerTray)} profit/tray`
            : `Added ${formatNumber(parsedQty)} boiled eggs on ${dateKey}`
          : `Logged ${rawNum} wastage egg${rawNum === 1 ? '' : 's'} (${reason})`;

      setSuccessMsg(confirmation);
      setNote('');
      if (mode === 'sale') {
        setCustomerName('');
        setUpfrontPaidStr('0');
      } else if (mode === 'production') {
        setTrayCostStr('');
      }
      setTimeout(() => setSuccessMsg(''), 3500);
    } catch (err) {
      if (err instanceof BusinessRuleError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to save entry.');
      }
    }
  }

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {mode === 'sale'
              ? `Input Egg Sale (${formatPHP(unitPrice)} / pc)`
              : mode === 'production'
              ? 'Production Trays Input'
              : 'Record Wastage / Adjustment'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {totalProduced > 0 || currentStock !== 0 ? (
              <>
                Current inventory:{' '}
                <span className="font-mono font-medium text-slate-800">
                  {formatNumber(currentStock)} pcs
                </span>
                {' · '}
                <span>{formatTrayBreakdown(currentStock)}</span>
              </>
            ) : (
              <span>1 tray = 30 eggs · MariBank QR &amp; payables supported</span>
            )}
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
            Trays Produced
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
        {/* Production Scope Toggle: Tray Batch (With Price) vs Monthly Trays Total */}
        {mode === 'production' && (
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setProductionScope('daily');
                if (quantityStr === '10') setQuantityStr('1');
              }}
              className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                productionScope === 'daily'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tray Batch (With Price)
            </button>
            <button
              type="button"
              onClick={() => {
                setProductionScope('monthly');
                setProductionUnit('trays');
              }}
              className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                productionScope === 'monthly'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Monthly Trays Total
            </button>
          </div>
        )}

        {/* Presets */}
        {mode === 'sale' && (
          <div>
            <span className="block text-xs font-medium text-slate-600 mb-2">
              Quick Quantity Presets
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SALE_PRESETS.map((preset) => {
                const isSelected = rawNum === preset.qty;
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

        {mode === 'production' && (productionScope === 'monthly' || productionUnit === 'trays') && (
          <div>
            <span className="block text-xs font-medium text-slate-600 mb-2">
              Quick Tray Presets (30 eggs / tray)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {PRODUCTION_TRAY_PRESETS.map((preset) => {
                const isSelected = rawNum === preset.trays;
                return (
                  <button
                    key={preset.trays}
                    type="button"
                    onClick={() => {
                      setQuantityStr(String(preset.trays));
                      setErrorMsg('');
                    }}
                    className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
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
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="entry-qty" className="block text-xs font-medium text-slate-700">
                {mode === 'production'
                  ? productionScope === 'monthly' || productionUnit === 'trays'
                    ? 'Trays Produced'
                    : 'Pieces Boiled'
                  : 'Quantity (eggs)'}
              </label>
              {mode === 'production' && productionScope === 'daily' && (
                <button
                  type="button"
                  onClick={() =>
                    setProductionUnit((u) => (u === 'trays' ? 'pieces' : 'trays'))
                  }
                  className="text-[11px] font-medium text-amber-700 hover:underline cursor-pointer"
                >
                  Switch to {productionUnit === 'trays' ? 'pieces' : 'trays'}
                </button>
              )}
            </div>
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
            {mode === 'production' && rawNum > 0 && (
              <p className="text-[11px] text-slate-500 mt-1 font-mono">
                {productionScope === 'monthly' || productionUnit === 'trays'
                  ? `= ${formatNumber(productionEggQty)} eggs (${formatPHP(productionEggQty * unitPrice)} sales value)`
                  : `= ${(rawNum / EGGS_PER_TRAY).toFixed(rawNum % EGGS_PER_TRAY === 0 ? 0 : 1)} trays`}
              </p>
            )}
          </div>

          {mode === 'production' && productionScope === 'monthly' ? (
            <div>
              <label htmlFor="entry-month" className="block text-xs font-medium text-slate-700 mb-1">
                Production Month
              </label>
              <input
                id="entry-month"
                type="month"
                required
                value={monthKey}
                onChange={(e) => setMonthKey(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
              />
            </div>
          ) : (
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
          )}
        </div>

        {/* Price per Tray input & live Profit per Tray preview */}
        {mode === 'production' && (
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="entry-tray-cost" className="block text-xs font-medium text-slate-700">
                  Cost Price per Tray (₱ / 30 eggs)
                </label>
                <span className="text-[11px] text-slate-500">
                  Sells for {formatPHP(traySellingValue)} / tray
                </span>
              </div>
              <input
                id="entry-tray-cost"
                type="number"
                min={0}
                max={100000}
                step="0.5"
                placeholder="e.g., 240 (leave blank if unknown)"
                value={trayCostStr}
                onChange={(e) => {
                  setTrayCostStr(e.target.value);
                  setErrorMsg('');
                }}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
              />
            </div>

            {parsedTrayCost > 0 && rawNum > 0 && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="block text-[11px] text-slate-500">Total Tray Cost</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {formatPHP(totalBatchCost)}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">Profit / Tray</span>
                  <span
                    className={`font-mono font-bold ${
                      profitPerTray >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {formatPHP(profitPerTray)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="block text-[11px] text-slate-500">Batch Profit</span>
                  <span
                    className={`font-mono font-bold ${
                      totalBatchProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {formatPHP(totalBatchProfit)}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Sale Customer Name & Payment Method */}
        {mode === 'sale' && (
          <>
            <div>
              <label htmlFor="sale-customer" className="block text-xs font-medium text-slate-700 mb-1">
                Customer Name {paymentMethod === 'Credit' ? '(required for payable)' : '(optional)'}
              </label>
              <input
                id="sale-customer"
                type="text"
                list="known-customers-list"
                maxLength={MAX_CUSTOMER_NAME_LENGTH}
                required={paymentMethod === 'Credit'}
                placeholder={
                  paymentMethod === 'Credit'
                    ? 'Enter customer name for payable tracking'
                    : 'Walk-in or enter customer name'
                }
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  setErrorMsg('');
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
              />
              {knownCustomers.length > 0 && (
                <datalist id="known-customers-list">
                  {knownCustomers.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              )}
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Payment Terms / Method
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {PAYMENT_METHODS.map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(pm);
                      setErrorMsg('');
                    }}
                    className={`py-2 px-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                      paymentMethod === pm
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {pm === 'Credit' ? 'Payable' : pm}
                  </button>
                ))}
              </div>
            </div>

            {/* Inline MariBank QR Preview when MariBank QR selected */}
            {paymentMethod === 'MariBank QR' && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={MARIBANK_QR_PATH}
                    alt="MariBank InstaPay QR"
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 object-contain bg-white border border-slate-200 rounded p-0.5 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      MariBank · InstaPay (****5515)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Amount due: <span className="font-mono font-semibold text-slate-800">{formatPHP(saleTotal)}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onShowQr(saleTotal, customerName.trim() || undefined)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  Show QR
                </button>
              </div>
            )}

            {/* Upfront Partial Pay when Credit / Payable selected */}
            {paymentMethod === 'Credit' && (
              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg grid grid-cols-2 gap-3 items-center">
                <div>
                  <label htmlFor="upfront-paid" className="block text-xs font-medium text-slate-800 mb-1">
                    Paid Today (₱)
                  </label>
                  <input
                    id="upfront-paid"
                    type="number"
                    min={0}
                    max={saleTotal}
                    step="0.5"
                    value={upfrontPaidStr}
                    onChange={(e) => setUpfrontPaidStr(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-amber-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                </div>
                <div className="text-right">
                  <span className="block text-[11px] text-amber-800">Payable Balance</span>
                  <span className="font-mono text-sm font-bold text-slate-900">
                    {formatPHP(payableCreated)}
                  </span>
                </div>
              </div>
            )}
          </>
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
                ? 'e.g., Due Friday, sari-sari reorder'
                : mode === 'production'
                ? 'e.g., Large white eggs, supplier batch'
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
              ? paymentMethod === 'Credit' && payableCreated > 0
                ? `${formatNumber(rawNum)} pcs · deducts stock when marked paid`
                : `${formatNumber(rawNum)} × ${formatPHP(unitPrice)}`
              : mode === 'production'
              ? productionScope === 'monthly'
                ? `Sets ${formatMonthLabel(monthKey)} tray batch`
                : 'Inventory after batch'
              : 'Inventory after deduction'}
          </span>
          <span className="font-mono font-semibold text-sm text-slate-900">
            {mode === 'sale'
              ? formatPHP(saleTotal)
              : mode === 'production' && productionScope === 'monthly'
              ? `${formatNumber(rawNum)} trays (${formatNumber(productionEggQty)} pcs)`
              : `${formatNumber(stockAfter)} pcs`}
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
          disabled={rawNum < 1}
          className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 disabled:text-slate-500 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {mode === 'sale'
            ? paymentMethod === 'Credit'
              ? `Record Payable · ${formatPHP(payableCreated)}`
              : `Record Sale · ${formatPHP(saleTotal)}`
            : mode === 'production'
            ? productionScope === 'monthly'
              ? `Save ${formatNumber(rawNum)} Monthly Trays`
              : `Add ${formatNumber(productionEggQty)} Boiled Eggs`
            : `Deduct ${formatNumber(rawNum)} Wastage`}
        </button>
      </form>
    </section>
  );
};
