export type EntryType = 'production' | 'sale' | 'wastage';
export type PaymentMethod = 'Cash' | 'MariBank QR' | 'GCash' | 'Maya' | 'Credit' | 'N/A';
export type WastageReason = 'None' | 'Cracked' | 'Spoiled' | 'Personal' | 'Other';
export type PreOrderStatus = 'pending' | 'fulfilled' | 'cancelled';

export interface BusinessState {
  unitPrice: number;
  lowStockThreshold: number;
  currentStock: number;
  pendingPayableQty: number;
  totalProduced: number;
  totalSold: number;
  totalWastage: number;
  totalRevenue: number;
  totalCollected: number;
  totalPayables: number;
  totalProductionCost: number;
  costedTraysCount: number;
  avgCostPerTray: number;
  avgProfitPerTray: number;
  netProfit: number;
  totalCapitalRemitted: number;
  remainingCapitalToRemit: number;
  updatedAt: number;
}

export interface DailySummary {
  id: string;
  dateKey: string; // YYYY-MM-DD
  producedQty: number;
  soldQty: number;
  wastageQty: number;
  revenue: number;
  collected: number;
  productionCost: number;
  salesCount: number;
  updatedAt: number;
}

export interface MonthlySummary {
  monthKey: string; // YYYY-MM
  producedQty: number;
  soldQty: number;
  wastageQty: number;
  revenue: number;
  collected: number;
  productionCost: number;
  salesCount: number;
  activeDays: number;
}

export interface LedgerEntry {
  id: string;
  type: EntryType;
  dateKey: string; // YYYY-MM-DD
  settledDateKey?: string; // YYYY-MM-DD when payable was paid in full
  quantity: number; // in individual eggs (1 tray = 30 eggs)
  traysCount?: number; // optional tray count when logged by trays
  trayCost?: number; // cost price per 1 tray (30 eggs)
  totalCost?: number; // total batch cost = (quantity / 30) * trayCost
  isMonthlyBatch?: boolean; // true when logged as a monthly tray production total
  unitPrice: number;
  totalAmount: number;
  paidAmount: number; // for sales: amount paid so far (equals totalAmount when fully paid)
  paymentMethod: PaymentMethod;
  customerName: string; // empty string for walk-in
  reason: WastageReason;
  note: string;
  createdAt: number;
}

export interface ManualPayable {
  id: string;
  customerName: string;
  dateKey: string;
  settledDateKey?: string; // YYYY-MM-DD when payable was paid in full
  quantity: number; // eggs purchased on payable; deducted from inventory when marked paid
  totalAmount: number;
  paidAmount: number;
  note: string;
  createdAt: number;
}

export interface PreOrder {
  id: string;
  customerName: string;
  quantity: number;
  pickupDateKey: string; // YYYY-MM-DD (defaults to next day)
  unitPrice: number;
  totalAmount: number;
  status: PreOrderStatus;
  note: string;
  createdAt: number;
}

export type CapitalChannel = 'Cash' | 'MariBank QR' | 'GCash' | 'Maya';

export interface CapitalRemittance {
  id: string;
  dateKey: string; // YYYY-MM-DD
  amount: number;
  channel: CapitalChannel;
  recipient: string;
  note: string;
  createdAt: number;
}

export interface LedgerSnapshot {
  businessState: BusinessState;
  entries: LedgerEntry[];
  manualPayables: ManualPayable[];
  preOrders: PreOrder[];
  capitalRemittances: CapitalRemittance[];
}

export const DEFAULT_UNIT_PRICE = 15;
export const DEFAULT_LOW_STOCK_THRESHOLD = 30;
export const MAX_NOTE_LENGTH = 160;
export const MAX_CUSTOMER_NAME_LENGTH = 80;
export const EGGS_PER_TRAY = 30;
export const MARIBANK_QR_PATH = '/assets/aistudio/image_72ccc887.png';
