import React, { useState } from 'react';
import { ConfirmDialogState } from '../types';
import { Loader2, X } from 'lucide-react';

interface ConfirmModalProps {
  dialog: ConfirmDialogState | null;
  onClose: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({ dialog, onClose }) => {
  const [busy, setBusy] = useState(false);

  if (!dialog) return null;

  const handleConfirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await dialog.onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      onClick={() => !busy && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        className="w-full max-w-md rounded-2xl border p-6 shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-hairline)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="confirm-dialog-title" className="font-serif-scribe text-xl font-medium">
            {dialog.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 transition hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {dialog.description}
        </p>

        <div
          className="mt-4 space-y-1.5 rounded-xl border p-3.5 text-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex justify-between gap-4">
            <span style={{ color: 'var(--text-muted)' }}>Action</span>
            <span className="font-medium">{dialog.actionLabel}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span style={{ color: 'var(--text-muted)' }}>Target</span>
            <span className="max-w-[230px] truncate font-medium" title={dialog.targetName}>
              {dialog.targetName}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span style={{ color: 'var(--text-muted)' }}>Affected items</span>
            <span className="font-medium">{dialog.itemCount}</span>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-xl border px-4 py-2 text-sm font-medium transition hover:opacity-80 disabled:opacity-50"
            style={{
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition hover:opacity-90 disabled:opacity-60"
            style={{
              backgroundColor: dialog.destructive ? '#B43E32' : 'var(--accent)',
              color: dialog.destructive ? '#FFFFFF' : 'var(--accent-contrast)',
            }}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{dialog.confirmText || 'Confirm'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
