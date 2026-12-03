import { useEffect, useState } from 'react';
import {
  DatabaseBackup,
  Download,
  RotateCcw,
  Plus,
  Upload,
  X,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../utils';

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export default function BackupModal({ open, onClose, onRestored, notify, askConfirm }) {
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  async function loadBackups() {
    const res = await api('/api/backups');
    setBackups(res.backups || []);
  }

  useEffect(() => {
    if (open) {
      setMessage('');
      loadBackups();
    }
  }, [open]);

  if (!open) return null;

  async function handleCreateSnapshot() {
    setLoading(true);
    try {
      const res = await api('/api/backups/snapshot', { method: 'POST' });
      setBackups(res.backups || []);
      setMessage(`Ponto de backup criado: ${res.filename}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleRestoreSnapshot(filename) {
    const ok = await askConfirm?.({
      title: 'Restaurar backup',
      message: `Restaurar o backup "${filename}"?\n\nPor segurança, o sistema salvará automaticamente um backup do estado atual antes de restaurar.`,
      confirmLabel: 'Restaurar agora',
      danger: true,
    });
    if (!ok) return;
    setLoading(true);
    try {
      const res = await api('/api/backups/restore', {
        method: 'POST',
        body: JSON.stringify({ filename }),
      });
      setBackups(res.backups || []);
      setMessage(res.message);
      notify?.(res.message);
      if (onRestored) onRestored();
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleFileRestore(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const ok = await askConfirm?.({
      title: 'Restaurar de arquivo',
      message: `Restaurar a partir do arquivo "${file.name}"?\n\nO sistema salvará um backup automático do estado atual antes de substituir os dados.`,
      confirmLabel: 'Restaurar arquivo',
      danger: true,
    });
    if (!ok) {
      e.target.value = '';
      return;
    }
    setLoading(true);
    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      const res = await api('/api/backups/restore', {
        method: 'POST',
        body: JSON.stringify({ payload }),
      });
      setBackups(res.backups || []);
      setMessage(res.message);
      notify?.(res.message);
      if (onRestored) onRestored();
    } catch (err) {
      notify?.('Erro ao restaurar arquivo: ' + err.message, 'error');
    } finally {
      e.target.value = '';
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal" style={{ maxWidth: 700 }}>
        <div className="modal-header">
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.15rem' }}>
            <DatabaseBackup size={20} color="var(--brand-red)" />
            Backup Inteligente
          </h2>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            background: 'var(--surface-alt)',
            border: '1px solid var(--border)',
            borderRadius: 10,
            padding: '0.85rem 1rem',
            marginBottom: '1rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.7rem',
            fontSize: '0.88rem',
          }}
        >
          <ShieldCheck size={22} color="var(--success)" style={{ flexShrink: 0 }} />
          <div>
            <strong>Proteção Automática Ativa:</strong> Todo dia ao abrir o sistema, um backup
            automático é salvo na pasta <code>data/backups</code> (mantendo os últimos 10 dias).
            Antes de qualquer restauração, o sistema também cria um ponto de segurança.
          </div>
        </div>

        {message && (
          <div
            style={{
              background: 'var(--success-bg)',
              color: 'var(--success)',
              padding: '0.65rem 0.9rem',
              borderRadius: 8,
              marginBottom: '1rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              fontWeight: 600,
              fontSize: '0.9rem',
            }}
          >
            <CheckCircle2 size={16} />
            {message}
          </div>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '1rem' }}>
          <button
            className="btn btn-primary btn-sm"
            onClick={handleCreateSnapshot}
            disabled={loading}
          >
            <Plus size={15} /> Criar Ponto Agora
          </button>
          <a className="btn btn-accent btn-sm" href="/api/export/backup">
            <Download size={15} /> Baixar Cópia (Pendrive / Nuvem)
          </a>
          <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
            <Upload size={15} /> Restaurar de Arquivo (.json)
            <input
              type="file"
              accept=".json"
              style={{ display: 'none' }}
              onChange={handleFileRestore}
              disabled={loading}
            />
          </label>
        </div>

        <div className="table-wrap" style={{ maxHeight: 300, overflowY: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Arquivo</th>
                <th>Tipo</th>
                <th>Tamanho</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {backups.map((b) => (
                <tr key={b.filename}>
                  <td style={{ fontSize: '0.84rem' }}>
                    <strong>{b.filename}</strong>
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        b.kind === 'Automático'
                          ? 'badge-ok'
                          : b.kind === 'Pré-Restauração'
                          ? 'badge-warn'
                          : 'badge-neutral'
                      }`}
                    >
                      {b.kind}
                    </span>
                  </td>
                  <td style={{ fontSize: '0.84rem' }}>{formatBytes(b.sizeBytes)}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <a
                        className="btn btn-secondary btn-sm"
                        href={`/api/backups/download/${encodeURIComponent(b.filename)}`}
                        title="Baixar arquivo"
                      >
                        <Download size={14} />
                      </a>
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={() => handleRestoreSnapshot(b.filename)}
                        disabled={loading}
                        title="Restaurar este ponto"
                      >
                        <RotateCcw size={14} /> Restaurar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {backups.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    Nenhum backup encontrado ainda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

