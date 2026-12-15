import {
  BusinessState,
  DailySummary,
  DEFAULT_LOW_STOCK_THRESHOLD,
  DEFAULT_UNIT_PRICE,
  EntryType,
  LedgerEntry,
  LedgerSnapshot,
  MAX_NOTE_LENGTH,
  MonthlySummary,
  PaymentMethod,
  WastageReason,
} from '../types';
import { getLocalDateKey, shiftDateKey } from '../utils/formatters';

const STORAGE_KEY = 'shell_and_ledger_store_v1';
const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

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
  unitPrice?: number;
  paymentMethod?: PaymentMethod;
  reason?: WastageReason;
  note?: string;
}

function sanitizeNote(note?: string): string {
  return (note ?? '').trim().slice(0, MAX_NOTE_LENGTH);
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `entry_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function recomputeBusinessState(
  entries: LedgerEntry[],
  unitPrice: number,
  lowStockThreshold: number
): BusinessState {
  let totalProduced = 0;
  let totalSold = 0;
  let totalWastage = 0;
  let totalRevenue = 0;

  for (const entry of entries) {
    if (entry.type === 'production') {
      totalProduced += entry.quantity;
    } else if (entry.type === 'sale') {
      totalSold += entry.quantity;
      totalRevenue = Math.round((totalRevenue + entry.totalAmount) * 100) / 100;
    } else {
      totalWastage += entry.quantity;
    }
  }

  return {
    unitPrice,
    lowStockThreshold,
    currentStock: totalProduced - totalSold - totalWastage,
    totalProduced,
    totalSold,
    totalWastage,
    totalRevenue,
    updatedAt: Date.now(),
  };
}

function defaultSnapshot(): LedgerSnapshot {
  return {
    businessState: {
      unitPrice: DEFAULT_UNIT_PRICE,
      lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
      currentStock: 0,
      totalProduced: 0,
      totalSold: 0,
      totalWastage: 0,
      totalRevenue: 0,
      updatedAt: Date.now(),
    },
    entries: [],
  };
}

export function loadLedgerSnapshot(): LedgerSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultSnapshot();
    const parsed = JSON.parse(raw) as Partial<LedgerSnapshot>;
    const entries = Array.isArray(parsed.entries) ? parsed.entries : [];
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

    return {
      businessState: recomputeBusinessState(entries, unitPrice, lowStockThreshold),
      entries,
    };
  } catch {
    return defaultSnapshot();
  }
}

function saveLedgerSnapshot(snapshot: LedgerSnapshot): LedgerSnapshot {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  return snapshot;
}

export function buildDailySummaries(entries: LedgerEntry[]): DailySummary[] {
  const byDate = new Map<string, DailySummary>();

  for (const entry of entries) {
    let day = byDate.get(entry.dateKey);
    if (!day) {
      day = {
        id: entry.dateKey,
        dateKey: entry.dateKey,
        producedQty: 0,
        soldQty: 0,
        wastageQty: 0,
        revenue: 0,
        salesCount: 0,
        updatedAt: entry.createdAt,
      };
      byDate.set(entry.dateKey, day);
    }

    if (entry.type === 'production') {
      day.producedQty += entry.quantity;
    } else if (entry.type === 'sale') {
      day.soldQty += entry.quantity;
      day.revenue = Math.round((day.revenue + entry.totalAmount) * 100) / 100;
      day.salesCount += 1;
    } else {
      day.wastageQty += entry.quantity;
    }
    day.updatedAt = Math.max(day.updatedAt, entry.createdAt);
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
        salesCount: 0,
        activeDays: 0,
      };
      byMonth.set(monthKey, month);
    }
    month.producedQty += day.producedQty;
    month.soldQty += day.soldQty;
    month.wastageQty += day.wastageQty;
    month.revenue = Math.round((month.revenue + day.revenue) * 100) / 100;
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

  let unitPrice = 0;
  let totalAmount = 0;
  let paymentMethod: PaymentMethod = 'N/A';
  let reason: WastageReason = 'None';

  if (input.type === 'sale') {
    const effectivePrice =
      input.unitPrice !== undefined &&
      Number.isFinite(input.unitPrice) &&
      input.unitPrice >= 1
        ? Math.round(input.unitPrice * 100) / 100
        : current.businessState.unitPrice;
    unitPrice = effectivePrice;
    totalAmount = Math.round(quantity * effectivePrice * 100) / 100;
    paymentMethod =
      input.paymentMethod && input.paymentMethod !== 'N/A'
        ? input.paymentMethod
        : 'Cash';
  } else if (input.type === 'wastage') {
    reason = input.reason && input.reason !== 'None' ? input.reason : 'Cracked';
  }

  const newEntry: LedgerEntry = {
    id: createId(),
    type: input.type,
    dateKey: input.dateKey,
    quantity,
    unitPrice,
    totalAmount,
    paymentMethod,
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
    current.businessState.unitPrice,
    current.businessState.lowStockThreshold
  );

  return saveLedgerSnapshot({
    businessState: nextState,
    entries: nextEntries,
  });
}

export function deleteLedgerEntry(entryId: string): LedgerSnapshot {
  const current = loadLedgerSnapshot();
  const nextEntries = current.entries.filter((e) => e.id !== entryId);
  const nextState = recomputeBusinessState(
    nextEntries,
    current.businessState.unitPrice,
    current.businessState.lowStockThreshold
  );

  return saveLedgerSnapshot({
    businessState: nextState,
    entries: nextEntries,
  });
}

export function updateBusinessSettings(
  unitPrice: number,
  lowStockThreshold: number
): LedgerSnapshot {
  const cleanPrice = Math.round(unitPrice * 100) / 100;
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
    cleanPrice,
    cleanThreshold
  );

  return saveLedgerSnapshot({
    businessState: nextState,
    entries: current.entries,
  });
}

export function seedSampleLedger(): LedgerSnapshot {
  const today = getLocalDateKey();
  const yesterday = shiftDateKey(today, -1);
  const twoDaysAgo = shiftDateKey(today, -2);
  const lastMonthDate = shiftDateKey(today, -32);
  const now = Date.now();

  const entries: LedgerEntry[] = [
    {
      id: createId(),
      type: 'production',
      dateKey: today,
      quantity: 60,
      unitPrice: 0,
      totalAmount: 0,
      paymentMethod: 'N/A',
      reason: 'None',
      note: '2 trays fresh boiled batch',
      createdAt: now - 1000,
    },
    {
      id: createId(),
      type: 'sale',
      dateKey: today,
      quantity: 36,
      unitPrice: DEFAULT_UNIT_PRICE,
      totalAmount: 540,
      paymentMethod: 'Cash',
      reason: 'None',
      note: 'Morning counter sales',
      createdAt: now,
    },
    {
      id: createId(),
      type: 'production',
      dateKey: yesterday,
      quantity: 90,
      unitPrice: 0,
      totalAmount: 0,
      paymentMethod: 'N/A',
      reason: 'None',
      note: '3 trays boiled (market + afternoon)',
      createdAt: now - 86400000,
    },
    {
      id: createId(),
      type: 'sale',
      dateKey: yesterday,
      quantity: 75,
      unitPrice: DEFAULT_UNIT_PRICE,
      totalAmount: 1125,
      paymentMethod: 'Cash',
      reason: 'None',
      note: 'Walk-in & terminal customers',
      createdAt: now - 86000000,
    },
    {
      id: createId(),
      type: 'production',
      dateKey: twoDaysAgo,
      quantity: 60,
      unitPrice: 0,
      totalAmount: 0,
      paymentMethod: 'N/A',
      reason: 'None',
      note: '2 trays boiled (morning batch)',
      createdAt: now - 172800000,
    },
    {
      id: createId(),
      type: 'sale',
      dateKey: twoDaysAgo,
      quantity: 50,
      unitPrice: DEFAULT_UNIT_PRICE,
      totalAmount: 750,
      paymentMethod: 'GCash',
      reason: 'None',
      note: 'Office snack order',
      createdAt: now - 172000000,
    },
    {
      id: createId(),
      type: 'production',
      dateKey: lastMonthDate,
      quantity: 60,
      unitPrice: 0,
      totalAmount: 0,
      paymentMethod: 'N/A',
      reason: 'None',
      note: '2 trays previous month batch',
      createdAt: now - 2764800000,
    },
    {
      id: createId(),
      type: 'sale',
      dateKey: lastMonthDate,
      quantity: 58,
      unitPrice: DEFAULT_UNIT_PRICE,
      totalAmount: 870,
      paymentMethod: 'Cash',
      reason: 'None',
      note: 'Full day counter sales',
      createdAt: now - 2764000000,
    },
  ];

  const current = loadLedgerSnapshot();
  const nextState = recomputeBusinessState(
    entries,
    current.businessState.unitPrice,
    current.businessState.lowStockThreshold
  );

  return saveLedgerSnapshot({
    businessState: nextState,
    entries,
  });
}

export function clearAllLedgerData(): LedgerSnapshot {
  const current = loadLedgerSnapshot();
  return saveLedgerSnapshot({
    businessState: {
      unitPrice: current.businessState.unitPrice,
      lowStockThreshold: current.businessState.lowStockThreshold,
      currentStock: 0,
      totalProduced: 0,
      totalSold: 0,
      totalWastage: 0,
      totalRevenue: 0,
      updatedAt: Date.now(),
    },
    entries: [],
  });
}
