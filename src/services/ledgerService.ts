import {
  collection,
  doc,
  runTransaction,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BusinessState,
  DEFAULT_LOW_STOCK_THRESHOLD,
  DEFAULT_UNIT_PRICE,
  EntryType,
  LedgerEntry,
  MAX_NOTE_LENGTH,
  PaymentMethod,
  WastageReason,
} from '../types';
import { getLocalDateKey, shiftDateKey } from '../utils/formatters';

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

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function sanitizeNote(note?: string): string {
  return (note ?? '').trim().slice(0, MAX_NOTE_LENGTH);
}

function defaultBusinessState(uid: string): Omit<BusinessState, 'updatedAt'> & { updatedAt: ReturnType<typeof serverTimestamp> } {
  return {
    ownerId: uid,
    unitPrice: DEFAULT_UNIT_PRICE,
    lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
    currentStock: 0,
    totalProduced: 0,
    totalSold: 0,
    totalWastage: 0,
    totalRevenue: 0,
    updatedAt: serverTimestamp(),
  };
}

export async function initializeBusinessState(uid: string): Promise<void> {
  const statePath = `users/${uid}/business/state`;
  const stateRef = doc(db, 'users', uid, 'business', 'state');
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(stateRef);
      if (!snap.exists()) {
        tx.set(stateRef, defaultBusinessState(uid));
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, statePath);
  }
}

