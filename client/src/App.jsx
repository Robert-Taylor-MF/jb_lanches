import { useEffect, useState } from 'react';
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
} from 'lucide-react';
import { api } from './utils';
import DashboardTab from './components/DashboardTab';
import PdvTab from './components/PdvTab';
import ProductsTab from './components/ProductsTab';
import MaterialsTab from './components/MaterialsTab';
import ExpensesTab from './components/ExpensesTab';
import ReportsTab from './components/ReportsTab';
import BackupModal from './components/BackupModal';

export default function App() {
  const [tab, setTab] = useState('dashboard');
  const [lowStockCount, setLowStockCount] = useState(0);
  const [backupOpen, setBackupOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    return localStorage.getItem('jb_sidebar_collapsed') === 'true';
  });
  const [sidebarHovered, setSidebarHovered] = useState(false);

  const isVisuallyCollapsed = sidebarCollapsed && !sidebarHovered;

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

  useEffect(() => {
    refreshLowStock();
  }, [refreshKey]);

  function handleRestored() {
    setRefreshKey((k) => k + 1);
  }

  return (
    <div className="app-layout">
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
          <button
            className={`nav-btn ${tab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setTab('dashboard')}
            title="Resumo & Lucro"
          >
            <LayoutDashboard size={18} />
            <span className="nav-label">Resumo &amp; Lucro</span>
          </button>

          <button
            className={`nav-btn ${tab === 'pdv' ? 'active' : ''}`}
            onClick={() => setTab('pdv')}
            title="Vendas (PDV)"
          >
            <ShoppingCart size={18} />
            <span className="nav-label">Vendas (PDV)</span>
          </button>

          <button
            className={`nav-btn ${tab === 'reports' ? 'active' : ''}`}
            onClick={() => setTab('reports')}
            title="Relatórios"
          >
            <BarChart3 size={18} />
            <span className="nav-label">Relatórios</span>
          </button>

          <button
            className={`nav-btn ${tab === 'products' ? 'active' : ''}`}
            onClick={() => setTab('products')}
            title="Produtos & Ficha"
          >
            <UtensilsCrossed size={18} />
            <span className="nav-label">Produtos &amp; Ficha</span>
          </button>

          <button
            className={`nav-btn ${tab === 'materials' ? 'active' : ''}`}
            onClick={() => setTab('materials')}
            title="Materiais & Estoque"
          >
            <Package size={18} />
            <span className="nav-label">Materiais &amp; Estoque</span>
            {lowStockCount > 0 && <span className="nav-badge">{lowStockCount}</span>}
          </button>

          <button
            className={`nav-btn ${tab === 'expenses' ? 'active' : ''}`}
            onClick={() => setTab('expenses')}
            title="Gastos da Loja"
          >
            <Receipt size={18} />
            <span className="nav-label">Gastos da Loja</span>
          </button>
        </nav>

        <div className="sidebar-footer">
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
        {tab === 'pdv' && <PdvTab onStockChanged={refreshLowStock} />}
        {tab === 'reports' && <ReportsTab />}
        {tab === 'products' && <ProductsTab />}
        {tab === 'materials' && <MaterialsTab onStockChanged={refreshLowStock} />}
        {tab === 'expenses' && <ExpensesTab />}
      </main>

      <BackupModal
        open={backupOpen}
        onClose={() => setBackupOpen(false)}
        onRestored={handleRestored}
      />
    </div>
  );
}
