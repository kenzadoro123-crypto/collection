import { useMemo, useState } from 'react';
import {
  Calendar,
  Download,
  QrCode,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import { CapitalChannel, EGGS_PER_TRAY, LedgerSnapshot, PaymentMethod } from './types';
import {
  addCapitalRemittance,
  addManualPayable,
  addPreOrder,
  buildDailySummaries,
  buildMonthlySummaries,
  deleteCapitalRemittance,
  deleteLedgerEntry,
  deleteManualPayable,
  deletePreOrder,
  fulfillPreOrder,
  isEntrySettled,
  isPayableSettled,
  loadLedgerSnapshot,
  recordLedgerEntry,
  RecordEntryInput,
  recordPayablePayment,
  seedSampleLedger,
  setMonthlyTrayProduction,
  updateBusinessSettings,
  updateProductionTrayCost,
} from './services/ledgerService';
import {
  formatDateLabel,
  formatMonthLabel,
  formatNumber,
  formatPHP,
  formatTrayBreakdown,
  getCurrentMonthKey,
  getLocalDateKey,
} from './utils/formatters';
import { QuickEntryPanel } from './components/QuickEntryPanel';
import { PerformanceChart } from './components/PerformanceChart';
import { LedgerTable } from './components/LedgerTable';
import { DailySummaryTable } from './components/DailySummaryTable';
import { CustomersPayablesView } from './components/CustomersPayablesView';
import { PreOrdersSection } from './components/PreOrdersSection';
import { TrayProfitPanel } from './components/TrayProfitPanel';
import { CapitalRemittancePanel } from './components/CapitalRemittancePanel';
import { PaymentQrModal } from './components/PaymentQrModal';
import { SettingsModal } from './components/SettingsModal';

type NavTab = 'overview' | 'sales' | 'preorders' | 'production' | 'payables' | 'ledger';

export default function App() {
  const [snapshot, setSnapshot] = useState<LedgerSnapshot>(() => loadLedgerSnapshot());
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthKey());
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [qrModalState, setQrModalState] = useState<{
    open: boolean;
    amountDue?: number;
    customerName?: string;
  }>({ open: false });

  const { businessState, entries, manualPayables, preOrders, capitalRemittances } = snapshot;

  const dailySummaries = useMemo(
    () => buildDailySummaries(entries, manualPayables),
    [entries, manualPayables]
  );
  const monthlySummaries = useMemo(
    () => buildMonthlySummaries(dailySummaries),
    [dailySummaries]
  );

  const knownCustomers = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) {
      if (e.customerName) set.add(e.customerName);
    }
    for (const p of manualPayables) {
      if (p.customerName) set.add(p.customerName);
    }
    for (const o of preOrders) {
      if (o.customerName) set.add(o.customerName);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [entries, manualPayables, preOrders]);

  function openQrModal(amountDue?: number, customerName?: string) {
    setQrModalState({ open: true, amountDue, customerName });
  }

  function handleRecordEntry(input: RecordEntryInput) {
    const next = recordLedgerEntry(input);
    setSnapshot(next);
    if (selectedMonth !== 'all' && !input.dateKey.startsWith(selectedMonth)) {
      setSelectedMonth(input.dateKey.slice(0, 7));
    }
  }

  function handleSetMonthlyTrays(
    monthKey: string,
    trays: number,
    note?: string,
    trayCost?: number
  ) {
    const next = setMonthlyTrayProduction(monthKey, trays, note, trayCost);
    setSnapshot(next);
    if (selectedMonth !== 'all' && selectedMonth !== monthKey) {
      setSelectedMonth(monthKey);
    }
  }

  function handleUpdateTrayCost(entryId: string, trayCost: number) {
    setSnapshot(updateProductionTrayCost(entryId, trayCost));
  }

  function handleDeleteEntry(entryId: string) {
    setSnapshot(deleteLedgerEntry(entryId));
  }

  function handleAddManualPayable(
    customerName: string,
    quantity: number,
    totalAmount: number,
    dateKey: string,
    note?: string
  ) {
    setSnapshot(addManualPayable(customerName, quantity, totalAmount, dateKey, note));
  }

  function handleRecordPayment(
    source: 'sale' | 'manual',
    id: string,
    paymentAmount: number
  ) {
    const result = recordPayablePayment(source, id, paymentAmount);
    setSnapshot(result.snapshot);
    return {
      newlySettledQty: result.newlySettledQty,
      newlySettledAmount: result.newlySettledAmount,
      customerName: result.customerName,
    };
  }

  function handleDeleteManualPayable(id: string) {
    setSnapshot(deleteManualPayable(id));
  }

  function handleAddPreOrder(
    customerName: string,
    quantity: number,
    pickupDateKey: string,
    note?: string
  ) {
    setSnapshot(addPreOrder(customerName, quantity, pickupDateKey, note));
  }

  function handleFulfillPreOrder(
    preOrderId: string,
    paymentMethod: Exclude<PaymentMethod, 'N/A'>
  ) {
    setSnapshot(fulfillPreOrder(preOrderId, paymentMethod));
  }

  function handleDeletePreOrder(preOrderId: string) {
    setSnapshot(deletePreOrder(preOrderId));
  }

  function handleAddCapitalRemittance(
    amount: number,
    dateKey: string,
    channel: CapitalChannel,
    recipient?: string,
    note?: string
  ) {
    setSnapshot(addCapitalRemittance(amount, dateKey, channel, recipient, note));
  }

  function handleDeleteCapitalRemittance(id: string) {
    setSnapshot(deleteCapitalRemittance(id));
  }

  function handleUpdateSettings(unitPrice: number, lowStockThreshold: number) {
    setSnapshot(updateBusinessSettings(unitPrice, lowStockThreshold));
  }

  function handleSeedSample() {
    setSnapshot(seedSampleLedger());
    setSelectedMonth(getCurrentMonthKey());
    setSelectedDate('');
  }

  function handleExportCsv() {
    const rowsToExport =
      selectedMonth === 'all'
        ? dailySummaries
        : dailySummaries.filter((d) => d.dateKey.startsWith(selectedMonth));

    const header = [
      'Date',
      'Produced (pcs)',
      'Sold (pcs)',
      'Wastage (pcs)',
      'Sales Count',
      'Revenue (PHP)',
    ];
    const rows = [...rowsToExport]
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .map((s) => [
        s.dateKey,
        String(s.producedQty),
        String(s.soldQty),
        String(s.wastageQty),
        String(s.salesCount),
        String(s.revenue),
      ]);
    const csv = [header, ...rows].map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `egg-sales-${selectedMonth === 'all' ? 'all-months' : selectedMonth}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const todayKey = getLocalDateKey();
  const focusDateKey = selectedDate || todayKey;
  const focusDaySummary = useMemo(
    () => dailySummaries.find((s) => s.dateKey === focusDateKey),
    [dailySummaries, focusDateKey]
  );

  const periodStats = useMemo(() => {
    const filtered =
      selectedMonth === 'all'
        ? dailySummaries
        : dailySummaries.filter((d) => d.dateKey.startsWith(selectedMonth));
    return filtered.reduce(
      (acc, d) => ({
        produced: acc.produced + d.producedQty,
        sold: acc.sold + d.soldQty,
        wastage: acc.wastage + d.wastageQty,
        revenue: acc.revenue + d.revenue,
        collected: acc.collected + d.collected,
        productionCost: acc.productionCost + d.productionCost,
        salesCount: acc.salesCount + d.salesCount,
        days: acc.days + 1,
      }),
      {
        produced: 0,
        sold: 0,
        wastage: 0,
        revenue: 0,
        collected: 0,
        productionCost: 0,
        salesCount: 0,
        days: 0,
      }
    );
  }, [dailySummaries, selectedMonth]);

  const paymentTotals = useMemo(() => {
    const map: Record<string, { count: number; qty: number; amount: number }> = {
      Cash: { count: 0, qty: 0, amount: 0 },
      'MariBank QR': { count: 0, qty: 0, amount: 0 },
      GCash: { count: 0, qty: 0, amount: 0 },
      Maya: { count: 0, qty: 0, amount: 0 },
      Credit: { count: 0, qty: 0, amount: 0 },
    };
    for (const e of entries) {
      if (e.type !== 'sale' || !isEntrySettled(e)) continue;
      const effectiveDate = e.settledDateKey || e.dateKey;
      if (selectedDate && effectiveDate !== selectedDate) continue;
      if (!selectedDate && selectedMonth !== 'all' && !effectiveDate.startsWith(selectedMonth)) {
        continue;
      }
      if (map[e.paymentMethod]) {
        map[e.paymentMethod].count += 1;
        map[e.paymentMethod].qty += e.quantity;
        map[e.paymentMethod].amount += e.totalAmount;
      }
    }
    for (const p of manualPayables) {
      if (!isPayableSettled(p)) continue;
      const effectiveDate = p.settledDateKey || p.dateKey;
      if (selectedDate && effectiveDate !== selectedDate) continue;
      if (!selectedDate && selectedMonth !== 'all' && !effectiveDate.startsWith(selectedMonth)) {
        continue;
      }
      map.Credit.count += 1;
      map.Credit.qty += p.quantity;
      map.Credit.amount += p.totalAmount;
    }
    return map;
  }, [entries, manualPayables, selectedMonth, selectedDate]);

  const openPayablesCount = useMemo(() => {
    const saleOpen = entries.filter(
      (e) => e.type === 'sale' && !isEntrySettled(e)
    ).length;
    const manualOpen = manualPayables.filter((p) => !isPayableSettled(p)).length;
    return saleOpen + manualOpen;
  }, [entries, manualPayables]);

  const {
    unitPrice,
    lowStockThreshold,
    currentStock,
    pendingPayableQty,
    totalProduced,
    totalPayables,
    totalRevenue,
    totalProductionCost,
    avgCostPerTray,
    avgProfitPerTray,
    costedTraysCount,
    totalCapitalRemitted,
    remainingCapitalToRemit,
  } = businessState;

  const activeCapitalPeriodRevenue = selectedDate
    ? focusDaySummary?.revenue ?? 0
    : periodStats.revenue;
  const activeCapitalPeriodSoldQty = selectedDate
    ? focusDaySummary?.soldQty ?? 0
    : periodStats.sold;
  const activeCapitalPeriodCost = selectedDate
    ? focusDaySummary?.productionCost ?? 0
    : periodStats.productionCost;

  const periodTrays = (periodStats.produced / EGGS_PER_TRAY).toFixed(
    periodStats.produced % EGGS_PER_TRAY === 0 ? 0 : 1
  );
  const isEmptyLedger =
    entries.length === 0 &&
    manualPayables.length === 0 &&
    preOrders.length === 0 &&
    capitalRemittances.length === 0;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <path
                d="M12 2.5C8.5 2.5 5 8.2 5 13.8C5 18.2 8.1 21.5 12 21.5C15.9 21.5 19 18.2 19 13.8C19 8.2 15.5 2.5 12 2.5Z"
                fill="#FFFFFF"
                stroke="#0F172A"
                strokeWidth="1.75"
              />
              <circle cx="12" cy="14.5" r="4" fill="#D97706" />
            </svg>
            <span>Shell &amp; Ledger</span>
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav
            aria-label="Workspace views"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {(
              [
                { id: 'overview', label: 'Overview' },
                { id: 'preorders', label: 'Pre-Orders' },
                { id: 'production', label: 'Trays & Capital' },
                { id: 'payables', label: 'Payables' },
                { id: 'ledger', label: 'Dates & Months' },
              ] as const
            ).map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-amber-600 text-slate-900 font-semibold'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('sales')}
              className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Record Sale · {formatPHP(unitPrice)}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Mobile Navigation Bar */}
        <div className="flex md:hidden items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'sales', label: 'Sales' },
              { id: 'preorders', label: 'Pre-Order' },
              { id: 'production', label: 'Capital' },
              { id: 'payables', label: 'Payables' },
              { id: 'ledger', label: 'Months' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Workspace Toolbar with Month Filter & Payment QR */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-1">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              {activeTab === 'overview'
                ? 'Sales & Inventory Monitor'
                : activeTab === 'sales'
                ? 'Egg Sales Input'
                : activeTab === 'preorders'
                ? 'Next-Day Pre-Orders'
                : activeTab === 'production'
                ? 'Trays, Capital & Profit'
                : activeTab === 'payables'
                ? 'Customers & Payables'
                : 'Dates & Monthly Breakdown'}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              <span>Unit price: {formatPHP(unitPrice)} / egg</span>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span>1 tray = 30 pcs ({formatPHP(unitPrice * 30)})</span>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span>MariBank QR &amp; customer payables active</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Month Filter Control */}
            <div className="inline-flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <label htmlFor="month-filter" className="sr-only">
                Filter by month
              </label>
              <input
                id="month-filter"
                type="month"
                value={selectedMonth === 'all' ? '' : selectedMonth}
                onChange={(e) => {
                  setSelectedMonth(e.target.value || 'all');
                  setSelectedDate('');
                }}
                className="text-xs font-mono text-slate-800 bg-transparent focus:outline-none cursor-pointer"
              />
              <button
                type="button"
                onClick={() => {
                  setSelectedMonth(
                    selectedMonth === 'all' ? getCurrentMonthKey() : 'all'
                  );
                  setSelectedDate('');
                }}
                className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  selectedMonth === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All Months
              </button>
            </div>

            {selectedDate && (
              <button
                type="button"
                onClick={() => setSelectedDate('')}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-mono font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer"
              >
                <span>Date: {selectedDate}</span>
                <X className="w-3 h-3" />
              </button>
            )}

            <button
              type="button"
              onClick={() => openQrModal()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5 text-amber-600" />
              Payment QR
            </button>

            {isEmptyLedger && (
              <button
                type="button"
                onClick={handleSeedSample}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Load Sample Data
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={dailySummaries.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              Price
            </button>
          </div>
        </div>

        {/* 4-Column KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">
              {selectedDate ? `${formatDateLabel(selectedDate)} Revenue` : "Today's Revenue"}
            </p>
            <p className="text-2xl font-bold font-mono text-slate-900 mt-1.5">
              {formatPHP(focusDaySummary?.revenue ?? 0)}
            </p>
            <p className="text-xs text-slate-600 mt-2">
              <span className="font-mono">{formatNumber(focusDaySummary?.soldQty ?? 0)}</span> eggs sold
              <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
              <span>
                {formatNumber(focusDaySummary?.salesCount ?? 0)} sale
                {(focusDaySummary?.salesCount ?? 0) === 1 ? '' : 's'}
              </span>
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">
              {formatMonthLabel(selectedMonth)} Paid Sales
            </p>
            <p className="text-2xl font-bold font-mono text-amber-700 mt-1.5">
              {formatPHP(periodStats.revenue)}
            </p>
            <p className="text-xs text-slate-600 mt-2">
              <span className="font-mono">{formatNumber(periodStats.sold)}</span> pcs sold
              <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
              {costedTraysCount > 0 ? (
                <span className="font-mono text-emerald-700 font-medium">
                  {formatPHP(avgProfitPerTray)}/tray profit
                </span>
              ) : (
                <span className="font-mono">{periodTrays} trays boiled</span>
              )}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Current Inventory</p>
            <p
              className={`text-2xl font-bold font-mono mt-1.5 ${
                currentStock < 0 ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {formatNumber(currentStock)} pcs
            </p>
            <p className="text-xs text-slate-600 mt-2">
              <span>{formatTrayBreakdown(currentStock)}</span>
              {pendingPayableQty > 0 && (
                <>
                  <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
                  <span className="font-mono text-amber-700">
                    {formatNumber(pendingPayableQty)} pending paid
                  </span>
                </>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('payables')}
            className="bg-white border border-slate-200 hover:border-amber-300 rounded-xl p-5 text-left transition-colors cursor-pointer"
          >
            <p className="text-xs font-medium text-slate-500">Customer Payables</p>
            <p className="text-2xl font-bold font-mono text-slate-900 mt-1.5">
              {formatPHP(totalPayables)}
            </p>
            <p className="text-xs mt-2">
              <span className="font-mono text-slate-600">{formatNumber(openPayablesCount)}</span>{' '}
              <span className="text-slate-600">
                open ({formatNumber(pendingPayableQty)} pcs)
              </span>
              <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
              <span className="text-amber-700 font-medium">Manage</span>
            </p>
          </button>
        </div>

        {/* Tab Views */}
        {activeTab === 'overview' && (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5">
                <QuickEntryPanel
                  unitPrice={unitPrice}
                  currentStock={currentStock}
                  totalProduced={totalProduced}
                  knownCustomers={knownCustomers}
                  selectedDateFilter={selectedDate}
                  selectedMonth={selectedMonth}
                  onRecordEntry={handleRecordEntry}
                  onSetMonthlyTrays={handleSetMonthlyTrays}
                  onShowQr={openQrModal}
                />
              </div>
              <div className="lg:col-span-7 space-y-6">
                <PerformanceChart
                  summaries={dailySummaries}
                  selectedMonth={selectedMonth}
                  selectedDate={selectedDate}
                  onSelectDate={setSelectedDate}
                />

                {/* Payment Channel Summary Strip */}
                <section className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Sales by Payment Terms
                    </h2>
                    <span className="text-xs text-slate-500 font-mono">
                      {selectedDate
                        ? selectedDate
                        : formatMonthLabel(selectedMonth)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-2 border-t border-slate-100">
                    {(['Cash', 'MariBank QR', 'GCash', 'Maya', 'Credit'] as const).map((method) => (
                      <div key={method}>
                        <p className="text-xs text-slate-500">
                          {method === 'Credit' ? 'Paid Payables' : method}
                        </p>
                        <p className="text-base font-bold font-mono text-slate-900 mt-0.5">
                          {formatPHP(paymentTotals[method].amount)}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                          {formatNumber(paymentTotals[method].qty)} pcs · {paymentTotals[method].count} tx
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>

            <CapitalRemittancePanel
              compact
              remittances={capitalRemittances}
              periodRevenue={activeCapitalPeriodRevenue}
              periodSoldQty={activeCapitalPeriodSoldQty}
              periodProductionCost={activeCapitalPeriodCost}
              allTimeRevenue={totalRevenue}
              allTimeTotalRemitted={totalCapitalRemitted}
              allTimeProductionCost={totalProductionCost}
              remainingCapitalToRemit={remainingCapitalToRemit}
              avgCostPerTray={avgCostPerTray}
              costedTraysCount={costedTraysCount}
              selectedMonth={selectedMonth}
              selectedDate={selectedDate}
              onAddRemittance={handleAddCapitalRemittance}
              onDeleteRemittance={handleDeleteCapitalRemittance}
              onOpenFullView={() => setActiveTab('production')}
            />

            <TrayProfitPanel
              compact
              entries={entries}
              unitPrice={unitPrice}
              selectedMonth={selectedMonth}
              selectedDate={selectedDate}
              onUpdateTrayCost={handleUpdateTrayCost}
              onOpenProductionTab={() => setActiveTab('production')}
            />

            <PreOrdersSection
              compact
              preOrders={preOrders}
              unitPrice={unitPrice}
              currentStock={currentStock}
              knownCustomers={knownCustomers}
              onAddPreOrder={handleAddPreOrder}
              onFulfillPreOrder={handleFulfillPreOrder}
              onDeletePreOrder={handleDeletePreOrder}
              onOpenFullView={() => setActiveTab('preorders')}
            />

            <LedgerTable
              entries={entries}
              selectedMonth={selectedMonth}
              selectedDate={selectedDate}
              onChangeDateFilter={setSelectedDate}
              onDeleteEntry={handleDeleteEntry}
            />
          </>
        )}

        {activeTab === 'preorders' && (
          <PreOrdersSection
            preOrders={preOrders}
            unitPrice={unitPrice}
            currentStock={currentStock}
            knownCustomers={knownCustomers}
            onAddPreOrder={handleAddPreOrder}
            onFulfillPreOrder={handleFulfillPreOrder}
            onDeletePreOrder={handleDeletePreOrder}
          />
        )}

        {activeTab === 'sales' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5">
              <QuickEntryPanel
                unitPrice={unitPrice}
                currentStock={currentStock}
                totalProduced={totalProduced}
                knownCustomers={knownCustomers}
                initialMode="sale"
                lockedMode
                selectedDateFilter={selectedDate}
                selectedMonth={selectedMonth}
                onRecordEntry={handleRecordEntry}
                onSetMonthlyTrays={handleSetMonthlyTrays}
                onShowQr={openQrModal}
              />
            </div>
            <div className="lg:col-span-7">
              <LedgerTable
                entries={entries}
                fixedFilter="sale"
                selectedMonth={selectedMonth}
                selectedDate={selectedDate}
                onChangeDateFilter={setSelectedDate}
                onDeleteEntry={handleDeleteEntry}
              />
            </div>
          </div>
        )}

        {activeTab === 'production' && (
          <div className="space-y-6">
            <CapitalRemittancePanel
              remittances={capitalRemittances}
              periodRevenue={activeCapitalPeriodRevenue}
              periodSoldQty={activeCapitalPeriodSoldQty}
              periodProductionCost={activeCapitalPeriodCost}
              allTimeRevenue={totalRevenue}
              allTimeTotalRemitted={totalCapitalRemitted}
              allTimeProductionCost={totalProductionCost}
              remainingCapitalToRemit={remainingCapitalToRemit}
              avgCostPerTray={avgCostPerTray}
              costedTraysCount={costedTraysCount}
              selectedMonth={selectedMonth}
              selectedDate={selectedDate}
              onAddRemittance={handleAddCapitalRemittance}
              onDeleteRemittance={handleDeleteCapitalRemittance}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5">
                <QuickEntryPanel
                  unitPrice={unitPrice}
                  currentStock={currentStock}
                  totalProduced={totalProduced}
                  knownCustomers={knownCustomers}
                  initialMode="production"
                  lockedMode
                  selectedDateFilter={selectedDate}
                  selectedMonth={selectedMonth}
                  onRecordEntry={handleRecordEntry}
                  onSetMonthlyTrays={handleSetMonthlyTrays}
                  onShowQr={openQrModal}
                />
              </div>
              <div className="lg:col-span-7 space-y-6">
                <TrayProfitPanel
                  entries={entries}
                  unitPrice={unitPrice}
                  selectedMonth={selectedMonth}
                  selectedDate={selectedDate}
                  onUpdateTrayCost={handleUpdateTrayCost}
                />
                <LedgerTable
                  entries={entries}
                  fixedFilter="production"
                  selectedMonth={selectedMonth}
                  selectedDate={selectedDate}
                  onChangeDateFilter={setSelectedDate}
                  onDeleteEntry={handleDeleteEntry}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'payables' && (
          <CustomersPayablesView
            entries={entries}
            manualPayables={manualPayables}
            unitPrice={unitPrice}
            currentStock={currentStock}
            pendingPayableQty={pendingPayableQty}
            onAddManualPayable={handleAddManualPayable}
            onRecordPayment={handleRecordPayment}
            onDeleteManualPayable={handleDeleteManualPayable}
            onShowQr={openQrModal}
          />
        )}

        {activeTab === 'ledger' && (
          <div className="space-y-6">
            <DailySummaryTable
              summaries={dailySummaries}
              monthlySummaries={monthlySummaries}
              selectedMonth={selectedMonth}
              onSelectMonth={(month) => {
                setSelectedMonth(month);
                setSelectedDate('');
              }}
              onSelectDate={(dk) => {
                setSelectedDate(dk);
                setActiveTab('overview');
              }}
              onExportCsv={handleExportCsv}
            />
            <LedgerTable
              entries={entries}
              selectedMonth={selectedMonth}
              selectedDate={selectedDate}
              onChangeDateFilter={setSelectedDate}
              onDeleteEntry={handleDeleteEntry}
            />
          </div>
        )}
      </main>

      <PaymentQrModal
        isOpen={qrModalState.open}
        amountDue={qrModalState.amountDue}
        customerName={qrModalState.customerName}
        onClose={() => setQrModalState({ open: false })}
      />

      <SettingsModal
        isOpen={settingsOpen}
        unitPrice={unitPrice}
        lowStockThreshold={lowStockThreshold}
        onClose={() => setSettingsOpen(false)}
        onSave={handleUpdateSettings}
      />
    </div>
  );
}
