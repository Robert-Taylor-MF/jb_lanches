import { CheckCircle2, AlertTriangle, XCircle, X } from 'lucide-react';

export function ToastContainer({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div className="toast-container">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.type || 'success'}`}>
          {t.type === 'error' ? (
            <XCircle size={18} />
          ) : t.type === 'warn' ? (
            <AlertTriangle size={18} />
          ) : (
            <CheckCircle2 size={18} />
          )}
          <span className="toast-msg">{t.message}</span>
          <button type="button" className="toast-close" onClick={() => onDismiss(t.id)}>
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function ConfirmDialog({ dialog, onClose }) {
  if (!dialog) return null;

  return (
    <div className="modal-backdrop" style={{ zIndex: 80 }}>
      <div className="modal" style={{ maxWidth: 440 }}>
        <div className="modal-header">
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.1rem' }}>
            <AlertTriangle size={20} color="var(--brand-orange)" />
            {dialog.title || 'Confirmar ação'}
          </h2>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onClose(false)}>
            <X size={16} />
          </button>
        </div>
        <p style={{ color: 'var(--text)', marginBottom: '1.25rem', whiteSpace: 'pre-line' }}>
          {dialog.message}
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
          <button type="button" className="btn btn-secondary" onClick={() => onClose(false)}>
            Cancelar
          </button>
          <button
            type="button"
            className={`btn ${dialog.danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={() => onClose(true)}
          >
            {dialog.confirmLabel || 'Confirmar'}
          </button>
        </div>
      </div>
    </div>
  );
}
