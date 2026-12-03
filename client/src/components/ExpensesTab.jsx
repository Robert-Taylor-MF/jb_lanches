import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Download, X, Receipt, Search } from 'lucide-react';
import { api, formatBRL, getMonthRange, getTodayStr } from '../utils';

const EXPENSE_CATEGORIES = [
  'Aluguel',
  'Energia (Luz)',
  'Diárias / Mão de Obra',
  'Mensalidade / Sistemas',
  'Gás / Água',
  'Compra de Materiais',
  'Marketing / Embalagens',
  'Manutenção / Outros',
];

const EXPENSE_TYPES = ['Fixo', 'Diária/Mensalidade', 'Variável'];

export default function ExpensesTab({ notify, askConfirm }) {
  const [range, setRange] = useState(getMonthRange);
  const [expenses, setExpenses] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState({
    description: '',
    category: 'Aluguel',
    expense_type: 'Fixo',
    amount: '',
    expense_date: getTodayStr(),
    paid: true,
    note: '',
  });

  async function loadExpenses() {
    const data = await api(`/api/expenses?from=${range.from}&to=${range.to}`);
    setExpenses(data);
  }

  useEffect(() => {
    loadExpenses();
  }, [range.from, range.to]);

  function openNew() {
    setEditingId(null);
    setForm({
      description: '',
      category: 'Aluguel',
      expense_type: 'Fixo',
      amount: '',
      expense_date: getTodayStr(),
      paid: true,
      note: '',
    });
    setModalOpen(true);
  }

  function openEdit(exp) {
    setEditingId(exp.id);
    setForm({
      description: exp.description,
      category: exp.category,
      expense_type: exp.expense_type,
      amount: String(exp.amount),
      expense_date: exp.expense_date,
      paid: Boolean(exp.paid),
      note: exp.note || '',
    });
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    const payload = {
      ...form,
      amount: Number(form.amount),
      paid: form.paid ? 1 : 0,
    };
    if (editingId) {
      await api(`/api/expenses/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await api('/api/expenses', { method: 'POST', body: JSON.stringify(payload) });
    }
    setModalOpen(false);
    notify?.(editingId ? 'Gasto atualizado!' : 'Gasto registrado!');
    await loadExpenses();
  }

  async function handleDelete(exp) {
    const ok = await askConfirm?.({
      title: 'Remover gasto',
      message: `Deseja remover o gasto "${exp.description}"?`,
      confirmLabel: 'Remover',
      danger: true,
    });
    if (!ok) return;
    await api(`/api/expenses/${exp.id}`, { method: 'DELETE' });
    notify?.('Gasto removido.');
    await loadExpenses();
  }

  const filteredExpenses = expenses.filter((e) => {
    const matchSearch =
      e.description.toLowerCase().includes(search.toLowerCase()) ||
      e.category.toLowerCase().includes(search.toLowerCase());
    if (!matchSearch) return false;
    if (statusFilter === 'paid') return Boolean(e.paid);
    if (statusFilter === 'pending') return !e.paid;
    return true;
  });

  const totalPeriod = filteredExpenses.reduce((acc, e) => acc + e.amount, 0);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Gastos da Loja & Custos Fixos</h1>
          <p className="page-subtitle">
            Controle aluguel, energia (luz), diárias, mensalidades, gás, compras e qualquer despesa da loja.
          </p>
        </div>

        <div className="header-actions">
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
          <a
            className="btn btn-secondary btn-sm"
            href={`/api/export/expenses?from=${range.from}&to=${range.to}`}
          >
            <Download size={16} /> Exportar Gastos (CSV)
          </a>
          <button className="btn btn-primary" onClick={openNew}>
            <Plus size={18} /> Novo Gasto
          </button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card highlight-red">
          <div className="kpi-label">Total de Gastos no Período</div>
          <div className="kpi-value negative">{formatBRL(totalPeriod)}</div>
          <div className="kpi-hint">{filteredExpenses.length} lançamento(s)</div>
        </div>
      </div>

      <div
        className="card"
        style={{
          marginBottom: '1rem',
          padding: '0.75rem 1rem',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.65rem',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ position: 'relative', flex: '1 1 220px' }}>
          <Search
            size={15}
            style={{ position: 'absolute', left: 10, top: 12, color: 'var(--text-muted)' }}
          />
          <input
            className="input"
            style={{ paddingLeft: '2rem' }}
            placeholder="Buscar gasto ou categoria..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          <button
            className={`btn btn-sm ${statusFilter === 'all' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setStatusFilter('all')}
          >
            Todos
          </button>
          <button
            className={`btn btn-sm ${statusFilter === 'paid' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setStatusFilter('paid')}
          >
            Pagos
          </button>
          <button
            className={`btn btn-sm ${statusFilter === 'pending' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setStatusFilter('pending')}
          >
            Pendentes
          </button>
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Data</th>
                <th>Descrição</th>
                <th>Categoria</th>
                <th>Tipo</th>
                <th>Valor</th>
                <th>Status</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {filteredExpenses.map((exp) => (
                <tr key={exp.id}>
                  <td>{exp.expense_date}</td>
                  <td>
                    <strong>{exp.description}</strong>
                    {exp.note && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {exp.note}
                      </div>
                    )}
                  </td>
                  <td>
                    <span className="badge badge-neutral">{exp.category}</span>
                  </td>
                  <td>{exp.expense_type}</td>
                  <td style={{ fontWeight: 700, color: 'var(--danger)' }}>
                    {formatBRL(exp.amount)}
                  </td>
                  <td>
                    <span className={`badge ${exp.paid ? 'badge-ok' : 'badge-warn'}`}>
                      {exp.paid ? 'Pago' : 'Pendente'}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <button className="btn btn-secondary btn-sm" onClick={() => openEdit(exp)}>
                        <Pencil size={14} />
                      </button>
                      <button className="btn btn-danger btn-sm" onClick={() => handleDelete(exp)}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredExpenses.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    Nenhum gasto encontrado neste filtro.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="modal-backdrop">
          <form className="modal" onSubmit={handleSave}>
            <div className="modal-header">
              <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.15rem' }}>
                <Receipt size={18} />
                {editingId ? 'Editar Gasto' : 'Lançar Gasto da Loja'}
              </h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="form-grid" style={{ marginBottom: '1rem' }}>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label>Descrição</label>
                <input
                  required
                  className="input"
                  placeholder="Ex: Aluguel do ponto, Conta de Luz, Diária Chapeiro..."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Categoria</label>
                <select
                  className="input"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Tipo de Custo</label>
                <select
                  className="input"
                  value={form.expense_type}
                  onChange={(e) => setForm({ ...form, expense_type: e.target.value })}
                >
                  {EXPENSE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Valor (R$)</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  min="0.01"
                  className="input"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Data</label>
                <input
                  required
                  type="date"
                  className="input"
                  value={form.expense_date}
                  onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
                />
              </div>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label>Observação (opcional)</label>
                <input
                  className="input"
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                />
              </div>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={form.paid}
                  onChange={(e) => setForm({ ...form, paid: e.target.checked })}
                />
                Já foi pago
              </label>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary">
                Salvar Gasto
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

