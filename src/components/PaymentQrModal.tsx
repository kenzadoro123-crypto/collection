import React, { useState } from 'react';
import { QrCode, X } from 'lucide-react';
import { MARIBANK_QR_PATH } from '../types';
import { formatPHP } from '../utils/formatters';

interface PaymentQrModalProps {
  isOpen: boolean;
  amountDue?: number;
  customerName?: string;
  onClose: () => void;
}

export const PaymentQrModal: React.FC<PaymentQrModalProps> = ({
  isOpen,
  amountDue,
  customerName,
  onClose,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-xl w-full max-w-sm p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 id="qr-modal-title" className="text-base font-semibold text-slate-900">
              Payment Terms · QR Code
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              MariBank · InstaPay (****5515)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment QR"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {(amountDue !== undefined && amountDue > 0) || customerName ? (
          <div className="mb-4 px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-lg flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-amber-800">
                {customerName ? `Customer: ${customerName}` : 'Amount to Pay'}
              </p>
              <p className="text-xs text-amber-700">Scan QR to settle balance</p>
            </div>
            {amountDue !== undefined && amountDue > 0 && (
              <span className="font-mono text-base font-bold text-slate-900 shrink-0">
                {formatPHP(amountDue)}
              </span>
            )}
          </div>
        ) : null}

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-center">
          {!imgFailed ? (
            <img
              src={MARIBANK_QR_PATH}
              alt="MariBank InstaPay QR code for John Kenneth Adoro"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full max-w-[280px] aspect-square object-contain rounded-lg bg-white"
            />
          ) : (
            <div className="w-full max-w-[280px] aspect-square bg-white border border-slate-200 rounded-lg flex flex-col items-center justify-center p-4 text-center">
              <QrCode className="w-10 h-10 text-slate-400 mb-2" />
              <p className="text-xs font-semibold text-slate-800">
                JOHN KENNETH ADORO
              </p>
              <p className="text-xs font-mono text-slate-600 mt-0.5">
                MariBank (****5515) · InstaPay
              </p>
            </div>
          )}
        </div>

        <p className="text-[11px] text-slate-500 text-center mt-3">
          Accepted via MariBank, GCash, Maya, or any InstaPay-enabled bank app.
        </p>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full py-2 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
};
