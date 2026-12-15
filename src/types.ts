export type EntryType = 'production' | 'sale' | 'wastage';
export type PaymentMethod = 'Cash' | 'GCash' | 'Maya' | 'Credit' | 'N/A';
export type WastageReason = 'None' | 'Cracked' | 'Spoiled' | 'Personal' | 'Other';

export interface BusinessState {
  unitPrice: number;
  lowStockThreshold: number;
  currentStock: number;
  totalProduced: number;
  totalSold: number;
  totalWastage: number;
  totalRevenue: number;
  updatedAt: number;
}

export interface DailySummary {
  id: string;
  dateKey: string; // YYYY-MM-DD
  producedQty: number;
  soldQty: number;
  wastageQty: number;
  revenue: number;
  salesCount: number;
  updatedAt: number;
}

export interface MonthlySummary {
  monthKey: string; // YYYY-MM
  producedQty: number;
  soldQty: number;
  wastageQty: number;
  revenue: number;
  salesCount: number;
  activeDays: number;
}

export interface LedgerEntry {
  id: string;
  type: EntryType;
  dateKey: string; // YYYY-MM-DD
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  reason: WastageReason;
  note: string;
  createdAt: number;
}

export interface LedgerSnapshot {
  businessState: BusinessState;
  entries: LedgerEntry[];
}

export const DEFAULT_UNIT_PRICE = 15;
export const DEFAULT_LOW_STOCK_THRESHOLD = 30;
export const MAX_NOTE_LENGTH = 160;
export const EGGS_PER_TRAY = 30;
