import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, X, UtensilsCrossed, Upload, Search } from 'lucide-react';
import { api, formatBRL } from '../utils';

const PRODUCT_CATEGORIES = [
  'Combos',
  'Hambúrgueres',
  'Petiscos',
  'Bebidas',
  'Batata Frita',
  'Porções',
  'Salgadinhos',
  'Molhos',
  'Outros',
];

const PLATFORMS = [
  { id: 'Presencial', label: 'Presencial / WhatsApp' },
  { id: '99', label: '99Food' },
  { id: 'iFood', label: 'iFood' },
];

function defaultPrices() {
  return {
    Presencial: { sale_price: '', active: true },
    '99': { sale_price: '', active: false },
    iFood: { sale_price: '', active: false },
  };
}

export default function ProductsTab({ notify, askConfirm }) {
  const [products, setProducts] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [platformTab, setPlatformTab] = useState('Presencial');
  const [catFilter, setCatFilter] = useState('Todas');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState({
    name: '',
    category: 'Hambúrgueres',
    image_url: '',
    active: true,
    prices: defaultPrices(),
    recipe: [],
  });
  const [uploadingImg, setUploadingImg] = useState(false);

  async function loadAll() {
    const [prods, mats] = await Promise.all([api('/api/products'), api('/api/materials')]);
    setProducts(prods);
    setMaterials(mats);
  }

  useEffect(() => {
    loadAll();
  }, []);

  function openNew() {
    setEditingId(null);
    const prices = defaultPrices();
    if (platformTab !== 'Todas') {
      prices.Presencial.active = platformTab === 'Presencial';
      prices[platformTab].active = true;
    }
    setForm({
      name: '',
      category: 'Hambúrgueres',
      image_url: '',
      active: true,
      prices,
      recipe: [],
    });
    setModalOpen(true);
  }

  function openEdit(p) {
    setEditingId(p.id);
    const prices = defaultPrices();
    for (const plat of PLATFORMS) {
      const cfg = p.prices?.[plat.id];
      prices[plat.id] = {
        sale_price: cfg ? String(cfg.sale_price) : String(p.sale_price),
        active: cfg ? Boolean(cfg.active) : plat.id === 'Presencial',
      };
    }
    setForm({
      name: p.name,
      category: p.category,
      image_url: p.image_url || '',
      active: Boolean(p.active),
      prices,
      recipe: p.recipe.map((r) => ({
        material_id: String(r.material_id),
        quantity: String(r.quantity),
      })),
    });
    setModalOpen(true);
  }

  async function handleImageUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const reader = new FileReader();
      const dataUrl = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await api('/api/upload-image', {
        method: 'POST',
        body: JSON.stringify({ filename: file.name, dataUrl }),
      });
      setForm((prev) => ({ ...prev, image_url: res.url }));
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  }

  function updatePriceField(platId, field, value) {
    setForm((prev) => ({
      ...prev,
      prices: {
        ...prev.prices,
        [platId]: {
          ...prev.prices[platId],
          [field]: value,
        },
      },
    }));
  }

  function addRecipeRow() {
    if (materials.length === 0) return;
    setForm((prev) => ({
      ...prev,
      recipe: [...prev.recipe, { material_id: String(materials[0].id), quantity: '1' }],
    }));
  }

  function updateRecipeRow(idx, field, val) {
    setForm((prev) => ({
      ...prev,
      recipe: prev.recipe.map((r, i) => (i === idx ? { ...r, [field]: val } : r)),
    }));
  }

  function removeRecipeRow(idx) {
    setForm((prev) => ({
      ...prev,
      recipe: prev.recipe.filter((_, i) => i !== idx),
    }));
  }

  const estimatedFormCost = form.recipe.reduce((acc, r) => {
    const mat = materials.find((m) => String(m.id) === String(r.material_id));
    return acc + (mat ? mat.unit_cost * (Number(r.quantity) || 0) : 0);
  }, 0);

  async function handleSave(e) {
    e.preventDefault();
    const pricesPayload = {};
    for (const plat of PLATFORMS) {
      pricesPayload[plat.id] = {
        sale_price: Number(form.prices[plat.id]?.sale_price) || 0,
        active: Boolean(form.prices[plat.id]?.active),
      };
    }

    const payload = {
      name: form.name,
      category: form.category,
      sale_price: pricesPayload.Presencial.sale_price,
      image_url: form.image_url,
      active: form.active ? 1 : 0,
      prices: pricesPayload,
      recipe: form.recipe
        .filter((r) => r.material_id && Number(r.quantity) > 0)
        .map((r) => ({
          material_id: Number(r.material_id),
          quantity: Number(r.quantity),
        })),
    };

    if (editingId) {
      await api(`/api/products/${editingId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    } else {
      await api('/api/products', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    setModalOpen(false);
    notify?.(editingId ? 'Produto atualizado!' : 'Produto cadastrado!');
    await loadAll();
  }

  async function handleDelete(p) {
    const ok = await askConfirm?.({
      title: 'Remover produto',
      message: `Tem certeza que deseja remover "${p.name}"?`,
      confirmLabel: 'Remover',
      danger: true,
    });
    if (!ok) return;
    await api(`/api/products/${p.id}`, { method: 'DELETE' });
    notify?.('Produto removido.');
    await loadAll();
  }

  const visibleProducts = products.filter((p) => {
    const matchCat = catFilter === 'Todas' || p.category === catFilter;
    const matchSearch = p.name.toLowerCase().includes(search.toLowerCase());
    if (!matchCat || !matchSearch) return false;
    if (platformTab === 'Todas') return true;
    return p.prices?.[platformTab]?.active;
  });

  const categoriesInList = ['Todas', ...Array.from(new Set(products.map((p) => p.category)))];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Cardápio por Plataforma &amp; Ficha Técnica</h1>
          <p className="page-subtitle">
            Preços independentes para Presencial/WhatsApp, 99Food e iFood, compartilhando a mesma ficha técnica de estoque.
          </p>
        </div>
        <button className="btn btn-primary" onClick={openNew}>
          <Plus size={18} /> Novo Produto / Combo
        </button>
      </div>

      {/* Abas de Plataforma */}
      <div
        className="card"
        style={{
          marginBottom: '1rem',
          padding: '0.75rem 1rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
          {PLATFORMS.map((pl) => (
            <button
              key={pl.id}
              className={`btn btn-sm ${platformTab === pl.id ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setPlatformTab(pl.id)}
            >
              {pl.label}
            </button>
          ))}
          <button
            className={`btn btn-sm ${platformTab === 'Todas' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setPlatformTab('Todas')}
          >
            Comparar Todas
          </button>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative' }}>
            <Search
              size={15}
              style={{ position: 'absolute', left: 10, top: 12, color: 'var(--text-muted)' }}
            />
            <input
              className="input"
              style={{ paddingLeft: '2rem', width: 190 }}
              placeholder="Buscar produto..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="input"
            style={{ width: 'auto', minWidth: 160 }}
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
          >
            {categoriesInList.map((c) => (
              <option key={c} value={c}>
                Categoria: {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="card">
        {visibleProducts.length === 0 ? (
          <p className="page-subtitle">
            Nenhum produto ativo nesta plataforma ainda. Clique em &ldquo;Novo Produto / Combo&rdquo; ou edite um item em &ldquo;Comparar Todas&rdquo; para ativá-lo aqui.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Produto</th>
                  <th>Categoria</th>
                  <th>Insumos</th>
                  <th>Custo Est.</th>
                  {platformTab === 'Todas' ? (
                    <>
                      <th>Presencial/Whats</th>
                      <th>99Food</th>
                      <th>iFood</th>
                    </>
                  ) : (
                    <>
                      <th>Preço ({platformTab})</th>
                      <th>Margem ({platformTab})</th>
                    </>
                  )}
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {visibleProducts.map((p) => {
                  const activePrice =
                    platformTab === 'Todas'
                      ? p.prices?.Presencial?.sale_price ?? p.sale_price
                      : p.prices?.[platformTab]?.sale_price ?? p.sale_price;
                  const marginVal = activePrice - p.estimated_cost;
                  const marginPct = activePrice > 0 ? ((marginVal / activePrice) * 100).toFixed(1) : '0.0';

                  return (
                    <tr key={p.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                          {p.image_url ? (
                            <img
                              src={p.image_url}
                              alt={p.name}
                              style={{
                                width: 38,
                                height: 38,
                                borderRadius: 8,
                                objectFit: 'cover',
                                border: '1px solid var(--border)',
                                flexShrink: 0,
                              }}
                            />
                          ) : (
                            <div
                              style={{
                                width: 38,
                                height: 38,
                                borderRadius: 8,
                                background: 'var(--surface-alt)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              🍔
                            </div>
                          )}
                          <strong>{p.name}</strong>
                        </div>
                      </td>
                      <td>
                        <span className="badge badge-neutral">{p.category}</span>
                      </td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        {p.recipe.length === 0 ? 'Sem ficha' : `${p.recipe.length} item(ns)`}
                      </td>
                      <td>{formatBRL(p.estimated_cost)}</td>

                      {platformTab === 'Todas' ? (
                        <>
                          <td>
                            {p.prices?.Presencial?.active ? (
                              <strong>{formatBRL(p.prices.Presencial.sale_price)}</strong>
                            ) : (
                              <span className="badge badge-neutral">Inativo</span>
                            )}
                          </td>
                          <td>
                            {p.prices?.['99']?.active ? (
                              <strong>{formatBRL(p.prices['99'].sale_price)}</strong>
                            ) : (
                              <span className="badge badge-neutral">Inativo</span>
                            )}
                          </td>
                          <td>
                            {p.prices?.iFood?.active ? (
                              <strong>{formatBRL(p.prices.iFood.sale_price)}</strong>
                            ) : (
                              <span className="badge badge-neutral">Futuro</span>
                            )}
                          </td>
                        </>
                      ) : (
                        <>
                          <td>
                            <strong>{formatBRL(activePrice)}</strong>
                          </td>
                          <td>
                            <span className={`badge ${marginVal >= 0 ? 'badge-ok' : 'badge-low'}`}>
                              {formatBRL(marginVal)} ({marginPct}%)
                            </span>
                          </td>
                        </>
                      )}

                      <td>
                        <div style={{ display: 'flex', gap: '0.4rem' }}>
                          <button className="btn btn-secondary btn-sm" onClick={() => openEdit(p)}>
                            <Pencil size={14} />
                          </button>
                          <button className="btn btn-danger btn-sm" onClick={() => handleDelete(p)}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="modal-backdrop">
          <form className="modal" onSubmit={handleSave} style={{ maxWidth: 680 }}>
            <div className="modal-header">
              <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.15rem' }}>
                <UtensilsCrossed size={18} />
                {editingId ? 'Editar Produto' : 'Novo Produto / Combo'}
              </h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="form-grid" style={{ marginBottom: '1rem' }}>
              <div className="form-group">
                <label>Nome do Produto</label>
                <input
                  required
                  className="input"
                  placeholder="Ex: Combo Casal"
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
                  {PRODUCT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label>Foto do Produto (aparece no Totem do PDV)</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  {form.image_url && (
                    <img
                      src={form.image_url}
                      alt="Prévia"
                      style={{
                        width: 54,
                        height: 54,
                        borderRadius: 10,
                        objectFit: 'cover',
                        border: '1px solid var(--border)',
                      }}
                    />
                  )}
                  <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={15} />
                    {uploadingImg ? 'Enviando...' : 'Escolher Foto do PC / Celular'}
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={handleImageUpload}
                      disabled={uploadingImg}
                    />
                  </label>
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 180 }}
                    placeholder="Ou cole o link da imagem..."
                    value={form.image_url}
                    onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                  />
                </div>
              </div>
            </div>

            {/* Preços por Plataforma */}
            <div
              style={{
                border: '1px solid var(--border)',
                borderRadius: 10,
                padding: '0.85rem',
                marginBottom: '1rem',
              }}
            >
              <strong style={{ display: 'block', marginBottom: '0.6rem' }}>
                Preços e Disponibilidade por Plataforma
              </strong>
              <div className="form-grid">
                {PLATFORMS.map((pl) => {
                  const cfg = form.prices[pl.id] || { sale_price: '', active: false };
                  return (
                    <div
                      key={pl.id}
                      style={{
                        background: 'var(--surface-alt)',
                        padding: '0.65rem',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                      }}
                    >
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          fontWeight: 700,
                          fontSize: '0.85rem',
                          marginBottom: '0.45rem',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={cfg.active}
                          onChange={(e) => updatePriceField(pl.id, 'active', e.target.checked)}
                        />
                        {pl.label}
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="input"
                        placeholder="Preço R$"
                        disabled={!cfg.active}
                        value={cfg.sale_price}
                        onChange={(e) => updatePriceField(pl.id, 'sale_price', e.target.value)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Ficha Técnica */}
            <div
              style={{
                border: '1px solid var(--border)',
                borderRadius: 10,
                padding: '0.9rem',
                background: 'var(--surface-alt)',
                marginBottom: '1rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                <strong>Ficha Técnica (Insumos gastos por venda)</strong>
                <button type="button" className="btn btn-secondary btn-sm" onClick={addRecipeRow}>
                  <Plus size={14} /> Adicionar Material
                </button>
              </div>

              {form.recipe.length === 0 ? (
                <p className="page-subtitle">Nenhum material vinculado ainda.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {form.recipe.map((row, idx) => {
                    const mat = materials.find((m) => String(m.id) === String(row.material_id));
                    return (
                      <div key={idx} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        <select
                          className="input"
                          style={{ flex: 2 }}
                          value={row.material_id}
                          onChange={(e) => updateRecipeRow(idx, 'material_id', e.target.value)}
                        >
                          {materials.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.unit} - {formatBRL(m.unit_cost)})
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          className="input"
                          style={{ width: 95 }}
                          value={row.quantity}
                          onChange={(e) => updateRecipeRow(idx, 'quantity', e.target.value)}
                        />
                        <span style={{ fontSize: '0.82rem', minWidth: 35 }}>{mat?.unit || ''}</span>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => removeRecipeRow(idx)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <div style={{ marginTop: '0.75rem', fontSize: '0.88rem', fontWeight: 700 }}>
                Custo estimado dos materiais: {formatBRL(estimatedFormCost)}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary">
                Salvar Produto
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
