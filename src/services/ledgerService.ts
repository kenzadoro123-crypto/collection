import {
  BusinessState,
  CapitalChannel,
  CapitalRemittance,
  DailySummary,
  DEFAULT_LOW_STOCK_THRESHOLD,
  DEFAULT_UNIT_PRICE,
  EGGS_PER_TRAY,
  EntryType,
  LedgerEntry,
  LedgerSnapshot,
  ManualPayable,
  MAX_CUSTOMER_NAME_LENGTH,
  MAX_NOTE_LENGTH,
  MonthlySummary,
  PaymentMethod,
  PreOrder,
  WastageReason,
} from '../types';
import { getLocalDateKey, shiftDateKey } from '../utils/formatters';

const STORAGE_KEY = 'shell_and_ledger_store_v1';
const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_KEY_REGEX = /^\d{4}-\d{2}$/;

export class BusinessRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BusinessRuleError';
  }
}

export interface RecordEntryInput {
  type: EntryType;
  dateKey: string;
  quantity: number;
  traysCount?: number;
  trayCost?: number;
  isMonthlyBatch?: boolean;
  unitPrice?: number;
  paidAmount?: number;
  paymentMethod?: PaymentMethod;
  customerName?: string;
  reason?: WastageReason;
  note?: string;
}

function sanitizeNote(note?: string): string {
  return (note ?? '').trim().slice(0, MAX_NOTE_LENGTH);
}

