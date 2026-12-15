import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import {
  MAX_CUSTOMER_NAME_LENGTH,
  MAX_NOTE_LENGTH,
  PaymentMethod,
  PreOrder,
} from '../types';
import { BusinessRuleError } from '../services/ledgerService';
import {
  formatDateLabel,
  formatNumber,
  formatPHP,
  formatTrayBreakdown,
  getLocalDateKey,
  shiftDateKey,
} from '../utils/formatters';

interface PreOrdersSectionProps {
  preOrders: PreOrder[];
  unitPrice: number;
  currentStock: number;
  knownCustomers?: string[];
  compact?: boolean;
  onAddPreOrder: (
    customerName: string,
    quantity: number,
    pickupDateKey: string,
    note?: string
  ) => void;
  onFulfillPreOrder: (
    preOrderId: string,
    paymentMethod: Exclude<PaymentMethod, 'N/A'>
  ) => void;
  onDeletePreOrder: (preOrderId: string) => void;
  onOpenFullView?: () => void;
}

const PREORDER_PRESETS = [
  { qty: 5, label: '5 pcs' },
  { qty: 10, label: '10 pcs' },
  { qty: 12, label: '12 (1 doz)' },
  { qty: 15, label: '15 (½ tray)' },
  { qty: 30, label: '30 (1 tray)' },
  { qty: 60, label: '60 (2 trays)' },
];

