import { useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Download,
  LogOut,
  Settings,
  Sparkles,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  BusinessState,
  DailySummary,
  DEFAULT_LOW_STOCK_THRESHOLD,
  DEFAULT_UNIT_PRICE,
  LedgerEntry,
} from './types';
import {
  deleteLedgerEntry,
  seedSampleLedger,
  updateBusinessSettings,
} from './services/ledgerService';
import {
  formatDateLabel,
  formatNumber,
  formatPHP,
  formatTrayBreakdown,
  getLocalDateKey,
} from './utils/formatters';
import { QuickEntryPanel } from './components/QuickEntryPanel';
import { PerformanceChart } from './components/PerformanceChart';
import { LedgerTable } from './components/LedgerTable';
import { DailySummaryTable } from './components/DailySummaryTable';
import { SettingsModal } from './components/SettingsModal';

type NavTab = 'overview' | 'production' | 'sales' | 'ledger';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [businessState, setBusinessState] = useState<BusinessState | null>(null);
  const [summaries, setSummaries] = useState<DailySummary[]>([]);
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setBusinessState(null);
        setSummaries([]);
        setEntries([]);
        setDataLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid) return;

    setDataLoading(true);
    let stateLoaded = false;
    let summariesLoaded = false;
    let entriesLoaded = false;

    const finishIfReady = () => {
      if (stateLoaded && summariesLoaded && entriesLoaded) {
        setDataLoading(false);
      }
    };

    const statePath = `users/${uid}/business/state`;
    const unsubState = onSnapshot(
      doc(db, 'users', uid, 'business', 'state'),
      (snap) => {
        if (snap.exists()) {
          setBusinessState(snap.data() as BusinessState);
        } else {
          setBusinessState(null);
        }
        stateLoaded = true;
        finishIfReady();
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, statePath);
      }
    );

    const summariesPath = `users/${uid}/dailySummaries`;
    const summariesQuery = query(
      collection(db, 'users', uid, 'dailySummaries'),
      where('ownerId', '==', uid),
      limit(90)
    );
    const unsubSummaries = onSnapshot(
      summariesQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DailySummary, 'id'>),
        }));
        list.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
        setSummaries(list);
        summariesLoaded = true;
        finishIfReady();
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, summariesPath);
      }
    );

    const entriesPath = `users/${uid}/entries`;
    const entriesQuery = query(
      collection(db, 'users', uid, 'entries'),
      where('ownerId', '==', uid),
      limit(250)
    );
    const unsubEntries = onSnapshot(
      entriesQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LedgerEntry, 'id'>),
        }));
        list.sort((a, b) => {
          const dateCmp = b.dateKey.localeCompare(a.dateKey);
          if (dateCmp !== 0) return dateCmp;
          const aMs = a.createdAt?.toMillis() ?? Date.now();
          const bMs = b.createdAt?.toMillis() ?? Date.now();
          return bMs - aMs;
        });
        setEntries(list);
        entriesLoaded = true;
        finishIfReady();
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, entriesPath);
      }
    );

    return () => {
      unsubState();
      unsubSummaries();
      unsubEntries();
    };
  }, [authReady, uid]);

  async function handleSignIn() {
    setAuthError('');
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Google sign-in was cancelled or blocked.'
      );
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    await signOut(auth);
  }

  async function handleSeedSample() {
    if (!uid) return;
    setSeeding(true);
    try {
      await seedSampleLedger(uid);
    } finally {
      setSeeding(false);
    }
  }

  function handleExportCsv() {
    const header = ['Date', 'Produced (pcs)', 'Sold (pcs)', 'Wastage (pcs)', 'Sales Count', 'Revenue (PHP)'];
    const rows = [...summaries]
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
    link.download = `egg-sales-ledger-${getLocalDateKey()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const todayKey = getLocalDateKey();
  const unitPrice = businessState?.unitPrice ?? DEFAULT_UNIT_PRICE;
  const lowStockThreshold = businessState?.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD;
  const currentStock = businessState?.currentStock ?? 0;
  const totalProduced = businessState?.totalProduced ?? 0;
  const totalSold = businessState?.totalSold ?? 0;
  const totalWastage = businessState?.totalWastage ?? 0;
  const totalRevenue = businessState?.totalRevenue ?? 0;

  const todaySummary = useMemo(
    () => summaries.find((s) => s.dateKey === todayKey),
    [summaries, todayKey]
  );

  const todayProduced = todaySummary?.producedQty ?? 0;
  const todaySold = todaySummary?.soldQty ?? 0;
  const todayRevenue = todaySummary?.revenue ?? 0;
  const todaySalesCount = todaySummary?.salesCount ?? 0;

  const stockStatus =
    currentStock === 0
      ? { label: 'Out of stock', tone: 'text-red-700' }
      : currentStock <= lowStockThreshold
      ? { label: `Low stock (under ${lowStockThreshold} pcs)`, tone: 'text-amber-700' }
      : { label: 'Ready to sell', tone: 'text-emerald-700' };

  const paymentTotals = useMemo(() => {
    const map: Record<string, { count: number; qty: number; amount: number }> = {
      Cash: { count: 0, qty: 0, amount: 0 },
      GCash: { count: 0, qty: 0, amount: 0 },
      Maya: { count: 0, qty: 0, amount: 0 },
      Credit: { count: 0, qty: 0, amount: 0 },
    };
    for (const e of entries) {
      if (e.type === 'sale' && map[e.paymentMethod]) {
        map[e.paymentMethod].count += 1;
        map[e.paymentMethod].qty += e.quantity;
        map[e.paymentMethod].amount += e.totalAmount;
      }
    }
    return map;
  }, [entries]);

  const isEmptyLedger =
    !dataLoading &&
    entries.length === 0 &&
    totalProduced === 0 &&
    totalSold === 0;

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

          {/* Zone 2: Single-line Nav Links */}
          {user && (
            <nav
              aria-label="Workspace views"
              className="hidden md:flex items-center gap-6 text-sm font-medium"
            >
              {(
                [
                  { id: 'overview', label: 'Overview' },
                  { id: 'production', label: 'Production' },
                  { id: 'sales', label: 'Sales' },
                  { id: 'ledger', label: 'Daily Ledger' },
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
          )}

          {/* Zone 3: Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            {!authReady ? (
              <div className="h-9 w-28 bg-slate-100 rounded-lg animate-pulse" />
            ) : user ? (
              <button
                type="button"
                onClick={() => setActiveTab('sales')}
                className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Record Sale · {formatPHP(unitPrice)}
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={handleSignIn}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {authBusy ? 'Signing in...' : 'Sign in with Google'}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      {!authReady ? (
        <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl p-5 animate-pulse" />
            ))}
          </div>
          <div className="h-96 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </main>
      ) : !user ? (
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-12 flex flex-col justify-center">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-5">
              <p className="text-xs font-medium text-amber-700">
                Hard-Boiled Egg Operations · ₱15.00 per egg
              </p>
              <h1
                className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                Track daily egg boiling, tray inventory, and ₱15 sales in one ledger.
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                Log boiled batches by tray or piece, ring up walk-in Cash or GCash orders at ₱15
                each, deduct cracked or spoiled eggs, and monitor daily revenue without spreadsheets.
              </p>

              {authError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                  {authError}
                </p>
              )}

              <div className="pt-2 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleSignIn}
                  className="px-6 py-3 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {authBusy ? 'Connecting to Google...' : 'Sign in with Google to Open Ledger'}
                </button>
                <span className="text-xs text-slate-500">
                  Private cloud-synced records per account
                </span>
              </div>
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Daily Workflow</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    30 eggs per tray · ₱15.00 standard unit price
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold text-amber-700">₱15.00 / pc</span>
              </div>

              <div className="space-y-4">
                <div className="flex items-start justify-between gap-4 py-2 border-b border-slate-100">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">01. Boil Production Batch</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Add trays (30 pcs) or custom piece counts directly to ready-to-sell stock.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-emerald-700 whitespace-nowrap">
                    +60 pcs
                  </span>
                </div>

                <div className="flex items-start justify-between gap-4 py-2 border-b border-slate-100">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">02. Ring Up ₱15 Sales</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      One-tap presets for 1, 2, 5, 10, dozen, or full tray across Cash, GCash, Maya, or Credit.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-amber-700 whitespace-nowrap">
                    +₱450 / tray
                  </span>
                </div>

                <div className="flex items-start justify-between gap-4 py-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">03. Reconcile Wastage &amp; Close Day</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Log cracked shells or spoilage so physical tray counts match your revenue report.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                    CSV Export
                  </span>
                </div>
              </div>
            </div>
          </div>
        </main>
      ) : (
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
          {/* Mobile Navigation Bar */}
          <div className="flex md:hidden items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'overview', label: 'Overview' },
                { id: 'production', label: 'Production' },
                { id: 'sales', label: 'Sales' },
                { id: 'ledger', label: 'Daily Ledger' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Workspace Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-1">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                {activeTab === 'overview'
                  ? 'Daily Operations Overview'
                  : activeTab === 'production'
                  ? 'Boiled Egg Production'
                  : activeTab === 'sales'
                  ? 'Egg Sales & POS'
                  : 'Daily Summary Ledger'}
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                <span>Unit price: {formatPHP(unitPrice)} / egg</span>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span>1 tray = 30 pcs ({formatPHP(unitPrice * 30)})</span>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span>{formatDateLabel(todayKey)} ({todayKey})</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isEmptyLedger && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={handleSeedSample}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {seeding ? 'Loading Sample...' : 'Load Sample Week'}
                </button>
              )}

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={summaries.length === 0}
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
                Settings
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                title={user.email ?? 'Sign out'}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          </div>

          {/* 4-Column KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Ready Inventory</p>
              <p className="text-2xl font-bold font-mono text-slate-900 mt-1.5">
                {formatNumber(currentStock)} pcs
              </p>
              <p className="text-xs mt-2">
                <span className="text-slate-600">{formatTrayBreakdown(currentStock)}</span>
                <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
                <span className={`font-medium ${stockStatus.tone}`}>{stockStatus.label}</span>
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Today&apos;s Revenue</p>
              <p className="text-2xl font-bold font-mono text-slate-900 mt-1.5">
                {formatPHP(todayRevenue)}
              </p>
              <p className="text-xs text-slate-600 mt-2">
                <span className="font-mono">{formatNumber(todaySold)}</span> eggs sold
                <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
                <span>
                  {formatNumber(todaySalesCount)} sale{todaySalesCount === 1 ? '' : 's'}
                </span>
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Today&apos;s Production</p>
              <p className="text-2xl font-bold font-mono text-slate-900 mt-1.5">
                {formatNumber(todayProduced)} pcs
              </p>
              <p className="text-xs text-slate-600 mt-2">
                <span>{formatTrayBreakdown(todayProduced)} today</span>
                <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
                <span className="font-mono">Total {formatNumber(totalProduced)}</span>
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">All-Time Revenue</p>
              <p className="text-2xl font-bold font-mono text-amber-700 mt-1.5">
                {formatPHP(totalRevenue)}
              </p>
              <p className="text-xs text-slate-600 mt-2">
                <span className="font-mono">{formatNumber(totalSold)}</span> sold
                <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
                <span className="font-mono">{formatNumber(totalWastage)}</span> wastage
              </p>
            </div>
          </div>

          {/* Tab Content */}
          {activeTab === 'overview' && (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5">
                  <QuickEntryPanel
                    uid={uid!}
                    unitPrice={unitPrice}
                    currentStock={currentStock}
                  />
                </div>
                <div className="lg:col-span-7 space-y-6">
                  <PerformanceChart summaries={summaries} loading={dataLoading} />

                  {/* Payment Channel Summary Strip */}
                  <section className="bg-white border border-slate-200 rounded-xl p-5">
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="text-sm font-semibold text-slate-900">
                        Sales by Payment Channel
                      </h2>
                      <span className="text-xs text-slate-500 font-mono">
                        From recent {formatNumber(entries.filter((e) => e.type === 'sale').length)} sales
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
                      {(['Cash', 'GCash', 'Maya', 'Credit'] as const).map((method) => (
                        <div key={method}>
                          <p className="text-xs text-slate-500">{method}</p>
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

              <LedgerTable
                entries={entries}
                loading={dataLoading}
                onDeleteEntry={(entry) => deleteLedgerEntry(uid!, entry)}
              />
            </>
          )}

          {activeTab === 'production' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5">
                <QuickEntryPanel
                  uid={uid!}
                  unitPrice={unitPrice}
                  currentStock={currentStock}
                  initialMode="production"
                  lockedMode
                />
              </div>
              <div className="lg:col-span-7">
                <LedgerTable
                  entries={entries}
                  loading={dataLoading}
                  fixedFilter="production"
                  onDeleteEntry={(entry) => deleteLedgerEntry(uid!, entry)}
                />
              </div>
            </div>
          )}

          {activeTab === 'sales' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5">
                <QuickEntryPanel
                  uid={uid!}
                  unitPrice={unitPrice}
                  currentStock={currentStock}
                  initialMode="sale"
                  lockedMode
                />
              </div>
              <div className="lg:col-span-7">
                <LedgerTable
                  entries={entries}
                  loading={dataLoading}
                  fixedFilter="sale"
                  onDeleteEntry={(entry) => deleteLedgerEntry(uid!, entry)}
                />
              </div>
            </div>
          )}

          {activeTab === 'ledger' && (
            <div className="space-y-6">
              <DailySummaryTable
                summaries={summaries}
                loading={dataLoading}
                onExportCsv={handleExportCsv}
              />
              <LedgerTable
                entries={entries}
                loading={dataLoading}
                onDeleteEntry={(entry) => deleteLedgerEntry(uid!, entry)}
              />
            </div>
          )}
        </main>
      )}

      <SettingsModal
        isOpen={settingsOpen}
        unitPrice={unitPrice}
        lowStockThreshold={lowStockThreshold}
        onClose={() => setSettingsOpen(false)}
        onSave={(nextPrice, nextThreshold) =>
          updateBusinessSettings(uid!, nextPrice, nextThreshold)
        }
      />
    </div>
  );
}