function sanitizeCustomerName(name?: string): string {
  return (name ?? '').trim().slice(0, MAX_CUSTOMER_NAME_LENGTH);
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `entry_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export function isEntrySettled(entry: LedgerEntry): boolean {
  if (entry.type !== 'sale') return true;
  return entry.totalAmount - entry.paidAmount <= 0.009;
}

export function isPayableSettled(p: ManualPayable): boolean {
  return p.totalAmount - p.paidAmount <= 0.009;
}

function normalizeEntry(raw: Partial<LedgerEntry>): LedgerEntry {
  const type: EntryType =
    raw.type === 'production' || raw.type === 'sale' || raw.type === 'wastage'
      ? raw.type
      : 'sale';
  const totalAmount = typeof raw.totalAmount === 'number' ? raw.totalAmount : 0;
  const paymentMethod: PaymentMethod = raw.paymentMethod ?? (type === 'sale' ? 'Cash' : 'N/A');
  const paidAmount =
    typeof raw.paidAmount === 'number'
      ? Math.min(totalAmount, Math.max(0, raw.paidAmount))
      : type === 'sale'
      ? paymentMethod === 'Credit'
        ? 0
        : totalAmount
      : 0;

  const qty = Math.max(1, Math.floor(Number(raw.quantity) || 1));
  const trayCost =
    type === 'production' && typeof raw.trayCost === 'number' && raw.trayCost > 0
      ? roundMoney(raw.trayCost)
      : undefined;
  const totalCost =
    type === 'production' && trayCost !== undefined
      ? typeof raw.totalCost === 'number' && raw.totalCost > 0
        ? roundMoney(raw.totalCost)
        : roundMoney((qty / EGGS_PER_TRAY) * trayCost)
      : undefined;

  return {
    id: raw.id || createId(),
    type,
    dateKey: raw.dateKey || getLocalDateKey(),
    settledDateKey: typeof raw.settledDateKey === 'string' ? raw.settledDateKey : undefined,
    quantity: qty,
    traysCount: typeof raw.traysCount === 'number' ? raw.traysCount : undefined,
    trayCost,
    totalCost,
    isMonthlyBatch: Boolean(raw.isMonthlyBatch),
    unitPrice: typeof raw.unitPrice === 'number' ? raw.unitPrice : 0,
    totalAmount,
    paidAmount,
    paymentMethod,
    customerName: typeof raw.customerName === 'string' ? raw.customerName : '',
    reason: raw.reason ?? 'None',
    note: typeof raw.note === 'string' ? raw.note : '',
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
  };
}

function normalizeManualPayable(raw: Partial<ManualPayable>): ManualPayable {
  const totalAmount = typeof raw.totalAmount === 'number' ? raw.totalAmount : 0;
  return {
    id: raw.id || createId(),
    customerName: typeof raw.customerName === 'string' ? raw.customerName : 'Unnamed Customer',
    dateKey: raw.dateKey || getLocalDateKey(),
    settledDateKey: typeof raw.settledDateKey === 'string' ? raw.settledDateKey : undefined,
    quantity: Math.max(0, Math.floor(Number(raw.quantity) || 0)),
    totalAmount,
    paidAmount:
      typeof raw.paidAmount === 'number'
        ? Math.min(totalAmount, Math.max(0, raw.paidAmount))
        : 0,
    note: typeof raw.note === 'string' ? raw.note : '',
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
  };
}

function normalizePreOrder(raw: Partial<PreOrder>): PreOrder {
  const qty = Math.max(1, Math.floor(Number(raw.quantity) || 1));
  const unitPrice =
    typeof raw.unitPrice === 'number' && raw.unitPrice >= 1
      ? raw.unitPrice
      : DEFAULT_UNIT_PRICE;
  return {
    id: raw.id || createId(),
    customerName: typeof raw.customerName === 'string' ? raw.customerName : 'Unnamed Customer',
    quantity: qty,
    pickupDateKey:
      typeof raw.pickupDateKey === 'string'
        ? raw.pickupDateKey
        : shiftDateKey(getLocalDateKey(), 1),
    unitPrice,
    totalAmount:
      typeof raw.totalAmount === 'number'
        ? raw.totalAmount
        : roundMoney(qty * unitPrice),
    status:
      raw.status === 'fulfilled' || raw.status === 'cancelled'
        ? raw.status
        : 'pending',
    note: typeof raw.note === 'string' ? raw.note : '',
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
  };
}

function normalizeCapitalRemittance(
  raw: Partial<CapitalRemittance>
): CapitalRemittance {
  const validChannels: CapitalChannel[] = ['Cash', 'MariBank QR', 'GCash', 'Maya'];
  const channel: CapitalChannel = validChannels.includes(raw.channel as CapitalChannel)
    ? (raw.channel as CapitalChannel)
    : 'Cash';
  return {
    id: raw.id || createId(),
    dateKey: typeof raw.dateKey === 'string' ? raw.dateKey : getLocalDateKey(),
    amount:
      typeof raw.amount === 'number' && Number.isFinite(raw.amount) && raw.amount > 0
        ? roundMoney(raw.amount)
        : 0,
    channel,
    recipient: typeof raw.recipient === 'string' ? raw.recipient : '',
    note: typeof raw.note === 'string' ? raw.note : '',
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
  };
}

function recomputeBusinessState(
  entries: LedgerEntry[],
  manualPayables: ManualPayable[],
  capitalRemittances: CapitalRemittance[],
  unitPrice: number,
  lowStockThreshold: number
): BusinessState {
  let totalProduced = 0;
  let totalSold = 0;
  let totalWastage = 0;
  let totalRevenue = 0;
  let totalCollected = 0;
  let totalPayables = 0;
  let pendingPayableQty = 0;
  let totalProductionCost = 0;
  let costedTraysCount = 0;

  for (const entry of entries) {
    if (entry.type === 'production') {
      totalProduced += entry.quantity;
      if (entry.trayCost && entry.trayCost > 0) {
        const trays = entry.quantity / EGGS_PER_TRAY;
        const batchCost =
          entry.totalCost && entry.totalCost > 0
            ? entry.totalCost
            : roundMoney(trays * entry.trayCost);
        totalProductionCost = roundMoney(totalProductionCost + batchCost);
        costedTraysCount += trays;
      }
    } else if (entry.type === 'sale') {
      const due = Math.max(0, roundMoney(entry.totalAmount - entry.paidAmount));
      if (isEntrySettled(entry)) {
        totalSold += entry.quantity;
        totalRevenue = roundMoney(totalRevenue + entry.totalAmount);
        totalCollected = roundMoney(totalCollected + entry.totalAmount);
      } else {
        totalCollected = roundMoney(totalCollected + entry.paidAmount);
        totalPayables = roundMoney(totalPayables + due);
        pendingPayableQty += entry.quantity;
      }
    } else {
      totalWastage += entry.quantity;
    }
  }

  for (const p of manualPayables) {
    const due = Math.max(0, roundMoney(p.totalAmount - p.paidAmount));
    if (isPayableSettled(p)) {
      totalSold += p.quantity;
      totalRevenue = roundMoney(totalRevenue + p.totalAmount);
      totalCollected = roundMoney(totalCollected + p.totalAmount);
    } else {
      totalCollected = roundMoney(totalCollected + p.paidAmount);
      totalPayables = roundMoney(totalPayables + due);
      pendingPayableQty += p.quantity;
    }
  }

  const avgCostPerTray =
    costedTraysCount > 0 ? roundMoney(totalProductionCost / costedTraysCount) : 0;
  const avgProfitPerTray =
    costedTraysCount > 0
      ? roundMoney(unitPrice * EGGS_PER_TRAY - avgCostPerTray)
      : 0;
  const estimatedCostOfSold =
    costedTraysCount > 0
      ? roundMoney((totalSold / EGGS_PER_TRAY) * avgCostPerTray)
      : 0;
  const netProfit =
    costedTraysCount > 0 ? roundMoney(totalRevenue - estimatedCostOfSold) : 0;
  const totalCapitalRemitted = capitalRemittances.reduce(
    (sum, r) => roundMoney(sum + r.amount),
    0
  );
  const remainingCapitalToRemit = Math.max(
    0,
    roundMoney(totalProductionCost - totalCapitalRemitted)
  );

  return {
    unitPrice,
    lowStockThreshold,
    currentStock: totalProduced - totalSold - totalWastage,
    pendingPayableQty,
    totalProduced,
    totalSold,
    totalWastage,
    totalRevenue,
    totalCollected,
    totalPayables,
    totalProductionCost,
    costedTraysCount: Math.round(costedTraysCount * 100) / 100,
    avgCostPerTray,
    avgProfitPerTray,
    netProfit,
    totalCapitalRemitted,
    remainingCapitalToRemit,
    updatedAt: Date.now(),
  };
}

function defaultSnapshot(): LedgerSnapshot {
  return {
    businessState: {
      unitPrice: DEFAULT_UNIT_PRICE,
      lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
      currentStock: 0,
      pendingPayableQty: 0,
      totalProduced: 0,
      totalSold: 0,
      totalWastage: 0,
      totalRevenue: 0,
      totalCollected: 0,
      totalPayables: 0,
      totalProductionCost: 0,
      costedTraysCount: 0,
      avgCostPerTray: 0,
      avgProfitPerTray: 0,
      netProfit: 0,
      totalCapitalRemitted: 0,
      remainingCapitalToRemit: 0,
      updatedAt: Date.now(),
    },
    entries: [],
    manualPayables: [],
    preOrders: [],
    capitalRemittances: [],
  };
}

export function loadLedgerSnapshot(): LedgerSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultSnapshot();
    const parsed = JSON.parse(raw) as Partial<LedgerSnapshot>;
    const rawEntries = Array.isArray(parsed.entries) ? parsed.entries : [];
    const entries = rawEntries.map((e) => normalizeEntry(e));
    const rawPayables = Array.isArray(parsed.manualPayables) ? parsed.manualPayables : [];
    const manualPayables = rawPayables.map((p) => normalizeManualPayable(p));
    const rawPreOrders = Array.isArray(parsed.preOrders) ? parsed.preOrders : [];
    const preOrders = rawPreOrders.map((po) => normalizePreOrder(po));
    const rawRemittances = Array.isArray(parsed.capitalRemittances)
      ? parsed.capitalRemittances
      : [];
    const capitalRemittances = rawRemittances
      .map((r) => normalizeCapitalRemittance(r))
      .filter((r) => r.amount > 0);
    const unitPrice =
      typeof parsed.businessState?.unitPrice === 'number' &&
      parsed.businessState.unitPrice >= 1
        ? parsed.businessState.unitPrice
        : DEFAULT_UNIT_PRICE;
    const lowStockThreshold =
      typeof parsed.businessState?.lowStockThreshold === 'number' &&
      parsed.businessState.lowStockThreshold >= 0
        ? parsed.businessState.lowStockThreshold
        : DEFAULT_LOW_STOCK_THRESHOLD;

    entries.sort((a, b) => {
      const dateCmp = b.dateKey.localeCompare(a.dateKey);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAt - a.createdAt;
    });

    manualPayables.sort((a, b) => {
      const dateCmp = b.dateKey.localeCompare(a.dateKey);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAt - a.createdAt;
    });

    preOrders.sort((a, b) => {
      const dateCmp = a.pickupDateKey.localeCompare(b.pickupDateKey);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAt - a.createdAt;
    });

    capitalRemittances.sort((a, b) => {
      const dateCmp = b.dateKey.localeCompare(a.dateKey);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAt - a.createdAt;
    });

    return {
      businessState: recomputeBusinessState(
        entries,
        manualPayables,
        capitalRemittances,
        unitPrice,
        lowStockThreshold
      ),
      entries,
      manualPayables,
      preOrders,
      capitalRemittances,
    };
  } catch {
    return defaultSnapshot();
  }
}

function saveLedgerSnapshot(snapshot: LedgerSnapshot): LedgerSnapshot {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  return snapshot;
}

export function buildDailySummaries(
  entries: LedgerEntry[],
  manualPayables: ManualPayable[] = []
): DailySummary[] {
  const byDate = new Map<string, DailySummary>();

  const ensureDay = (dateKey: string, createdAt: number) => {
    let day = byDate.get(dateKey);
    if (!day) {
      day = {
        id: dateKey,
        dateKey,
        producedQty: 0,
        soldQty: 0,
        wastageQty: 0,
        revenue: 0,
        collected: 0,
        productionCost: 0,
        salesCount: 0,
        updatedAt: createdAt,
      };
      byDate.set(dateKey, day);
    }
    day.updatedAt = Math.max(day.updatedAt, createdAt);
    return day;
  };

  for (const entry of entries) {
    if (entry.type === 'production') {
      const day = ensureDay(entry.dateKey, entry.createdAt);
      day.producedQty += entry.quantity;
      if (entry.totalCost && entry.totalCost > 0) {
        day.productionCost = roundMoney(day.productionCost + entry.totalCost);
      } else if (entry.trayCost && entry.trayCost > 0) {
        day.productionCost = roundMoney(
          day.productionCost + (entry.quantity / EGGS_PER_TRAY) * entry.trayCost
        );
      }
    } else if (entry.type === 'sale') {
      if (isEntrySettled(entry)) {
        const effectiveDate = entry.settledDateKey || entry.dateKey;
        const day = ensureDay(effectiveDate, entry.createdAt);
        day.soldQty += entry.quantity;
        day.revenue = roundMoney(day.revenue + entry.totalAmount);
        day.collected = roundMoney(day.collected + entry.totalAmount);
        day.salesCount += 1;
      }
    } else {
      const day = ensureDay(entry.dateKey, entry.createdAt);
      day.wastageQty += entry.quantity;
    }
  }

  for (const p of manualPayables) {
    if (isPayableSettled(p)) {
      const effectiveDate = p.settledDateKey || p.dateKey;
      const day = ensureDay(effectiveDate, p.createdAt);
      day.soldQty += p.quantity;
      day.revenue = roundMoney(day.revenue + p.totalAmount);
      day.collected = roundMoney(day.collected + p.totalAmount);
      day.salesCount += 1;
    }
  }

  return Array.from(byDate.values()).sort((a, b) =>
    b.dateKey.localeCompare(a.dateKey)
  );
}

export function buildMonthlySummaries(dailySummaries: DailySummary[]): MonthlySummary[] {
  const byMonth = new Map<string, MonthlySummary>();

  for (const day of dailySummaries) {
    const monthKey = day.dateKey.slice(0, 7);
    let month = byMonth.get(monthKey);
    if (!month) {
      month = {
        monthKey,
        producedQty: 0,
        soldQty: 0,
        wastageQty: 0,
        revenue: 0,
        collected: 0,
        productionCost: 0,
        salesCount: 0,
        activeDays: 0,
      };
      byMonth.set(monthKey, month);
    }
    month.producedQty += day.producedQty;
    month.soldQty += day.soldQty;
    month.wastageQty += day.wastageQty;
    month.revenue = roundMoney(month.revenue + day.revenue);
    month.collected = roundMoney(month.collected + day.collected);
    month.productionCost = roundMoney(month.productionCost + day.productionCost);
    month.salesCount += day.salesCount;
    month.activeDays += 1;
  }

  return Array.from(byMonth.values()).sort((a, b) =>
    b.monthKey.localeCompare(a.monthKey)
  );
}

export function recordLedgerEntry(input: RecordEntryInput): LedgerSnapshot {
  const quantity = Math.floor(input.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) {
    throw new BusinessRuleError(
      'Quantity must be a whole number between 1 and 100,000 eggs.'
    );
  }
  if (!DATE_KEY_REGEX.test(input.dateKey)) {
    throw new BusinessRuleError('Please select a valid calendar date.');
  }

  const current = loadLedgerSnapshot();
  const note = sanitizeNote(input.note);
  const customerName = sanitizeCustomerName(input.customerName);

  let unitPrice = 0;
  let totalAmount = 0;
  let paidAmount = 0;
  let paymentMethod: PaymentMethod = 'N/A';
  let reason: WastageReason = 'None';
  let settledDateKey: string | undefined;

  let trayCost: number | undefined;
  let totalCost: number | undefined;

  if (input.type === 'production' && input.trayCost !== undefined && input.trayCost > 0) {
    const cleanCost = roundMoney(input.trayCost);
    if (!Number.isFinite(cleanCost) || cleanCost < 1 || cleanCost > 100000) {
      throw new BusinessRuleError('Price per tray must be between ₱1 and ₱100,000.');
    }
    trayCost = cleanCost;
    totalCost = roundMoney((quantity / EGGS_PER_TRAY) * cleanCost);
  } else if (input.type === 'sale') {
    const effectivePrice =
      input.unitPrice !== undefined &&
      Number.isFinite(input.unitPrice) &&
      input.unitPrice >= 1
        ? roundMoney(input.unitPrice)
        : current.businessState.unitPrice;
    unitPrice = effectivePrice;
    totalAmount = roundMoney(quantity * effectivePrice);
    paymentMethod =
      input.paymentMethod && input.paymentMethod !== 'N/A'
        ? input.paymentMethod
        : 'Cash';

    if (paymentMethod === 'Credit') {
      if (!customerName) {
        throw new BusinessRuleError(
          'Customer name is required when recording a Credit / Payable sale.'
        );
      }
      const initialPaid =
        typeof input.paidAmount === 'number' && Number.isFinite(input.paidAmount)
          ? roundMoney(Math.max(0, input.paidAmount))
          : 0;
      if (initialPaid > totalAmount) {
        throw new BusinessRuleError(
          'Initial payment cannot exceed the total sale amount.'
        );
      }
      paidAmount = initialPaid;
      if (totalAmount - paidAmount <= 0.009) {
        settledDateKey = input.dateKey;
      }
    } else {
      paidAmount = totalAmount;
      settledDateKey = input.dateKey;
    }
  } else if (input.type === 'wastage') {
    reason = input.reason && input.reason !== 'None' ? input.reason : 'Cracked';
  }

  const newEntry: LedgerEntry = {
    id: createId(),
    type: input.type,
    dateKey: input.dateKey,
    settledDateKey,
    quantity,
    traysCount: input.traysCount,
    trayCost,
    totalCost,
    isMonthlyBatch: input.isMonthlyBatch,
    unitPrice,
    totalAmount,
    paidAmount,
    paymentMethod,
    customerName: input.type === 'sale' ? customerName : '',
    reason,
    note,
    createdAt: Date.now(),
  };

  const nextEntries = [newEntry, ...current.entries].sort((a, b) => {
    const dateCmp = b.dateKey.localeCompare(a.dateKey);
    if (dateCmp !== 0) return dateCmp;
    return b.createdAt - a.createdAt;
  });

  const nextState = recomputeBusinessState(
    nextEntries,
    current.manualPayables,
    current.capitalRemittances,
    current.businessState.unitPrice,
    current.businessState.lowStockThreshold
  );

  return saveLedgerSnapshot({
    businessState: nextState,
    entries: nextEntries,
    manualPayables: current.manualPayables,
    preOrders: current.preOrders,
    capitalRemittances: current.capitalRemittances,
  });
}

export function setMonthlyTrayProduction(
  monthKey: string,
  trays: number,
  note?: string,
  trayCost?: number
): LedgerSnapshot {
  if (!MONTH_KEY_REGEX.test(monthKey)) {
    throw new BusinessRuleError('Please select a valid month (YYYY-MM).');
  }
  const cleanTrays = Math.floor(trays);
  if (!Number.isInteger(cleanTrays) || cleanTrays < 1 || cleanTrays > 5000) {
    throw new BusinessRuleError('Monthly trays must be between 1 and 5,000.');
  }

  let cleanTrayCost: number | undefined;
  let totalCost: number | undefined;
  if (trayCost !== undefined && trayCost > 0) {
    const rounded = roundMoney(trayCost);
    if (!Number.isFinite(rounded) || rounded < 1 || rounded > 100000) {
      throw new BusinessRuleError('Price per tray must be between ₱1 and ₱100,000.');
    }
    cleanTrayCost = rounded;
    totalCost = roundMoney(cleanTrays * cleanTrayCost);
  }

  const current = loadLedgerSnapshot();
  const existingIdx = current.entries.findIndex(
    (e) => e.type === 'production' && e.isMonthlyBatch && e.dateKey.startsWith(monthKey)
  );

  const eggsQty = cleanTrays * EGGS_PER_TRAY;
  const batchDate = `${monthKey}-01`;
  const cleanNote =
    sanitizeNote(note) || `Monthly production · ${cleanTrays} tray${cleanTrays === 1 ? '' : 's'}`;

  let nextEntries: LedgerEntry[];
  if (existingIdx >= 0) {
    nextEntries = current.entries.map((e, i) =>
      i === existingIdx
        ? {
            ...e,
            quantity: eggsQty,
            traysCount: cleanTrays,
            trayCost: cleanTrayCost ?? e.trayCost,
            totalCost:
              cleanTrayCost !== undefined
                ? totalCost
                : e.trayCost
                ? roundMoney(cleanTrays * e.trayCost)
                : undefined,
            note: cleanNote,
            createdAt: Date.now(),
          }
        : e
    );
  } else {
    const newEntry: LedgerEntry = {
      id: createId(),
      type: 'production',
      dateKey: batchDate,
      quantity: eggsQty,
      traysCount: cleanTrays,
      trayCost: cleanTrayCost,
      totalCost,
      isMonthlyBatch: true,
      unitPrice: 0,
      totalAmount: 0,
      paidAmount: 0,
      paymentMethod: 'N/A',
      customerName: '',
      reason: 'None',
      note: cleanNote,
      createdAt: Date.now(),
    };
    nextEntries = [newEntry, ...current.entries];
  }

  nextEntries.sort((a, b) => {
    const dateCmp = b.dateKey.localeCompare(a.dateKey);
    if (dateCmp !== 0) return dateCmp;
    return b.createdAt - a.createdAt;
  });

  const nextState = recomputeBusinessState(
    nextEntries,
    current.manualPayables,
    current.capitalRemittances,
    current.businessState.unitPrice,
    current.businessState.lowStockThreshold
  );

  return saveLedgerSnapshot({
    businessState: nextState,
    entries: nextEntries,
    manualPayables: current.manualPayables,
    preOrders: current.preOrders,
    capitalRemittances: current.capitalRemittances,
  });
}

export function updateProductionTrayCost(
  entryId: string,
  trayCost: number
): LedgerSnapshot {
  const cleanCost = roundMoney(trayCost);
  if (!Number.isFinite(cleanCost) || cleanCost < 1 || cleanCost > 100000) {
    throw new BusinessRuleError('Price per tray must be between ₱1 and ₱100,000.');
  }

  const current = loadLedgerSnapshot();
  const nextEntries = current.entries.map((e) => {
    if (e.id !== entryId || e.type !== 'production') return e;
    return {
      ...e,
      trayCost: cleanCost,
      totalCost: roundMoney((e.quantity / EGGS_PER_TRAY) * cleanCost),
    };
  });

  const nextState = recomputeBusinessState(
    nextEntries,
    current.manualPayables,
    current.capitalRemittances,
    current.businessState.unitPrice,
    current.businessState.lowStockThreshold
  );

  return saveLedgerSnapshot({
    businessState: nextState,
    entries: nextEntries,
    manualPayables: current.manualPayables,
    preOrders: current.preOrders,
    capitalRemittances: current.capitalRemittances,
  });
}

export function addManualPayable(
  customerName: string,
  quantity: number,
  totalAmount: number,
  dateKey: string,
  note?: string
): LedgerSnapshot {
  const cleanName = sanitizeCustomerName(customerName);
  if (!cleanName) {
    throw new BusinessRuleError('Please enter the customer name.');
  }
  const cleanQty = Math.floor(quantity);
  if (!Number.isInteger(cleanQty) || cleanQty < 1 || cleanQty > 100000) {
    throw new BusinessRuleError('Quantity purchased must be at least 1 egg.');
  }
  const cleanAmount = roundMoney(totalAmount);
  if (!Number.isFinite(cleanAmount) || cleanAmount < 1 || cleanAmount > 1000000) {
    throw new BusinessRuleError('Payable amount must be between ₱1 and ₱1,000,000.');
  }
  if (!DATE_KEY_REGEX.test(dateKey)) {
    throw new BusinessRuleError('Please select a valid date.');
  }

  const current = loadLedgerSnapshot();
  const nextPayable: ManualPayable = {
    id: createId(),
    customerName: cleanName,
    dateKey,
    quantity: cleanQty,
    totalAmount: cleanAmount,
    paidAmount: 0,
    note: sanitizeNote(note),
    createdAt: Date.now(),
  };

  const nextManualPayables = [nextPayable, ...current.manualPayables].sort((a, b) => {
    const dateCmp = b.dateKey.localeCompare(a.dateKey);
    if (dateCmp !== 0) return dateCmp;
    return b.createdAt - a.createdAt;
  });

  const nextState = recomputeBusinessState(
    current.entries,
    nextManualPayables,
    current.capitalRemittances,
    current.businessState.unitPrice,
    current.businessState.lowStockThreshold
  );

  return saveLedgerSnapshot({
    businessState: nextState,
    entries: current.entries,
    manualPayables: nextManualPayables,
    preOrders: current.preOrders,
    capitalRemittances: current.capitalRemittances,
  });
}

export function recordPayablePayment(
  source: 'sale' | 'manual',
  id: string,
  paymentAmount: number
): {
  snapshot: LedgerSnapshot;
  newlySettledQty: number;
  newlySettledAmount: number;
  customerName: string;
} {
  const cleanPay = roundMoney(paymentAmount);
  if (!Number.isFinite(cleanPay) || cleanPay <= 0) {
    throw new BusinessRuleError('Enter a payment amount greater than ₱0.');
  }

  const current = loadLedgerSnapshot();
  const paidTodayKey = getLocalDateKey();
  let nextEntries = current.entries;
  let nextManualPayables = current.manualPayables;
  let newlySettledQty = 0;
  let newlySettledAmount = 0;
  let customerName = '';

  if (source === 'sale') {
    nextEntries = current.entries.map((e) => {
      if (e.id !== id) return e;
      const wasSettled = isEntrySettled(e);
      const nextPaid = Math.min(e.totalAmount, roundMoney(e.paidAmount + cleanPay));
      const willBeSettled = e.totalAmount - nextPaid <= 0.009;
      const updated: LedgerEntry = {
        ...e,
        paidAmount: nextPaid,
        settledDateKey: !wasSettled && willBeSettled ? paidTodayKey : e.settledDateKey,
      };
      if (!wasSettled && willBeSettled) {
        newlySettledQty = updated.quantity;
        newlySettledAmount = updated.totalAmount;
        customerName = updated.customerName;
      }
      return updated;
    });
  } else {
    nextManualPayables = current.manualPayables.map((p) => {
      if (p.id !== id) return p;
      const wasSettled = isPayableSettled(p);
      const nextPaid = Math.min(p.totalAmount, roundMoney(p.paidAmount + cleanPay));
      const willBeSettled = p.totalAmount - nextPaid <= 0.009;
      const updated: ManualPayable = {
        ...p,
        paidAmount: nextPaid,
        settledDateKey: !wasSettled && willBeSettled ? paidTodayKey : p.settledDateKey,
      };
      if (!wasSettled && willBeSettled) {
        newlySettledQty = updated.quantity;
        newlySettledAmount = updated.totalAmount;
        customerName = updated.customerName;
      }
      return updated;
    });
  }

  const nextState = recomputeBusinessState(
    nextEntries,
    nextManualPayables,
    current.capitalRemittances,
    current.businessState.unitPrice,
    current.businessState.lowStockThreshold
  );

  const snapshot = saveLedgerSnapshot({
    businessState: nextState,
    entries: nextEntries,
    manualPayables: nextManualPayables,
    preOrders: current.preOrders,
    capitalRemittances: current.capitalRemittances,
  });

  return { snapshot, newlySettledQty, newlySettledAmount, customerName };
}

export function addPreOrder(
  customerName: string,
  quantity: number,
  pickupDateKey: string,
  note?: string
): LedgerSnapshot {
  const cleanName = sanitizeCustomerName(customerName);
  if (!cleanName) {
    throw new BusinessRuleError('Please enter the customer name for the pre-order.');
  }
  const cleanQty = Math.floor(quantity);
  if (!Number.isInteger(cleanQty) || cleanQty < 1 || cleanQty > 100000) {
    throw new BusinessRuleError('Pre-order quantity must be at least 1 egg.');
  }
  if (!DATE_KEY_REGEX.test(pickupDateKey)) {
    throw new BusinessRuleError('Please select a valid pickup date.');
  }

  const current = loadLedgerSnapshot();
  const unitPrice = current.businessState.unitPrice;
  const newOrder: PreOrder = {
    id: createId(),
    customerName: cleanName,
    quantity: cleanQty,
    pickupDateKey,
    unitPrice,
    totalAmount: roundMoney(cleanQty * unitPrice),
    status: 'pending',
    note: sanitizeNote(note),
    createdAt: Date.now(),
  };

  const nextPreOrders = [newOrder, ...current.preOrders].sort((a, b) => {
    const dateCmp = a.pickupDateKey.localeCompare(b.pickupDateKey);
    if (dateCmp !== 0) return dateCmp;
    return b.createdAt - a.createdAt;
  });

  return saveLedgerSnapshot({
    ...current,
    preOrders: nextPreOrders,
  });
}

export function fulfillPreOrder(
  preOrderId: string,
  paymentMethod: Exclude<PaymentMethod, 'N/A'>
): LedgerSnapshot {
  const current = loadLedgerSnapshot();
  const target = current.preOrders.find((p) => p.id === preOrderId);
  if (!target || target.status !== 'pending') {
    return current;
  }

  const saleDateKey = getLocalDateKey();
  const updatedSnapshot = recordLedgerEntry({
    type: 'sale',
    dateKey: saleDateKey,
    quantity: target.quantity,
    unitPrice: target.unitPrice,
    paidAmount: paymentMethod === 'Credit' ? 0 : target.totalAmount,
    paymentMethod,
    customerName: target.customerName,
    note: target.note
      ? `Pre-order (${target.pickupDateKey}) · ${target.note}`
      : `Pre-order (${target.pickupDateKey})`,
  });

  const nextPreOrders = updatedSnapshot.preOrders.map((p) =>
    p.id === preOrderId ? { ...p, status: 'fulfilled' as const } : p
  );

  return saveLedgerSnapshot({
    ...updatedSnapshot,
    preOrders: nextPreOrders,
  });
}

export function deletePreOrder(preOrderId: string): LedgerSnapshot {
  const current = loadLedgerSnapshot();
  return saveLedgerSnapshot({
    ...current,
    preOrders: current.preOrders.filter((p) => p.id !== preOrderId),
  });
}

export function addCapitalRemittance(
  amount: number,
  dateKey: string,
  channel: CapitalChannel,
  recipient?: string,
  note?: string
): LedgerSnapshot {
  const cleanAmount = roundMoney(amount);
  if (!Number.isFinite(cleanAmount) || cleanAmount < 1 || cleanAmount > 10000000) {
    throw new BusinessRuleError('Remittance amount must be between ₱1 and ₱10,000,000.');
  }
  if (!DATE_KEY_REGEX.test(dateKey)) {
    throw new BusinessRuleError('Please select a valid remittance date.');
  }

  const current = loadLedgerSnapshot();
  const nextRemittance: CapitalRemittance = {
    id: createId(),
    dateKey,
    amount: cleanAmount,
    channel,
    recipient: sanitizeCustomerName(recipient),
    note: sanitizeNote(note),
    createdAt: Date.now(),
  };

  const nextRemittances = [nextRemittance, ...current.capitalRemittances].sort((a, b) => {
    const dateCmp = b.dateKey.localeCompare(a.dateKey);
    if (dateCmp !== 0) return dateCmp;
    return b.createdAt - a.createdAt;
  });

  const nextState = recomputeBusinessState(
    current.entries,
    current.manualPayables,
    nextRemittances,
    current.businessState.unitPrice,
    current.businessState.lowStockThreshold
  );

  return saveLedgerSnapshot({
    businessState: nextState,
    entries: current.entries,
    manualPayables: current.manualPayables,
    preOrders: current.preOrders,
    capitalRemittances: nextRemittances,
  });
}

export function deleteCapitalRemittance(remittanceId: string): LedgerSnapshot {
  const current = loadLedgerSnapshot();
  const nextRemittances = current.capitalRemittances.filter((r) => r.id !== remittanceId);
  const nextState = recomputeBusinessState(
    current.entries,
    current.manualPayables,
    nextRemittances,
    current.businessState.unitPrice,
    current.businessState.lowStockThreshold
  );

  return saveLedgerSnapshot({
    businessState: nextState,
    entries: current.entries,
    manualPayables: current.manualPayables,
    preOrders: current.preOrders,
    capitalRemittances: nextRemittances,
  });
}

export function deleteManualPayable(id: string): LedgerSnapshot {
  const current = loadLedgerSnapshot();
  const nextManualPayables = current.manualPayables.filter((p) => p.id !== id);
  const nextState = recomputeBusinessState(
    current.entries,
    nextManualPayables,
    current.capitalRemittances,
    current.businessState.unitPrice,
    current.businessState.lowStockThreshold
  );

  return saveLedgerSnapshot({
    businessState: nextState,
    entries: current.entries,
    manualPayables: nextManualPayables,
    preOrders: current.preOrders,
    capitalRemittances: current.capitalRemittances,
  });
}

export function deleteLedgerEntry(entryId: string): LedgerSnapshot {
  const current = loadLedgerSnapshot();
  const nextEntries = current.entries.filter((e) => e.id !== entryId);
  const nextState = recomputeBusinessState(
    nextEntries,
    current.manualPayables,
    current.capitalRemittances,
    current.businessState.unitPrice,
    current.businessState.lowStockThreshold
  );

  return saveLedgerSnapshot({
    businessState: nextState,
    entries: nextEntries,
    manualPayables: current.manualPayables,
    preOrders: current.preOrders,
    capitalRemittances: current.capitalRemittances,
  });
}

export function updateBusinessSettings(
  unitPrice: number,
  lowStockThreshold: number
): LedgerSnapshot {
  const cleanPrice = roundMoney(unitPrice);
  const cleanThreshold = Math.round(lowStockThreshold);

  if (!Number.isFinite(cleanPrice) || cleanPrice < 1 || cleanPrice > 10000) {
    throw new BusinessRuleError('Unit price must be between ₱1 and ₱10,000.');
  }
  if (
    !Number.isInteger(cleanThreshold) ||
    cleanThreshold < 0 ||
    cleanThreshold > 100000
  ) {
    throw new BusinessRuleError(
      'Low-stock alert threshold must be a whole number (0–100,000).'
    );
  }

  const current = loadLedgerSnapshot();
  const nextState = recomputeBusinessState(
    current.entries,
    current.manualPayables,
    current.capitalRemittances,
    cleanPrice,
    cleanThreshold
  );

  return saveLedgerSnapshot({
    businessState: nextState,
    entries: current.entries,
    manualPayables: current.manualPayables,
    preOrders: current.preOrders,
    capitalRemittances: current.capitalRemittances,
  });
}

export function seedSampleLedger(): LedgerSnapshot {
  const today = getLocalDateKey();
  const tomorrow = shiftDateKey(today, 1);
  const yesterday = shiftDateKey(today, -1);
  const twoDaysAgo = shiftDateKey(today, -2);
  const now = Date.now();

  const entries: LedgerEntry[] = [
    {
      id: createId(),
      type: 'production',
      dateKey: today,
      quantity: 150,
      traysCount: 5,
      trayCost: 240,
      totalCost: 1200,
      unitPrice: 0,
      totalAmount: 0,
      paidAmount: 0,
      paymentMethod: 'N/A',
      customerName: '',
      reason: 'None',
      note: 'Medium tray batch · ₱240/tray',
      createdAt: now - 2500,
    },
    {
      id: createId(),
      type: 'production',
      dateKey: twoDaysAgo,
      quantity: 150,
      traysCount: 5,
      trayCost: 255,
      totalCost: 1275,
      unitPrice: 0,
      totalAmount: 0,
      paidAmount: 0,
      paymentMethod: 'N/A',
      customerName: '',
      reason: 'None',
      note: 'Large tray batch · ₱255/tray',
      createdAt: now - 3000,
    },
    {
      id: createId(),
      type: 'sale',
      dateKey: today,
      settledDateKey: today,
      quantity: 36,
      unitPrice: DEFAULT_UNIT_PRICE,
      totalAmount: 540,
      paidAmount: 540,
      paymentMethod: 'MariBank QR',
      customerName: 'Ate Liza Store',
      reason: 'None',
      note: 'Morning counter pickup',
      createdAt: now,
    },
    {
      id: createId(),
      type: 'sale',
      dateKey: yesterday,
      quantity: 30,
      unitPrice: DEFAULT_UNIT_PRICE,
      totalAmount: 450,
      paidAmount: 0,
      paymentMethod: 'Credit',
      customerName: 'Mang Tony',
      reason: 'None',
      note: '1 tray · added to sales & deducted once marked paid',
      createdAt: now - 86000000,
    },
    {
      id: createId(),
      type: 'sale',
      dateKey: twoDaysAgo,
      settledDateKey: twoDaysAgo,
      quantity: 50,
      unitPrice: DEFAULT_UNIT_PRICE,
      totalAmount: 750,
      paidAmount: 750,
      paymentMethod: 'Cash',
      customerName: 'Office Canteen',
      reason: 'None',
      note: 'Afternoon batch order',
      createdAt: now - 172000000,
    },
  ];

  const preOrders: PreOrder[] = [
    {
      id: createId(),
      customerName: 'Aling Nena Store',
      quantity: 30,
      pickupDateKey: tomorrow,
      unitPrice: DEFAULT_UNIT_PRICE,
      totalAmount: 450,
      status: 'pending',
      note: '7:00 AM morning pickup',
      createdAt: now,
    },
    {
      id: createId(),
      customerName: 'Kuya Ben',
      quantity: 15,
      pickupDateKey: tomorrow,
      unitPrice: DEFAULT_UNIT_PRICE,
      totalAmount: 225,
      status: 'pending',
      note: 'Half tray',
      createdAt: now - 500,
    },
  ];

  const capitalRemittances: CapitalRemittance[] = [
    {
      id: createId(),
      dateKey: today,
      amount: 1200,
      channel: 'Cash',
      recipient: 'Capital Fund',
      note: 'Remitted capital for Medium tray batch (5 trays)',
      createdAt: now,
    },
  ];

  const current = loadLedgerSnapshot();
  const nextState = recomputeBusinessState(
    entries,
    [],
    capitalRemittances,
    current.businessState.unitPrice,
    current.businessState.lowStockThreshold
  );

  return saveLedgerSnapshot({
    businessState: nextState,
    entries,
    manualPayables: [],
    preOrders,
    capitalRemittances,
  });
}
