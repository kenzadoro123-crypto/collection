import React, { useMemo, useState } from 'react';
import { CheckCircle2, Plus, QrCode, Search, Trash2 } from 'lucide-react';
import { LedgerEntry, ManualPayable, MAX_CUSTOMER_NAME_LENGTH, MAX_NOTE_LENGTH } from '../types';
import { BusinessRuleError } from '../services/ledgerService';
import { formatDateLabel, formatNumber, formatPHP, getLocalDateKey } from '../utils/formatters';

interface CustomersPayablesViewProps {
  entries: LedgerEntry[];
  manualPayables: ManualPayable[];
  unitPrice: number;
  onAddManualPayable: (
    customerName: string,
    totalAmount: number,
    dateKey: string,
    note?: string
  ) => void;
  onRecordPayment: (
    source: 'sale' | 'manual',
    id: string,
    paymentAmount: number
  ) => void;
  onDeleteManualPayable: (id: string) => void;
  onShowQr: (amountDue?: number, customerName?: string) => void;
}

interface UnifiedPayableItem {
  id: string;
  source: 'sale' | 'manual';
  customerName: string;
  dateKey: string;
  description: string;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  note: string;
}

export const CustomersPayablesView: React.FC<CustomersPayablesViewProps> = ({
  entries,
  manualPayables,
  unitPrice,
  onAddManualPayable,
  onRecordPayment,
  onDeleteManualPayable,
  onShowQr,
}) => {
  const [filterStatus, setFilterStatus] = useState<'open' | 'settled' | 'all'>('open');
  const [search, setSearch] = useState('');
  const [payingId, setPayingId] = useState<string | null>(null);
  const [partialAmountStr, setPartialAmountStr] = useState('');
  const [payError, setPayError] = useState('');

  // Manual payable form state
  const [customerName, setCustomerName] = useState('');
  const [inputMode, setInputMode] = useState<'amount' | 'eggs'>('amount');
  const [amountOrEggsStr, setAmountOrEggsStr] = useState('');
  const [dateKey, setDateKey] = useState(getLocalDateKey());
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');

  const items: UnifiedPayableItem[] = useMemo(() => {
    const creditSales: UnifiedPayableItem[] = entries
      .filter(
        (e) =>
          e.type === 'sale' &&
          (e.paymentMethod === 'Credit' || e.totalAmount - e.paidAmount > 0.009)
      )
      .map((e) => ({
        id: e.id,
        source: 'sale',
        customerName: e.customerName || 'Unnamed Customer',
        dateKey: e.dateKey,
        description: `${formatNumber(e.quantity)} eggs @ ${formatPHP(e.unitPrice)}`,
        totalAmount: e.totalAmount,
        paidAmount: e.paidAmount,
        balanceDue: Math.max(0, Math.round((e.totalAmount - e.paidAmount) * 100) / 100),
        note: e.note,
      }));

    const manual: UnifiedPayableItem[] = manualPayables.map((p) => ({
      id: p.id,
      source: 'manual',
      customerName: p.customerName,
      dateKey: p.dateKey,
      description: 'Customer payable',
      totalAmount: p.totalAmount,
      paidAmount: p.paidAmount,
      balanceDue: Math.max(0, Math.round((p.totalAmount - p.paidAmount) * 100) / 100),
      note: p.note,
    }));

    return [...creditSales, ...manual].sort((a, b) =>
      b.dateKey.localeCompare(a.dateKey)
    );
  }, [entries, manualPayables]);

  const customerSummary = useMemo(() => {
    const map = new Map<string, { name: string; totalDue: number; orders: number }>();
    let totalOutstanding = 0;
    let totalCollected = 0;
    let openCount = 0;

    for (const item of items) {
      totalOutstanding += item.balanceDue;
      totalCollected += item.paidAmount;
      if (item.balanceDue > 0.009) {
        openCount += 1;
        const key = item.customerName.toLowerCase();
        const existing = map.get(key) ?? {
          name: item.customerName,
          totalDue: 0,
          orders: 0,
        };
        existing.totalDue = Math.round((existing.totalDue + item.balanceDue) * 100) / 100;
        existing.orders += 1;
        map.set(key, existing);
      }
    }

    return {
      totalOutstanding: Math.round(totalOutstanding * 100) / 100,
      totalCollected: Math.round(totalCollected * 100) / 100,
      openCount,
      customersWithBalance: Array.from(map.values()).sort(
        (a, b) => b.totalDue - a.totalDue
      ),
    };
  }, [items]);

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filterStatus === 'open' && item.balanceDue <= 0.009) return false;
      if (filterStatus === 'settled' && item.balanceDue > 0.009) return false;
      if (!q) return true;
      return (
        item.customerName.toLowerCase().includes(q) ||
        item.note.toLowerCase().includes(q) ||
        item.dateKey.includes(q)
      );
    });
  }, [items, filterStatus, search]);

  const computedManualAmount =
    inputMode === 'amount'
      ? Number(amountOrEggsStr) || 0
      : (Math.floor(Number(amountOrEggsStr) || 0) * unitPrice);

  function handleAddPayable(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    try {
      const extraNote =
        inputMode === 'eggs' && Number(amountOrEggsStr) > 0
          ? `${Math.floor(Number(amountOrEggsStr))} eggs @ ${formatPHP(unitPrice)}${note ? ` · ${note}` : ''}`
          : note;
      onAddManualPayable(customerName, computedManualAmount, dateKey, extraNote);
      setCustomerName('');
      setAmountOrEggsStr('');
      setNote('');
    } catch (err) {
      setFormError(
        err instanceof BusinessRuleError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'Unable to save payable.'
      );
    }
  }

  function handlePartialSubmit(item: UnifiedPayableItem) {
    setPayError('');
    try {
      onRecordPayment(item.source, item.id, Number(partialAmountStr));
      setPayingId(null);
      setPartialAmountStr('');
    } catch (err) {
      setPayError(
        err instanceof Error ? err.message : 'Enter a valid payment amount.'
      );
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Unpaid Payables</p>
          <p className="text-2xl font-bold font-mono text-amber-700 mt-1.5">
            {formatPHP(customerSummary.totalOutstanding)}
          </p>
          <p className="text-xs text-slate-600 mt-2">
            <span className="font-mono">{formatNumber(customerSummary.openCount)}</span> open
            {customerSummary.openCount === 1 ? ' balance' : ' balances'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Collected from Payables</p>
          <p className="text-2xl font-bold font-mono text-emerald-700 mt-1.5">
            {formatPHP(customerSummary.totalCollected)}
          </p>
          <p className="text-xs text-slate-600 mt-2">
            Payments settled on credit accounts
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Customers with Balance</p>
          <p className="text-2xl font-bold font-mono text-slate-900 mt-1.5">
            {formatNumber(customerSummary.customersWithBalance.length)}
          </p>
          <p className="text-xs text-slate-600 mt-2 truncate">
            {customerSummary.customersWithBalance.length > 0
              ? `Top: ${customerSummary.customersWithBalance[0].name} (${formatPHP(customerSummary.customersWithBalance[0].totalDue)})`
              : 'All customer accounts settled'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add Customer Payable Form */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-base font-semibold text-slate-900">Add Customer &amp; Payable</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Record an unpaid balance directly or use Credit in Sales Input.
          </p>

          <form onSubmit={handleAddPayable} className="space-y-3.5">
            <div>
              <label htmlFor="payable-customer" className="block text-xs font-medium text-slate-700 mb-1">
                Customer Name
              </label>
              <input
                id="payable-customer"
                type="text"
                required
                maxLength={MAX_CUSTOMER_NAME_LENGTH}
                placeholder="e.g., Mang Tony, Aling Nena"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setInputMode('amount')}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  inputMode === 'amount'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Peso Amount (₱)
              </button>
              <button
                type="button"
                onClick={() => setInputMode('eggs')}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  inputMode === 'eggs'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                By Eggs (× {formatPHP(unitPrice)})
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="payable-val" className="block text-xs font-medium text-slate-700 mb-1">
                  {inputMode === 'amount' ? 'Amount (₱)' : 'Egg Qty (pcs)'}
                </label>
                <input
                  id="payable-val"
                  type="number"
                  min={1}
                  step={inputMode === 'amount' ? '0.5' : '1'}
                  required
                  placeholder={inputMode === 'amount' ? '450' : '30'}
                  value={amountOrEggsStr}
                  onChange={(e) => setAmountOrEggsStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
                />
              </div>

              <div>
                <label htmlFor="payable-date" className="block text-xs font-medium text-slate-700 mb-1">
                  Date
                </label>
                <input
                  id="payable-date"
                  type="date"
                  required
                  value={dateKey}
                  onChange={(e) => setDateKey(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="payable-note" className="block text-xs font-medium text-slate-700 mb-1">
                Note (optional)
              </label>
              <input
                id="payable-note"
                type="text"
                maxLength={MAX_NOTE_LENGTH}
                placeholder="e.g., Due every Friday, 1 tray"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
              />
            </div>

            {computedManualAmount > 0 && (
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-600">Payable Balance</span>
                <span className="font-mono font-semibold text-sm text-amber-700">
                  {formatPHP(computedManualAmount)}
                </span>
              </div>
            )}

            {formError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {formError}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Save Customer Payable
            </button>
          </form>
        </section>

        {/* Right: Payables Ledger Table */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Customer Payables Ledger</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {formatNumber(visibleItems.length)} account record{visibleItems.length === 1 ? '' : 's'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['open', 'settled', 'all'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilterStatus(tab)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      filterStatus === tab
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab === 'open' ? 'Unpaid' : tab === 'settled' ? 'Settled' : 'All'}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search customer..."
                  aria-label="Search customer payables"
                  className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg w-44 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600 focus:bg-white"
                />
              </div>
            </div>
          </div>

          {payError && (
            <div className="px-5 py-2 bg-red-50 border-b border-red-200 text-xs text-red-700">
              {payError}
            </div>
          )}

          {visibleItems.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <p className="text-sm font-medium text-slate-800">
                {filterStatus === 'open' ? 'No unpaid customer payables' : 'No payable records found'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Select Credit in Sales Input or add a customer balance on the left.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                    <th className="py-2.5 px-5">Customer</th>
                    <th className="py-2.5 px-4">Date &amp; Details</th>
                    <th className="py-2.5 px-4 text-right">Total</th>
                    <th className="py-2.5 px-4 text-right">Balance Due</th>
                    <th className="py-2.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {visibleItems.map((item) => {
                    const isSettled = item.balanceDue <= 0.009;
                    const isPaying = payingId === item.id;

                    return (
                      <tr key={`${item.source}-${item.id}`} className="hover:bg-slate-50/80">
                        <td className="py-3 px-5">
                          <span className="font-semibold text-slate-900 block">
                            {item.customerName}
                          </span>
                          {item.note && (
                            <span className="text-[11px] text-slate-500 block truncate max-w-[180px]">
                              {item.note}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="text-slate-700 font-medium">
                            {formatDateLabel(item.dateKey)}
                          </span>
                          <span className="block text-[11px] font-mono text-slate-500">
                            {item.description}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-slate-700 whitespace-nowrap">
                          {formatPHP(item.totalAmount)}
                          {item.paidAmount > 0 && !isSettled && (
                            <span className="block text-[11px] text-emerald-700">
                              Paid {formatPHP(item.paidAmount)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold whitespace-nowrap">
                          {isSettled ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Paid
                            </span>
                          ) : (
                            <span className="text-amber-700">{formatPHP(item.balanceDue)}</span>
                          )}
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          {isPaying ? (
                            <div className="inline-flex items-center gap-1.5">
                              <input
                                type="number"
                                min={1}
                                max={item.balanceDue}
                                step="0.5"
                                value={partialAmountStr}
                                onChange={(e) => setPartialAmountStr(e.target.value)}
                                className="w-20 px-2 py-1 text-xs font-mono border border-slate-300 rounded"
                                aria-label="Payment amount"
                              />
                              <button
                                type="button"
                                onClick={() => handlePartialSubmit(item)}
                                className="px-2 py-1 text-[11px] font-semibold text-white bg-emerald-700 rounded cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPayingId(null);
                                  setPayError('');
                                }}
                                className="text-[11px] text-slate-500 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-2">
                              {!isSettled && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onRecordPayment(item.source, item.id, item.balanceDue)
                                    }
                                    className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer"
                                  >
                                    Mark Paid
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPayingId(item.id);
                                      setPartialAmountStr(String(item.balanceDue));
                                      setPayError('');
                                    }}
                                    className="px-2 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 rounded hover:bg-slate-200 cursor-pointer"
                                  >
                                    Partial
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onShowQr(item.balanceDue, item.customerName)}
                                    title="Show MariBank QR for this balance"
                                    className="p-1.5 text-slate-600 hover:text-amber-700 rounded cursor-pointer"
                                  >
                                    <QrCode className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                              {item.source === 'manual' && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteManualPayable(item.id)}
                                  aria-label={`Delete payable for ${item.customerName}`}
                                  className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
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
      </div>
    </div>
  );
};