export const PreOrdersSection: React.FC<PreOrdersSectionProps> = ({
  preOrders,
  unitPrice,
  currentStock,
  knownCustomers = [],
  compact = false,
  onAddPreOrder,
  onFulfillPreOrder,
  onDeletePreOrder,
  onOpenFullView,
}) => {
  const tomorrowKey = shiftDateKey(getLocalDateKey(), 1);
  const [customerName, setCustomerName] = useState('');
  const [qtyStr, setQtyStr] = useState('30');
  const [pickupDateKey, setPickupDateKey] = useState(tomorrowKey);
  const [note, setNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [filterStatus, setFilterStatus] = useState<'pending' | 'fulfilled' | 'all'>('pending');
  const [fulfillingId, setFulfillingId] = useState<string | null>(null);

  const parsedQty = Math.max(0, Math.floor(Number(qtyStr) || 0));
  const estimatedTotal = Math.round(parsedQty * unitPrice * 100) / 100;

  const tomorrowSummary = useMemo(() => {
    const pendingTomorrow = preOrders.filter(
      (p) => p.status === 'pending' && p.pickupDateKey === tomorrowKey
    );
    const totalEggs = pendingTomorrow.reduce((sum, p) => sum + p.quantity, 0);
    const totalAmt = pendingTomorrow.reduce((sum, p) => sum + p.totalAmount, 0);
    const allPending = preOrders.filter((p) => p.status === 'pending');
    const allPendingEggs = allPending.reduce((sum, p) => sum + p.quantity, 0);
    return {
      tomorrowCount: pendingTomorrow.length,
      tomorrowEggs: totalEggs,
      tomorrowAmount: Math.round(totalAmt * 100) / 100,
      allPendingCount: allPending.length,
      allPendingEggs,
    };
  }, [preOrders, tomorrowKey]);

  const visibleOrders = useMemo(() => {
    const list = preOrders.filter((p) => {
      if (filterStatus === 'all') return true;
      return p.status === filterStatus;
    });
    return compact ? list.slice(0, 6) : list;
  }, [preOrders, filterStatus, compact]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    try {
      onAddPreOrder(customerName, parsedQty, pickupDateKey, note);
      setSuccessMsg(
        `Saved pre-order for ${customerName.trim()} (${formatNumber(parsedQty)} pcs on ${formatDateLabel(pickupDateKey)})`
      );
      setCustomerName('');
      setNote('');
      setTimeout(() => setSuccessMsg(''), 3500);
    } catch (err) {
      setErrorMsg(
        err instanceof BusinessRuleError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'Unable to save pre-order.'
      );
    }
  }

  function handleFulfill(
    order: PreOrder,
    method: Exclude<PaymentMethod, 'N/A'>
  ) {
    onFulfillPreOrder(order.id, method);
    setFulfillingId(null);
    setSuccessMsg(
      method === 'Credit'
        ? `Moved ${order.customerName}'s ${order.quantity} pcs to Customer Payables.`
        : `Completed ${order.customerName}'s pre-order (${formatPHP(order.totalAmount)}) and deducted ${order.quantity} pcs from inventory.`
    );
    setTimeout(() => setSuccessMsg(''), 4000);
  }

  const boilShortfall = Math.max(0, tomorrowSummary.tomorrowEggs - Math.max(0, currentStock));

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Next-Day Pre-Orders
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tomorrow ({tomorrowKey}):{' '}
            <span className="font-mono font-semibold text-slate-800">
              {formatNumber(tomorrowSummary.tomorrowEggs)} pcs
            </span>{' '}
            ({formatTrayBreakdown(tomorrowSummary.tomorrowEggs)})
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span>{formatNumber(tomorrowSummary.tomorrowCount)} order{tomorrowSummary.tomorrowCount === 1 ? '' : 's'}</span>
            {tomorrowSummary.tomorrowEggs > 0 && (
              <>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span className={boilShortfall > 0 ? 'text-amber-700 font-medium' : 'text-emerald-700 font-medium'}>
                  {boilShortfall > 0
                    ? `Boil ${formatNumber(boilShortfall)} more pcs`
                    : 'Covered by current stock'}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['pending', 'fulfilled', 'all'] as const).map((tab) => (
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
                {tab === 'pending' ? 'Pending' : tab === 'fulfilled' ? 'Completed' : 'All'}
              </button>
            ))}
          </div>

          {compact && onOpenFullView && (
            <button
              type="button"
              onClick={onOpenFullView}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              View All ({preOrders.length})
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* Left: Input Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-5 p-5 space-y-3.5">
          <div>
            <label htmlFor="preorder-customer" className="block text-xs font-medium text-slate-700 mb-1">
              Customer Name
            </label>
            <input
              id="preorder-customer"
              type="text"
              list="preorder-customers-list"
              required
              maxLength={MAX_CUSTOMER_NAME_LENGTH}
              placeholder="e.g., Aling Nena Store, Kuya Ben"
              value={customerName}
              onChange={(e) => {
                setCustomerName(e.target.value);
                setErrorMsg('');
              }}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
            />
            {knownCustomers.length > 0 && (
              <datalist id="preorder-customers-list">
                {knownCustomers.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            )}
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-600 mb-1.5">
              Pre-Order Quantity Presets
            </span>
            <div className="flex flex-wrap gap-1.5">
              {PREORDER_PRESETS.map((preset) => (
                <button
                  key={preset.qty}
                  type="button"
                  onClick={() => setQtyStr(String(preset.qty))}
                  className={`px-2.5 py-1 text-[11px] font-mono font-medium rounded-md border transition-colors cursor-pointer ${
                    parsedQty === preset.qty
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="preorder-qty" className="block text-xs font-medium text-slate-700 mb-1">
                Quantity (eggs)
              </label>
              <input
                id="preorder-qty"
                type="number"
                min={1}
                max={100000}
                step={1}
                required
                value={qtyStr}
                onChange={(e) => setQtyStr(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
              />
            </div>

            <div>
              <label htmlFor="preorder-date" className="block text-xs font-medium text-slate-700 mb-1">
                Pickup Date
              </label>
              <input
                id="preorder-date"
                type="date"
                required
                value={pickupDateKey}
                onChange={(e) => setPickupDateKey(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="preorder-note" className="block text-xs font-medium text-slate-700 mb-1">
              Note / Pickup Time (optional)
            </label>
            <input
              id="preorder-note"
              type="text"
              maxLength={MAX_NOTE_LENGTH}
              placeholder="e.g., 7:00 AM pickup, soft boil"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
            />
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-600">
              {formatNumber(parsedQty)} pcs ({formatTrayBreakdown(parsedQty)})
            </span>
            <span className="font-mono font-semibold text-sm text-slate-900">
              Est. {formatPHP(estimatedTotal)}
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
            disabled={parsedQty < 1}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Pre-Order · {formatPHP(estimatedTotal)}
          </button>
        </form>

        {/* Right: Pre-Orders List */}
        <div className="lg:col-span-7">
          {visibleOrders.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <p className="text-sm font-medium text-slate-800">
                {filterStatus === 'pending'
                  ? 'No pending pre-orders for tomorrow'
                  : 'No pre-orders found'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Enter a customer name and egg quantity on the left to reserve tomorrow&apos;s batch.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                    <th className="py-2.5 px-5">Customer &amp; Pickup</th>
                    <th className="py-2.5 px-4 text-right">Quantity</th>
                    <th className="py-2.5 px-4 text-right">Est. Total</th>
                    <th className="py-2.5 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {visibleOrders.map((order) => {
                    const isFulfilling = fulfillingId === order.id;
                    return (
                      <tr key={order.id} className="hover:bg-slate-50/80">
                        <td className="py-3 px-5">
                          <span className="font-semibold text-slate-900 block">
                            {order.customerName}
                          </span>
                          <span className="text-[11px] text-slate-500 block">
                            {formatDateLabel(order.pickupDateKey)} ({order.pickupDateKey})
                            {order.note ? ` · ${order.note}` : ''}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span className="font-mono font-semibold text-slate-900">
                            {formatNumber(order.quantity)} pcs
                          </span>
                          <span className="block text-[11px] text-slate-500">
                            {formatTrayBreakdown(order.quantity)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {formatPHP(order.totalAmount)}
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          {order.status === 'fulfilled' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Completed
                            </span>
                          ) : isFulfilling ? (
                            <div className="inline-flex flex-wrap items-center justify-end gap-1">
                              {(
                                [
                                  { id: 'Cash', label: 'Cash' },
                                  { id: 'MariBank QR', label: 'QR' },
                                  { id: 'GCash', label: 'GCash' },
                                  { id: 'Credit', label: 'Payable' },
                                ] as const
                              ).map((pm) => (
                                <button
                                  key={pm.id}
                                  type="button"
                                  onClick={() => handleFulfill(order, pm.id)}
                                  className="px-2 py-1 text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 rounded hover:bg-amber-100 cursor-pointer"
                                >
                                  {pm.label}
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => setFulfillingId(null)}
                                className="px-1.5 py-1 text-[11px] text-slate-500 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setFulfillingId(order.id)}
                                className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer"
                              >
                                Complete Sale
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeletePreOrder(order.id)}
                                aria-label={`Delete pre-order for ${order.customerName}`}
                                className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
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
        </div>
      </div>
    </section>
  );
};
