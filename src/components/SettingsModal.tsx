import React, { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { DEFAULT_LOW_STOCK_THRESHOLD, DEFAULT_UNIT_PRICE } from '../types';
import { BusinessRuleError } from '../services/ledgerService';

interface SettingsModalProps {
  isOpen: boolean;
  unitPrice: number;
  lowStockThreshold: number;
  onClose: () => void;
  onSave: (unitPrice: number, lowStockThreshold: number) => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  unitPrice,
  lowStockThreshold,
  onClose,
  onSave,
}) => {
  const [priceStr, setPriceStr] = useState(String(unitPrice));
  const [thresholdStr, setThresholdStr] = useState(String(lowStockThreshold));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setPriceStr(String(unitPrice));
      setThresholdStr(String(lowStockThreshold));
      setError('');
    }
  }, [isOpen, unitPrice, lowStockThreshold]);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await onSave(Number(priceStr), Number(thresholdStr));
      onClose();
    } catch (err) {
      if (err instanceof BusinessRuleError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to save settings.');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 id="settings-title" className="text-base font-semibold text-slate-900">
            Pricing &amp; Inventory Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="setting-price" className="block text-xs font-medium text-slate-700 mb-1">
              Price per Hard-Boiled Egg (PHP)
            </label>
            <input
              id="setting-price"
              type="number"
              min={1}
              max={10000}
              step="0.5"
              required
              value={priceStr}
              onChange={(e) => setPriceStr(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Standard default is ₱{DEFAULT_UNIT_PRICE}.00 per egg. Past sales retain their recorded price.
            </p>
          </div>

          <div>
            <label htmlFor="setting-threshold" className="block text-xs font-medium text-slate-700 mb-1">
              Low-Stock Alert Threshold (pieces)
            </label>
            <input
              id="setting-threshold"
              type="number"
              min={0}
              max={100000}
              step={1}
              required
              value={thresholdStr}
              onChange={(e) => setThresholdStr(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Default is {DEFAULT_LOW_STOCK_THRESHOLD} eggs (1 tray).
            </p>
          </div>

          {error && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