export async function updateBusinessSettings(
  uid: string,
  unitPrice: number,
  lowStockThreshold: number
): Promise<void> {
  const cleanPrice = Math.round(unitPrice * 100) / 100;
  const cleanThreshold = Math.round(lowStockThreshold);

  if (!Number.isFinite(cleanPrice) || cleanPrice < 1 || cleanPrice > 10000) {
    throw new BusinessRuleError('Unit price must be between ₱1 and ₱10,000.');
  }
  if (!Number.isInteger(cleanThreshold) || cleanThreshold < 0 || cleanThreshold > 100000) {
    throw new BusinessRuleError('Low-stock alert threshold must be a whole number (0–100,000).');
  }

  const statePath = `users/${uid}/business/state`;
  const stateRef = doc(db, 'users', uid, 'business', 'state');

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(stateRef);
      if (!snap.exists()) {
        tx.set(stateRef, {
          ...defaultBusinessState(uid),
          unitPrice: cleanPrice,
          lowStockThreshold: cleanThreshold,
        });
      } else {
        tx.update(stateRef, {
          unitPrice: cleanPrice,
          lowStockThreshold: cleanThreshold,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof BusinessRuleError) throw error;
    handleFirestoreError(error, OperationType.UPDATE, statePath);
  }
}

export async function recordLedgerEntry(uid: string, input: RecordEntryInput): Promise<void> {
  const quantity = Math.floor(input.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) {
    throw new BusinessRuleError('Quantity must be a whole number between 1 and 100,000 eggs.');
  }
  if (!DATE_KEY_REGEX.test(input.dateKey)) {
    throw new BusinessRuleError('Please select a valid calendar date.');
  }

  const note = sanitizeNote(input.note);
  const stateRef = doc(db, 'users', uid, 'business', 'state');
  const summaryRef = doc(db, 'users', uid, 'dailySummaries', input.dateKey);
  const entryRef = doc(collection(db, 'users', uid, 'entries'));
  const txPath = `users/${uid}/entries/${entryRef.id}`;

  try {
    await runTransaction(db, async (tx) => {
      const [stateSnap, summarySnap] = await Promise.all([
        tx.get(stateRef),
        tx.get(summaryRef),
      ]);

      const stateData = stateSnap.exists()
        ? (stateSnap.data() as BusinessState)
        : {
            ownerId: uid,
            unitPrice: DEFAULT_UNIT_PRICE,
            lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
            currentStock: 0,
            totalProduced: 0,
            totalSold: 0,
            totalWastage: 0,
            totalRevenue: 0,
            updatedAt: null,
          };

      const summaryData = summarySnap.exists()
        ? summarySnap.data()
        : {
            ownerId: uid,
            dateKey: input.dateKey,
            producedQty: 0,
            soldQty: 0,
            wastageQty: 0,
            revenue: 0,
            salesCount: 0,
          };

      let nextStock = stateData.currentStock;
      let nextProduced = stateData.totalProduced;
      let nextSold = stateData.totalSold;
      let nextWastage = stateData.totalWastage;
      let nextRevenue = stateData.totalRevenue;

      let dayProduced = Number(summaryData.producedQty ?? 0);
      let daySold = Number(summaryData.soldQty ?? 0);
      let dayWastage = Number(summaryData.wastageQty ?? 0);
      let dayRevenue = Number(summaryData.revenue ?? 0);
      let daySalesCount = Number(summaryData.salesCount ?? 0);

      let entryUnitPrice = 0;
      let entryTotalAmount = 0;
      let entryPayment: PaymentMethod = 'N/A';
      let entryReason: WastageReason = 'None';

      if (input.type === 'production') {
        nextStock += quantity;
        nextProduced += quantity;
        dayProduced += quantity;
      } else if (input.type === 'sale') {
        if (nextStock < quantity) {
          throw new BusinessRuleError(
            nextStock === 0
              ? 'No boiled eggs in ready inventory. Log a production batch first.'
              : `Only ${nextStock} boiled egg${nextStock === 1 ? '' : 's'} ready in stock. Reduce sale quantity or log more production.`
          );
        }
        const effectivePrice =
          input.unitPrice !== undefined && Number.isFinite(input.unitPrice) && input.unitPrice >= 1
            ? Math.round(input.unitPrice * 100) / 100
            : stateData.unitPrice;

        entryUnitPrice = effectivePrice;
        entryTotalAmount = Math.round(quantity * effectivePrice * 100) / 100;
        entryPayment =
          input.paymentMethod && input.paymentMethod !== 'N/A'
            ? input.paymentMethod
            : 'Cash';

        nextStock -= quantity;
        nextSold += quantity;
        nextRevenue = Math.round((nextRevenue + entryTotalAmount) * 100) / 100;
        daySold += quantity;
        dayRevenue = Math.round((dayRevenue + entryTotalAmount) * 100) / 100;
        daySalesCount += 1;
      } else {
        if (nextStock < quantity) {
          throw new BusinessRuleError(
            nextStock === 0
              ? 'Ready inventory is already at 0 eggs.'
              : `Cannot log ${quantity} wastage eggs when only ${nextStock} are in ready inventory.`
          );
        }
        entryReason =
          input.reason && input.reason !== 'None' ? input.reason : 'Cracked';
        nextStock -= quantity;
        nextWastage += quantity;
        dayWastage += quantity;
      }

      if (stateSnap.exists()) {
        tx.update(stateRef, {
          currentStock: nextStock,
          totalProduced: nextProduced,
          totalSold: nextSold,
          totalWastage: nextWastage,
          totalRevenue: nextRevenue,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(stateRef, {
          ownerId: uid,
          unitPrice: stateData.unitPrice,
          lowStockThreshold: stateData.lowStockThreshold,
          currentStock: nextStock,
          totalProduced: nextProduced,
          totalSold: nextSold,
          totalWastage: nextWastage,
          totalRevenue: nextRevenue,
          updatedAt: serverTimestamp(),
        });
      }

      if (summarySnap.exists()) {
        tx.update(summaryRef, {
          producedQty: dayProduced,
          soldQty: daySold,
          wastageQty: dayWastage,
          revenue: dayRevenue,
          salesCount: daySalesCount,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(summaryRef, {
          ownerId: uid,
          dateKey: input.dateKey,
          producedQty: dayProduced,
          soldQty: daySold,
          wastageQty: dayWastage,
          revenue: dayRevenue,
          salesCount: daySalesCount,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(entryRef, {
        ownerId: uid,
        type: input.type,
        dateKey: input.dateKey,
        quantity,
        unitPrice: entryUnitPrice,
        totalAmount: entryTotalAmount,
        paymentMethod: entryPayment,
        reason: entryReason,
        note,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof BusinessRuleError) throw error;
    handleFirestoreError(error, OperationType.WRITE, txPath);
  }
}

export async function deleteLedgerEntry(uid: string, entry: LedgerEntry): Promise<void> {
  const stateRef = doc(db, 'users', uid, 'business', 'state');
  const summaryRef = doc(db, 'users', uid, 'dailySummaries', entry.dateKey);
  const entryRef = doc(db, 'users', uid, 'entries', entry.id);
  const txPath = `users/${uid}/entries/${entry.id}`;

  try {
    await runTransaction(db, async (tx) => {
      const [stateSnap, summarySnap, entrySnap] = await Promise.all([
        tx.get(stateRef),
        tx.get(summaryRef),
        tx.get(entryRef),
      ]);

      if (!entrySnap.exists()) return;
      if (!stateSnap.exists()) {
        tx.delete(entryRef);
        return;
      }

      const stateData = stateSnap.data() as BusinessState;
      let nextStock = stateData.currentStock;
      let nextProduced = stateData.totalProduced;
      let nextSold = stateData.totalSold;
      let nextWastage = stateData.totalWastage;
      let nextRevenue = stateData.totalRevenue;

      if (entry.type === 'production') {
        if (nextStock < entry.quantity) {
          throw new BusinessRuleError(
            'Cannot delete this production batch because some of those eggs have already been sold or logged as wastage.'
          );
        }
        nextStock -= entry.quantity;
        nextProduced = Math.max(0, nextProduced - entry.quantity);
      } else if (entry.type === 'sale') {
        nextStock += entry.quantity;
        nextSold = Math.max(0, nextSold - entry.quantity);
        nextRevenue = Math.max(0, Math.round((nextRevenue - entry.totalAmount) * 100) / 100);
      } else {
        nextStock += entry.quantity;
        nextWastage = Math.max(0, nextWastage - entry.quantity);
      }

      tx.update(stateRef, {
        currentStock: nextStock,
        totalProduced: nextProduced,
        totalSold: nextSold,
        totalWastage: nextWastage,
        totalRevenue: nextRevenue,
        updatedAt: serverTimestamp(),
      });

      if (summarySnap.exists()) {
        const s = summarySnap.data();
        const dayProduced =
          entry.type === 'production'
            ? Math.max(0, Number(s.producedQty ?? 0) - entry.quantity)
            : Number(s.producedQty ?? 0);
        const daySold =
          entry.type === 'sale'
            ? Math.max(0, Number(s.soldQty ?? 0) - entry.quantity)
            : Number(s.soldQty ?? 0);
        const dayWastage =
          entry.type === 'wastage'
            ? Math.max(0, Number(s.wastageQty ?? 0) - entry.quantity)
            : Number(s.wastageQty ?? 0);
        const dayRevenue =
          entry.type === 'sale'
            ? Math.max(0, Math.round((Number(s.revenue ?? 0) - entry.totalAmount) * 100) / 100)
            : Number(s.revenue ?? 0);
        const daySalesCount =
          entry.type === 'sale'
            ? Math.max(0, Number(s.salesCount ?? 0) - 1)
            : Number(s.salesCount ?? 0);

        if (dayProduced === 0 && daySold === 0 && dayWastage === 0 && daySalesCount === 0) {
          tx.delete(summaryRef);
        } else {
          tx.update(summaryRef, {
            producedQty: dayProduced,
            soldQty: daySold,
            wastageQty: dayWastage,
            revenue: dayRevenue,
            salesCount: daySalesCount,
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.delete(entryRef);
    });
  } catch (error) {
    if (error instanceof BusinessRuleError) throw error;
    handleFirestoreError(error, OperationType.DELETE, txPath);
  }
}

export async function seedSampleLedger(uid: string): Promise<void> {
  const today = getLocalDateKey();
  const yesterday = shiftDateKey(today, -1);
  const twoDaysAgo = shiftDateKey(today, -2);

  const batch = writeBatch(db);
  const stateRef = doc(db, 'users', uid, 'business', 'state');

  // Exact totals across the 3 sample days (10 documents total in one atomic batch)
  batch.set(stateRef, {
    ownerId: uid,
    unitPrice: DEFAULT_UNIT_PRICE,
    lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
    currentStock: 49,
    totalProduced: 210,
    totalSold: 161,
    totalWastage: 0,
    totalRevenue: 2415,
    updatedAt: serverTimestamp(),
  });

  const sampleDays = [
    {
      dateKey: twoDaysAgo,
      producedQty: 60,
      soldQty: 50,
      wastageQty: 0,
      revenue: 750,
      salesCount: 1,
      prodNote: '2 trays boiled (morning batch)',
      salePayment: 'GCash' as PaymentMethod,
      saleNote: 'Office snack order',
    },
    {
      dateKey: yesterday,
      producedQty: 90,
      soldQty: 75,
      wastageQty: 0,
      revenue: 1125,
      salesCount: 1,
      prodNote: '3 trays boiled (market + afternoon)',
      salePayment: 'Cash' as PaymentMethod,
      saleNote: 'Walk-in & tricycle terminal customers',
    },
    {
      dateKey: today,
      producedQty: 60,
      soldQty: 36,
      wastageQty: 0,
      revenue: 540,
      salesCount: 1,
      prodNote: '2 trays fresh boiled batch',
      salePayment: 'Cash' as PaymentMethod,
      saleNote: 'Morning counter sales',
    },
  ];

  for (const day of sampleDays) {
    const summaryRef = doc(db, 'users', uid, 'dailySummaries', day.dateKey);
    batch.set(summaryRef, {
      ownerId: uid,
      dateKey: day.dateKey,
      producedQty: day.producedQty,
      soldQty: day.soldQty,
      wastageQty: day.wastageQty,
      revenue: day.revenue,
      salesCount: day.salesCount,
      updatedAt: serverTimestamp(),
    });

    const prodEntryRef = doc(collection(db, 'users', uid, 'entries'));
    batch.set(prodEntryRef, {
      ownerId: uid,
      type: 'production',
      dateKey: day.dateKey,
      quantity: day.producedQty,
      unitPrice: 0,
      totalAmount: 0,
      paymentMethod: 'N/A',
      reason: 'None',
      note: day.prodNote,
      createdAt: serverTimestamp() as unknown as Timestamp,
    });

    const saleEntryRef = doc(collection(db, 'users', uid, 'entries'));
    batch.set(saleEntryRef, {
      ownerId: uid,
      type: 'sale',
      dateKey: day.dateKey,
      quantity: day.soldQty,
      unitPrice: DEFAULT_UNIT_PRICE,
      totalAmount: day.revenue,
      paymentMethod: day.salePayment,
      reason: 'None',
      note: day.saleNote,
      createdAt: serverTimestamp() as unknown as Timestamp,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/business/state`);
  }
}
