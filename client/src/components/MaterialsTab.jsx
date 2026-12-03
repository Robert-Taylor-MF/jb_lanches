import { useEffect, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  ArrowUpCircle,
  ArrowDownCircle,
  Download,
  X,
  Package,
  Search,
} from 'lucide-react';
import { api, formatBRL } from '../utils';

const MATERIAL_CATEGORIES = ['Insumo', 'Embalagem', 'Bebida', 'Molho', 'Limpeza', 'Outro'];
const UNITS = ['un', 'kg', 'g', 'L', 'ml', 'pct', 'porção', 'fatia'];

export default function MaterialsTab({ onStockChanged, notify, askConfirm }) {
  const [materials, setMaterials] = useState([]);
  const [movements, setMovements] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [moveModal, setMoveModal] = useState(null); // { material, type }
  const [editingId, setEditingId] = useState(null);
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [search, setSearch] = useState('');

  const [form, setForm] = useState({
    name: '',
    category: 'Insumo',
    unit: 'un',
    stock_qty: '0',
    min_stock: '5',
    unit_cost: '0',
  });

  const [moveForm, setMoveForm] = useState({
    quantity: '',
    unit_cost: '',
    note: '',
    register_expense: true,
  });

  async function loadAll() {
    const [mats, movs] = await Promise.all([
      api('/api/materials'),
      api('/api/stock-movements'),
    ]);
    setMaterials(mats);
    setMovements(movs);
    if (onStockChanged) onStockChanged();
  }

  useEffect(() => {
    loadAll();
  }, []);

  function openNew() {
    setEditingId(null);
    setForm({
      name: '',
      category: 'Insumo',
      unit: 'un',
      stock_qty: '0',
      min_stock: '5',
      unit_cost: '0',
    });
    setModalOpen(true);
  }

  function openEdit(m) {
    setEditingId(m.id);
    setForm({
      name: m.name,
      category: m.category,
      unit: m.unit,
      stock_qty: String(m.stock_qty),
      min_stock: String(m.min_stock),
      unit_cost: String(m.unit_cost),
    });
    setModalOpen(true);
  }

  function openMove(material, type) {
    setMoveModal({ material, type });
    setMoveForm({
      quantity: '',
      unit_cost: String(material.unit_cost),
      note: '',
      register_expense: type === 'entrada',
    });
  }

  async function handleSave(e) {
    e.preventDefault();
    const payload = {
      name: form.name,
      category: form.category,
      unit: form.unit,
      stock_qty: Number(form.stock_qty) || 0,
      min_stock: Number(form.min_stock) || 0,
      unit_cost: Number(form.unit_cost) || 0,
    };
    if (editingId) {
      await api(`/api/materials/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await api('/api/materials', { method: 'POST', body: JSON.stringify(payload) });
    }
    setModalOpen(false);
    notify?.(editingId ? 'Material atualizado!' : 'Material cadastrado!');
    await loadAll();
  }

  async function handleMoveSubmit(e) {
    e.preventDefault();
    await api(`/api/materials/${moveModal.material.id}/movement`, {
      method: 'POST',
      body: JSON.stringify({
        type: moveModal.type,
        quantity: Number(moveForm.quantity),
        unit_cost: moveForm.unit_cost !== '' ? Number(moveForm.unit_cost) : undefined,
        note: moveForm.note,
        register_expense: moveForm.register_expense,
      }),
    });
    setMoveModal(null);
    notify?.('Movimentação de estoque registrada!');
    await loadAll();
  }

  async function handleDelete(m) {
    const ok = await askConfirm?.({
      title: 'Excluir material',
      message: `Tem certeza que deseja excluir "${m.name}" do estoque?`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!ok) return;
    await api(`/api/materials/${m.id}`, { method: 'DELETE' });
    notify?.('Material removido.');
    await loadAll();
  }

  const filteredMaterials = materials.filter((m) => {
    if (onlyLowStock && !m.is_low_stock) return false;
    return m.name.toLowerCase().includes(search.toLowerCase());
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Materiais & Controle de Estoque</h1>
          <p className="page-subtitle">
            Gerencie insumos, embalagens e bebidas. Itens abaixo do mínimo ficam destacados em vermelho.
          </p>
        </div>
        <div className="header-actions">
          <div style={{ position: 'relative' }}>
            <Search
              size={15}
              style={{ position: 'absolute', left: 10, top: 12, color: 'var(--text-muted)' }}
            />
            <input
              className="input"
              style={{ paddingLeft: '2rem', width: 190 }}
              placeholder="Buscar material..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button
            className={`btn btn-sm ${onlyLowStock ? 'btn-danger' : 'btn-secondary'}`}
            onClick={() => setOnlyLowStock(!onlyLowStock)}
          >
            {onlyLowStock ? 'Mostrando: Estoque Baixo' : 'Filtrar: Estoque Baixo'}
          </button>
          <a className="btn btn-secondary btn-sm" href="/api/export/materials">
            <Download size={16} /> Exportar Estoque (CSV)
          </a>
          <button className="btn btn-primary" onClick={openNew}>
            <Plus size={18} /> Novo Material
          </button>
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Material</th>
                <th>Categoria</th>
                <th>Estoque Atual</th>
                <th>Mínimo</th>
                <th>Custo Unit.</th>
                <th>Valor em Estoque</th>
                <th>Status</th>
                <th>Movimentar / Editar</th>
              </tr>
            </thead>
            <tbody>
              {filteredMaterials.map((m) => (
                <tr key={m.id}>
                  <td>
                    <strong>{m.name}</strong>
                  </td>
                  <td>{m.category}</td>
                  <td>
                    <strong>
                      {m.stock_qty} {m.unit}
                    </strong>
                  </td>
                  <td>
                    {m.min_stock} {m.unit}
                  </td>
                  <td>{formatBRL(m.unit_cost)}</td>
                  <td>{formatBRL(m.stock_qty * m.unit_cost)}</td>
                  <td>
                    {m.is_low_stock ? (
                      <span className="badge badge-low">Estoque Baixo</span>
                    ) : (
                      <span className="badge badge-ok">Normal</span>
                    )}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                      <button
                        className="btn btn-secondary btn-sm"
                        title="Registrar compra / entrada"
                        onClick={() => openMove(m, 'entrada')}
                      >
                        <ArrowUpCircle size={14} color="#15803d" /> Entrada
                      </button>
                      <button
                        className="btn btn-secondary btn-sm"
                        title="Registrar perda / saída manual"
                        onClick={() => openMove(m, 'saida')}
                      >
                        <ArrowDownCircle size={14} color="#dc2626" /> Saída
                      </button>
                      <button className="btn btn-secondary btn-sm" onClick={() => openEdit(m)}>
                        <Pencil size={14} />
                      </button>
                      <button className="btn btn-danger btn-sm" onClick={() => handleDelete(m)}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent stock movements */}
      <div className="card">
        <div className="card-title">
          <span>Últimas Movimentações de Estoque</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Data/Hora</th>
                <th>Material</th>
                <th>Tipo</th>
                <th>Quantidade</th>
                <th>Observação</th>
              </tr>
            </thead>
            <tbody>
              {movements.slice(0, 25).map((mv) => (
                <tr key={mv.id}>
                  <td>{mv.created_at}</td>
                  <td>{mv.material_name}</td>
                  <td>
                    <span
                      className={`badge ${
                        mv.type === 'entrada'
                          ? 'badge-ok'
                          : mv.type === 'venda'
                          ? 'badge-warn'
                          : 'badge-low'
                      }`}
                    >
                      {mv.type}
                    </span>
                  </td>
                  <td>
                    {mv.quantity} {mv.unit}
                  </td>
                  <td>{mv.note || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Material Modal */}
      {modalOpen && (
        <div className="modal-backdrop">
          <form className="modal" onSubmit={handleSave}>
            <div className="modal-header">
              <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.15rem' }}>
                <Package size={18} />
                {editingId ? 'Editar Material' : 'Novo Material / Insumo'}
              </h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="form-grid" style={{ marginBottom: '1rem' }}>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label>Nome do Material</label>
                <input
                  required
                  className="input"
                  placeholder="Ex: Pão de Hambúrguer Brioche"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Categoria</label>
                <select
                  className="input"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                >
                  {MATERIAL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Unidade</label>
                <select
                  className="input"
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                >
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Estoque Atual</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={form.stock_qty}
                  onChange={(e) => setForm({ ...form, stock_qty: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Estoque Mínimo (Alerta)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={form.min_stock}
                  onChange={(e) => setForm({ ...form, min_stock: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Custo Unitário (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={form.unit_cost}
                  onChange={(e) => setForm({ ...form, unit_cost: e.target.value })}
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary">
                Salvar Material
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Movement Modal */}
      {moveModal && (
        <div className="modal-backdrop">
          <form className="modal" onSubmit={handleMoveSubmit}>
            <div className="modal-header">
              <h2 style={{ fontSize: '1.15rem' }}>
                {moveModal.type === 'entrada' ? 'Entrada de Estoque' : 'Saída Manual'} —{' '}
                {moveModal.material.name}
              </h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setMoveModal(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="form-grid" style={{ marginBottom: '1rem' }}>
              <div className="form-group">
                <label>Quantidade ({moveModal.material.unit})</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  min="0.01"
                  className="input"
                  value={moveForm.quantity}
                  onChange={(e) => setMoveForm({ ...moveForm, quantity: e.target.value })}
                />
              </div>
              {moveModal.type === 'entrada' && (
                <div className="form-group">
                  <label>Custo Unitário Pago (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="input"
                    value={moveForm.unit_cost}
                    onChange={(e) => setMoveForm({ ...moveForm, unit_cost: e.target.value })}
                  />
                </div>
              )}
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label>Observação</label>
                <input
                  className="input"
                  placeholder={
                    moveModal.type === 'entrada' ? 'Ex: Compra atacadão' : 'Ex: Produto vencido / perda'
                  }
                  value={moveForm.note}
                  onChange={(e) => setMoveForm({ ...moveForm, note: e.target.value })}
                />
              </div>
            </div>

            {moveModal.type === 'entrada' && (
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem' }}>
                  <input
                    type="checkbox"
                    checked={moveForm.register_expense}
                    onChange={(e) => setMoveForm({ ...moveForm, register_expense: e.target.checked })}
                  />
                  Lançar automaticamente o valor total desta compra nos Gastos (Compra de Materiais)
                </label>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setMoveModal(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary">
                Confirmar Movimentação
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

