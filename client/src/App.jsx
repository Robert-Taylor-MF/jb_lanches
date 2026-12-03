import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  UtensilsCrossed,
  Package,
  Receipt,
  BarChart3,
  DatabaseBackup,
  PanelLeftClose,
  PanelLeftOpen,
  Smartphone,
  Copy,
  Check,
  X,
} from 'lucide-react';
import { api } from './utils';
import DashboardTab from './components/DashboardTab';
import PdvTab from './components/PdvTab';
import ProductsTab from './components/ProductsTab';
import MaterialsTab from './components/MaterialsTab';
import ExpensesTab from './components/ExpensesTab';
import ReportsTab from './components/ReportsTab';
import BackupModal from './components/BackupModal';
import { ToastContainer, ConfirmDialog } from './components/UiFeedback';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Resumo & Lucro', shortLabel: 'Resumo', icon: LayoutDashboard },
  { id: 'pdv', label: 'Vendas (PDV)', shortLabel: 'Vender', icon: ShoppingCart },
  { id: 'reports', label: 'Relatórios', shortLabel: 'Relat.', icon: BarChart3 },
  { id: 'products', label: 'Produtos & Ficha', shortLabel: 'Cardápio', icon: UtensilsCrossed },
  { id: 'materials', label: 'Materiais & Estoque', shortLabel: 'Estoque', icon: Package },
  { id: 'expenses', label: 'Gastos da Loja', shortLabel: 'Gastos', icon: Receipt },
];

