import { EGGS_PER_TRAY } from '../types';

export function formatPHP(amount: number): string {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-PH').format(n);
}

export function formatTrayBreakdown(eggs: number): string {
  if (eggs <= 0) return '0 trays';
  const trays = Math.floor(eggs / EGGS_PER_TRAY);
  const rem = eggs % EGGS_PER_TRAY;
  if (trays === 0) return `${rem} pc${rem === 1 ? '' : 's'}`;
  if (rem === 0) return `${trays} tray${trays === 1 ? '' : 's'}`;
  return `${trays} tray${trays === 1 ? '' : 's'} + ${rem} pc${rem === 1 ? '' : 's'}`;
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalDateKey(dt);
}

export function formatDateLabel(dateKey: string): string {
  const today = getLocalDateKey();
  const yesterday = shiftDateKey(today, -1);
  if (dateKey === today) return 'Today';
  if (dateKey === yesterday) return 'Yesterday';
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: dt.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

export function formatShortDay(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
