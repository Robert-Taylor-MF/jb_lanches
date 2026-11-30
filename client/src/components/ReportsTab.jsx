import { useEffect, useState } from 'react';
import { Award, Users, Flame, Download } from 'lucide-react';
import { api, formatBRL, getMonthRange, getTodayStr } from '../utils';

export default function ReportsTab() {
  const [range, setRange] = useState(getMonthRange);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  async function loadReports() {
    setLoading(true);
    try {
      const res = await api(`/api/reports/overview?from=${range.from}&to=${range.to}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReports();
  }, [range.from, range.to]);

  function setQuickRange(type) {
    const today = getTodayStr();
    if (type === 'today') setRange({ from: today, to: today });
    else setRange(getMonthRange());
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Relatórios de Vendas &amp; Fidelidade</h1>
          <p className="page-subtitle">
            Descubra os combos que mais vendem, os clientes mais fiéis e exporte planilhas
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

      {/* Exportações rápidas */}
      <div
        className="card"
        style={{
          marginBottom: '1.25rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
        }}
      >
        <strong>Exportar Planilhas (Excel / CSV):</strong>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <a
            className="btn btn-secondary btn-sm"
            href={`/api/export/sales?from=${range.from}&to=${range.to}`}
          >
            <Download size={15} /> Vendas do Período
          </a>
          <a
            className="btn btn-secondary btn-sm"
            href={`/api/export/expenses?from=${range.from}&to=${range.to}`}
          >
            <Download size={15} /> Gastos do Período
          </a>
          <a className="btn btn-secondary btn-sm" href="/api/export/materials">
            <Download size={15} /> Estoque Atual
          </a>
        </div>
      </div>

      {loading && !data ? (
        <div className="card">Gerando relatórios...</div>
      ) : (
        data && (
          <>
            {data.salesByPlatform && data.salesByPlatform.length > 0 && (
              <div className="kpi-grid" style={{ marginBottom: '1.25rem' }}>
                {data.salesByPlatform.map((pl) => (
                  <div key={pl.platform} className="kpi-card highlight-orange">
                    <div className="kpi-label">Canal: {pl.platform}</div>
                    <div className="kpi-value">{formatBRL(pl.revenue)}</div>
                    <div className="kpi-hint">{pl.count} pedido(s) no período</div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid-2">
              {/* Combos mais vendidos */}
              <div className="card">
                <div className="card-title">
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <Flame size={18} color="var(--brand-orange)" /> Combos Mais Vendidos
                  </span>
                </div>
                {data.topCombos.length === 0 ? (
                  <p className="page-subtitle">Nenhum combo vendido neste período.</p>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Combo</th>
                          <th>Qtd.</th>
                          <th>Faturado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.topCombos.map((c, idx) => (
                          <tr key={c.product_name}>
                            <td>
                              <strong>{idx + 1}º</strong>
                            </td>
                            <td>{c.product_name}</td>
                            <td>
                              <span className="badge badge-ok">{c.qty} un</span>
                            </td>
                            <td>
                              <strong>{formatBRL(c.revenue)}</strong>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Clientes mais fiéis */}
              <div className="card">
                <div className="card-title">
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <Users size={18} color="var(--brand-red)" /> Clientes Mais Fiéis
                  </span>
                </div>
                {data.loyalCustomers.length === 0 ? (
                  <p className="page-subtitle">
                    Informe o nome do cliente no PDV ao fechar a venda para montar este ranking.
                  </p>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Cliente</th>
                          <th>Pedidos</th>
                          <th>Total Gasto</th>
                          <th>Favorito</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.loyalCustomers.map((cl, idx) => (
                          <tr key={cl.customer_name}>
                            <td>
                              <strong>{idx + 1}º</strong>
                            </td>
                            <td>
                              <strong>{cl.customer_name}</strong>
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                Ticket médio: {formatBRL(cl.avg_ticket)}
                              </div>
                            </td>
                            <td>
                              <span className="badge badge-warn">{cl.orders_count}x</span>
                            </td>
                            <td>
                              <strong>{formatBRL(cl.total_spent)}</strong>
                            </td>
                            <td style={{ fontSize: '0.82rem' }}>{cl.favorite_item}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Ranking Geral de Produtos */}
            <div className="card">
              <div className="card-title">
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Award size={18} color="var(--brand-orange)" /> Ranking Geral de Produtos
                </span>
              </div>
              {data.topProducts.length === 0 ? (
                <p className="page-subtitle">Nenhuma venda registrada neste período.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Posição</th>
                        <th>Produto</th>
                        <th>Categoria</th>
                        <th>Qtd. Vendida</th>
                        <th>Faturado</th>
                        <th>Lucro Bruto Est.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.topProducts.map((p, idx) => (
                        <tr key={p.product_name}>
                          <td>
                            <strong>{idx + 1}º</strong>
                          </td>
                          <td>
                            <strong>{p.product_name}</strong>
                          </td>
                          <td>
                            <span className="badge badge-neutral">{p.category}</span>
                          </td>
                          <td>{p.qty} un</td>
                          <td>{formatBRL(p.revenue)}</td>
                          <td style={{ color: 'var(--success)', fontWeight: 700 }}>
                            {formatBRL(p.revenue - p.cost)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )
      )}
    </div>
  );
}

