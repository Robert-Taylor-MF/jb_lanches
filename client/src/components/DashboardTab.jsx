import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  ShoppingBag,
  Package,
  Utensils,
} from 'lucide-react';
import { api, formatBRL, getMonthRange, getTodayStr } from '../utils';

export default function DashboardTab({ onNavigate }) {
  const [range, setRange] = useState(getMonthRange);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  async function loadDashboard() {
    setLoading(true);
    try {
      const res = await api(`/api/dashboard?from=${range.from}&to=${range.to}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, [range.from, range.to]);

  function setQuickRange(type) {
    const today = getTodayStr();
    if (type === 'today') {
      setRange({ from: today, to: today });
    } else if (type === 'month') {
      setRange(getMonthRange());
    }
  }

  if (loading && !data) {
    return <div className="card">Carregando resumo...</div>;
  }
  if (!data) return null;

  const maxExpenseCat = Math.max(...(data.expensesByCategory.map((c) => c.total) || [1]), 1);
  const maxPayment = Math.max(...(data.salesByPayment.map((p) => p.total) || [1]), 1);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Resumo do Negócio</h1>
          <p className="page-subtitle">
            Quanto entrou, quanto custou e quanto sobrou no seu bolso neste período
          </p>
        </div>

        <div className="header-actions">
          <button className="btn btn-secondary btn-sm" onClick={() => setQuickRange('today')}>
            Hoje
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => setQuickRange('month')}>
            Este Mês
          </button>
          <input
            type="date"
            className="input"
            style={{ width: 'auto' }}
            value={range.from}
            onChange={(e) => setRange({ ...range, from: e.target.value })}
          />
          <span>até</span>
          <input
            type="date"
            className="input"
            style={{ width: 'auto' }}
            value={range.to}
            onChange={(e) => setRange({ ...range, to: e.target.value })}
          />
        </div>
      </div>

      {/* 4 KPIs Minimalistas e Fáceis de Entender */}
      <div className="kpi-grid">
        <div className="kpi-card highlight-orange">
          <div className="kpi-label">
            <span>Entrou (Vendas)</span>
            <ShoppingBag size={16} />
          </div>
          <div className="kpi-value">{formatBRL(data.netRevenue)}</div>
          <div className="kpi-hint">
            {data.salesCount} pedido(s)
            {data.totalDiscounts > 0 ? ` • ${formatBRL(data.totalDiscounts)} em descontos` : ''}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Custo dos Ingredientes</span>
            <Utensils size={16} />
          </div>
          <div className="kpi-value">{formatBRL(data.totalCmv)}</div>
          <div className="kpi-hint">Gasto com insumos dos lanches vendidos</div>
        </div>

        <div className="kpi-card highlight-red">
          <div className="kpi-label">
            <span>Gastos da Loja</span>
            <TrendingDown size={16} />
          </div>
          <div className="kpi-value negative">{formatBRL(data.operationalExpenses)}</div>
          <div className="kpi-hint">
            Aluguel, luz, diárias e contas
            {data.stockPurchases > 0 ? ` • +${formatBRL(data.stockPurchases)} reposição` : ''}
          </div>
        </div>

        <div className={`kpi-card ${data.netProfit >= 0 ? 'highlight-green' : 'highlight-red'}`}>
          <div className="kpi-label">
            <span>Seu Lucro Líquido</span>
            <TrendingUp size={16} />
          </div>
          <div className={`kpi-value ${data.netProfit >= 0 ? 'positive' : 'negative'}`}>
            {formatBRL(data.netProfit)}
          </div>
          <div className="kpi-hint">
            Margem de lucro: <strong>{data.profitMarginPercent}%</strong>
          </div>
        </div>
      </div>

      {/* Alerta de Estoque Baixo */}
      {data.lowStockMaterials.length > 0 && (
        <div
          className="card"
          style={{
            marginBottom: '1.25rem',
            borderColor: '#fca5a5',
            background: '#fff5f5',
          }}
        >
          <div className="card-title" style={{ color: 'var(--danger)' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <AlertTriangle size={20} />
              Atenção: {data.lowStockMaterials.length}{' '}
              {data.lowStockMaterials.length === 1 ? 'material acabando' : 'materiais acabando'}
            </span>
            <button className="btn btn-danger btn-sm" onClick={() => onNavigate('materials')}>
              Ver Estoque
            </button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {data.lowStockMaterials.map((m) => (
              <span key={m.id} className="badge badge-low">
                {m.name}: {m.stock_qty} {m.unit} (mín: {m.min_stock})
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Visão rápida de Gastos e Pagamentos */}
      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span>Para onde foi o dinheiro (Gastos)</span>
            <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('expenses')}>
              Lançar Gasto
            </button>
          </div>
          {data.expensesByCategory.length === 0 ? (
            <p className="page-subtitle">Nenhum gasto lançado neste período.</p>
          ) : (
            data.expensesByCategory.map((c) => (
              <div key={c.category} className="bar-row">
                <div className="bar-label">
                  <span>{c.category}</span>
                  <span>{formatBRL(c.total)}</span>
                </div>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{
                      width: `${Math.max(4, (c.total / maxExpenseCat) * 100)}%`,
                      background: 'var(--brand-red)',
                    }}
                  />
                </div>
              </div>
            ))
          )}
        </div>

        <div className="card">
          <div className="card-title">
            <span>Como os clientes pagaram</span>
            <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('pdv')}>
              Nova Venda
            </button>
          </div>
          {data.salesByPayment.length === 0 ? (
            <p className="page-subtitle">Nenhuma venda registrada neste período.</p>
          ) : (
            data.salesByPayment.map((p) => (
              <div key={p.payment_method} className="bar-row">
                <div className="bar-label">
                  <span>
                    {p.payment_method} ({p.count}x)
                  </span>
                  <span>{formatBRL(p.total)}</span>
                </div>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{
                      width: `${Math.max(4, (p.total / maxPayment) * 100)}%`,
                      background: 'var(--brand-orange)',
                    }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Rodapé discreto de patrimônio em estoque */}
      <div
        className="card"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          background: 'var(--surface-alt)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <Package size={18} color="var(--brand-orange)" />
          <span>
            Valor estimado em materiais no estoque agora:{' '}
            <strong>{formatBRL(data.totalInventoryValue)}</strong>
          </span>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('reports')}>
          Ver Relatórios de Combos &amp; Clientes
        </button>
      </div>
    </div>
  );
}