export default function App() {
  const [tab, setTab] = useState('dashboard');
  const [lowStockCount, setLowStockCount] = useState(0);
  const [backupOpen, setBackupOpen] = useState(false);
  const [networkOpen, setNetworkOpen] = useState(false);
  const [networkUrls, setNetworkUrls] = useState([]);
  const [copiedUrl, setCopiedUrl] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [toasts, setToasts] = useState([]);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const confirmResolveRef = useRef(null);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    return localStorage.getItem('jb_sidebar_collapsed') === 'true';
  });
  const [sidebarHovered, setSidebarHovered] = useState(false);

  const isVisuallyCollapsed = sidebarCollapsed && !sidebarHovered;

  const notify = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const askConfirm = useCallback((options) => {
    return new Promise((resolve) => {
      confirmResolveRef.current = resolve;
      setConfirmDialog(options);
    });
  }, []);

  function handleConfirmClose(result) {
    setConfirmDialog(null);
    if (confirmResolveRef.current) {
      confirmResolveRef.current(result);
      confirmResolveRef.current = null;
    }
  }

  function toggleSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('jb_sidebar_collapsed', String(next));
      if (next) setSidebarHovered(false);
      return next;
    });
  }

  async function refreshLowStock() {
    try {
      const mats = await api('/api/materials');
      setLowStockCount(mats.filter((m) => m.is_low_stock).length);
    } catch {
      // ignore on initial boot
    }
  }

  async function openNetworkModal() {
    setNetworkOpen(true);
    try {
      const info = await api('/api/network-info');
      setNetworkUrls(info.urls || []);
    } catch {
      setNetworkUrls([]);
    }
  }

  function copyLink(url) {
    navigator.clipboard?.writeText(url);
    setCopiedUrl(url);
    notify('Link copiado!');
    setTimeout(() => setCopiedUrl(''), 2000);
  }

  useEffect(() => {
    refreshLowStock();
  }, [refreshKey]);

  function handleRestored() {
    setRefreshKey((k) => k + 1);
  }

  return (
    <div className="app-layout">
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
      <ConfirmDialog dialog={confirmDialog} onClose={handleConfirmClose} />

      {/* Topbar Mobile */}
      <header className="mobile-topbar">
        <div className="brand-info">
          <img src="/logo.jpg" alt="JB Combos & Lanches" className="brand-logo" />
          <div>
            <div className="brand-title">JB Lanches</div>
            <div className="brand-subtitle">Gestão de Estoque e Finanças</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.45rem' }}>
          <button
            type="button"
            className="sidebar-toggle-btn"
            onClick={openNetworkModal}
            title="Acessar pelo Celular"
          >
            <Smartphone size={16} />
          </button>
          <button
            type="button"
            className="sidebar-toggle-btn"
            onClick={() => setBackupOpen(true)}
            title="Backup Inteligente"
          >
            <DatabaseBackup size={16} />
          </button>
        </div>
      </header>

      {/* Sidebar Desktop / Tablet */}
      <aside
        className={`sidebar ${isVisuallyCollapsed ? 'collapsed' : ''}`}
        onMouseEnter={() => {
          if (sidebarCollapsed) setSidebarHovered(true);
        }}
        onMouseLeave={() => {
          if (sidebarCollapsed) setSidebarHovered(false);
        }}
      >
        <div className="brand-box">
          <div className="brand-info">
            <img src="/logo.jpg" alt="JB Combos & Lanches" className="brand-logo" />
            <div className="brand-text">
              <div className="brand-title">JB Lanches</div>
              <div className="brand-subtitle">Gestão de Estoque e Finanças</div>
            </div>
          </div>
          <button
            type="button"
            className="sidebar-toggle-btn"
            onClick={toggleSidebar}
            title={sidebarCollapsed ? 'Fixar menu expandido' : 'Recolher menu'}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>

        <nav className="nav-list">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={`nav-btn ${tab === item.id ? 'active' : ''}`}
                onClick={() => setTab(item.id)}
                title={item.label}
              >
                <Icon size={18} />
                <span className="nav-label">{item.label}</span>
                {item.id === 'materials' && lowStockCount > 0 && (
                  <span className="nav-badge">{lowStockCount}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            className="sidebar-footer-btn"
            onClick={openNetworkModal}
            title="Acessar pelo Celular (Wi-Fi)"
          >
            <Smartphone size={16} />
            <span className="footer-label">Acesso Celular (Wi-Fi)</span>
          </button>
          <button
            className="sidebar-footer-btn"
            onClick={() => setBackupOpen(true)}
            title="Backup Inteligente"
          >
            <DatabaseBackup size={16} />
            <span className="footer-label">Backup Inteligente</span>
          </button>
        </div>
      </aside>

      <main className="main-content" key={refreshKey}>
        {tab === 'dashboard' && <DashboardTab onNavigate={setTab} />}
        {tab === 'pdv' && (
          <PdvTab onStockChanged={refreshLowStock} notify={notify} askConfirm={askConfirm} />
        )}
        {tab === 'reports' && <ReportsTab />}
        {tab === 'products' && <ProductsTab notify={notify} askConfirm={askConfirm} />}
        {tab === 'materials' && (
          <MaterialsTab onStockChanged={refreshLowStock} notify={notify} askConfirm={askConfirm} />
        )}
        {tab === 'expenses' && <ExpensesTab notify={notify} askConfirm={askConfirm} />}
      </main>

      {/* Bottom Navigation Bar Mobile */}
      <nav className="mobile-bottom-nav">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              className={`mobile-nav-btn ${tab === item.id ? 'active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              <div style={{ position: 'relative', display: 'inline-flex' }}>
                <Icon size={19} />
                {item.id === 'materials' && lowStockCount > 0 && (
                  <span className="mobile-nav-badge">{lowStockCount}</span>
                )}
              </div>
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      <BackupModal
        open={backupOpen}
        onClose={() => setBackupOpen(false)}
        onRestored={handleRestored}
        notify={notify}
        askConfirm={askConfirm}
      />

      {/* Modal Acesso pelo Celular na mesma rede Wi-Fi */}
      {networkOpen && (
        <div className="modal-backdrop">
          <div className="modal" style={{ maxWidth: 500 }}>
            <div className="modal-header">
              <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.15rem' }}>
                <Smartphone size={20} color="var(--brand-red)" />
                Usar pelo Celular (Mesmo Wi-Fi)
              </h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setNetworkOpen(false)}
              >
                <X size={16} />
              </button>
            </div>
            <p className="page-subtitle" style={{ marginBottom: '1rem' }}>
              Com o notebook ligado rodando o sistema, conecte o celular no{' '}
              <strong>mesmo Wi-Fi</strong> e abra um dos endereços abaixo no navegador do celular:
            </p>

            {networkUrls.length === 0 ? (
              <div className="card" style={{ background: 'var(--surface-alt)' }}>
                Nenhum endereço de rede local encontrado (verifique se está conectado ao Wi-Fi).
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginBottom: '1rem' }}>
                {networkUrls.map((url) => (
                  <div
                    key={url}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      padding: '0.7rem 0.85rem',
                      background: 'var(--surface-alt)',
                      border: '1px solid var(--border)',
                      borderRadius: 10,
                    }}
                  >
                    <strong style={{ fontSize: '0.98rem', wordBreak: 'break-all' }}>{url}</strong>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => copyLink(url)}
                    >
                      {copiedUrl === url ? <Check size={14} /> : <Copy size={14} />}
                      {copiedUrl === url ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                ))}
              </div>
            )}

            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              <strong>Dica:</strong> Se o celular não carregar na primeira tentativa, permita o{' '}
              <em>Node.js</em> no Firewall do Windows (Rede Privada) quando o Windows perguntar.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
