import { useEffect, useMemo, useState } from 'react';
import {
  ShoppingCart,
  CheckCircle2,
  Search,
  Download,
  RotateCcw,
} from 'lucide-react';
import { api, formatBRL, getMonthRange } from '../utils';

const PAYMENT_METHODS = ['Pix', 'Dinheiro', 'Cartão Débito', 'Cartão Crédito', 'Online / App'];
const PLATFORMS = [
  { id: 'Presencial', label: 'Presencial / WhatsApp' },
  { id: '99', label: '99Food' },
  { id: 'iFood', label: 'iFood' },
];

const CATEGORY_META = {
  Todas: { emoji: '✨', label: 'Todos' },
  Combos: { emoji: '🍟', label: 'Combos' },
  Hambúrgueres: { emoji: '🍔', label: 'Lanches' },
  Petiscos: { emoji: '🍗', label: 'Petiscos' },
  Bebidas: { emoji: '🥤', label: 'Bebidas' },
  'Batata Frita': { emoji: '🍟', label: 'Batatas' },
  Porções: { emoji: '🍽️', label: 'Porções' },
  Salgadinhos: { emoji: '🥟', label: 'Salgados' },
  Molhos: { emoji: '🥫', label: 'Molhos' },
};

export default function PdvTab({ onStockChanged }) {
  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [platform, setPlatform] = useState('Presencial');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('Todas');
  const [cart, setCart] = useState([]);
  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Pix');
  const [discountType, setDiscountType] = useState('fixed');
  const [discountValue, setDiscountValue] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [customers, setCustomers] = useState([]);

  const range = getMonthRange();

  async function loadAll() {
    const [prods, salesList, custList] = await Promise.all([
      api('/api/products'),
      api(`/api/sales?from=${range.from}&to=${range.to}`),
      api('/api/sales/customers'),
    ]);
    setProducts(prods.filter((p) => p.active));
    setSales(salesList);
    setCustomers(custList);
  }

  useEffect(() => {
    loadAll();
  }, []);

  function getProductPriceForPlatform(product, plat) {
    return product.prices?.[plat]?.sale_price ?? product.sale_price;
  }

  function handlePlatformChange(newPlat) {
    setPlatform(newPlat);
    setCart((prev) =>
      prev.map((item) => {
        const prod = products.find((p) => p.id === item.product_id);
        if (!prod) return item;
        return {
          ...item,
          unit_price: getProductPriceForPlatform(prod, newPlat),
        };
      })
    );
  }

  const platformProducts = useMemo(() => {
    return products.filter((p) => p.prices?.[platform]?.active);
  }, [products, platform]);

  const categories = useMemo(() => {
    const counts = new Map();
    for (const p of platformProducts) {
      counts.set(p.category, (counts.get(p.category) || 0) + 1);
    }
    const order = ['Combos', 'Hambúrgueres', 'Petiscos', 'Bebidas'];
    const sorted = Array.from(counts.keys()).sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
    return [
      { id: 'Todas', count: platformProducts.length },
      ...sorted.map((c) => ({ id: c, count: counts.get(c) })),
    ];
  }, [platformProducts]);

  const filteredProducts = useMemo(() => {
    return platformProducts.filter((p) => {
      const matchCat = catFilter === 'Todas' || p.category === catFilter;
      const matchSearch = p.name.toLowerCase().includes(search.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [platformProducts, catFilter, search]);

  function addToCart(product) {
    const price = getProductPriceForPlatform(product, platform);
    setCart((prev) => {
      const existing = prev.find((i) => i.product_id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product_id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...prev,
        {
          product_id: product.id,
          product_name: product.name,
          unit_price: price,
          quantity: 1,
        },
      ];
    });
  }

  function updateQty(productId, delta) {
    setCart((prev) =>
      prev
        .map((i) =>
          i.product_id === productId ? { ...i, quantity: i.quantity + delta } : i
        )
        .filter((i) => i.quantity > 0)
    );
  }

  const cartQty = cart.reduce((acc, i) => acc + i.quantity, 0);
  const subtotal = cart.reduce((acc, i) => acc + i.unit_price * i.quantity, 0);
  const discNum = Math.max(0, Number(discountValue) || 0);
  const discountAmount =
    discountType === 'percent'
      ? subtotal * (Math.min(100, discNum) / 100)
      : Math.min(subtotal, discNum);
  const total = Math.max(0, subtotal - discountAmount);

  async function handleFinishSale(e) {
    e.preventDefault();
    if (cart.length === 0) return;
    setSaving(true);
    setFeedback('');
    try {
      await api('/api/sales', {
        method: 'POST',
        body: JSON.stringify({
          items: cart,
          customer_name: customerName,
          platform,
          payment_method: paymentMethod,
          discount_type: discountType,
          discount_value: discNum,
          note,
        }),
      });
      setCart([]);
      setCustomerName('');
      setDiscountValue('');
      setNote('');
      setFeedback(`Venda (${platform}) registrada e estoque atualizado automaticamente!`);
      await loadAll();
      if (onStockChanged) onStockChanged();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleCancelSale(saleId) {
    if (!confirm(`Deseja estornar a venda #${saleId}? Os materiais da ficha técnica voltarão para o estoque.`)) {
      return;
    }
    await api(`/api/sales/${saleId}`, { method: 'DELETE' });
    await loadAll();
    if (onStockChanged) onStockChanged();
  }

  function scrollToCart() {
    document.getElementById('pdv-cart')?.scrollIntoView({ behavior: 'smooth' });
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">PDV — Lançar Venda</h1>
          <p className="page-subtitle">
            Escolha o canal e toque na categoria estilo totem para montar o pedido rapidamente.
          </p>
        </div>
        <div className="header-actions">
          <a
            className="btn btn-secondary btn-sm"
            href={`/api/export/sales?from=${range.from}&to=${range.to}`}
          >
            <Download size={16} /> Exportar Vendas
          </a>
        </div>
      </div>

      {/* Seletor de Plataforma */}
      <div
        className="card"
        style={{
          marginBottom: '1rem',
          padding: '0.75rem 1rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '0.5rem',
        }}
      >
        <strong style={{ marginRight: '0.35rem', fontSize: '0.9rem' }}>Canal:</strong>
        {PLATFORMS.map((pl) => (
          <button
            key={pl.id}
            type="button"
            className={`btn btn-sm ${platform === pl.id ? 'btn-accent' : 'btn-secondary'}`}
            onClick={() => handlePlatformChange(pl.id)}
          >
            {pl.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          className="card"
          style={{
            marginBottom: '1rem',
            background: 'var(--success-bg)',
            borderColor: '#86efac',
            color: 'var(--success)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontWeight: 600,
          }}
        >
          <CheckCircle2 size={18} />
          {feedback}
        </div>
      )}

      <div className="pdv-layout">
        {/* Catalog estilo Totem */}
        <div className="card">
          {/* Botões de Categoria Estilo Totem McDonald's */}
          <div className="totem-categories">
            {categories.map((c) => {
              const meta = CATEGORY_META[c.id] || { emoji: '🍽️', label: c.id };
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`totem-cat-btn ${catFilter === c.id ? 'active' : ''}`}
                  onClick={() => setCatFilter(c.id)}
                >
                  <span className="totem-cat-emoji">{meta.emoji}</span>
                  <span className="totem-cat-label">{meta.label}</span>
                  <span className="totem-cat-count">{c.count}</span>
                </button>
              );
            })}
          </div>

          <div style={{ position: 'relative', marginBottom: '1rem' }}>
            <Search
              size={16}
              style={{ position: 'absolute', left: 10, top: 11, color: 'var(--text-muted)' }}
            />
            <input
              className="input"
              style={{ paddingLeft: '2rem' }}
              placeholder="Buscar por nome..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="product-grid">
            {filteredProducts.map((p) => {
              const meta = CATEGORY_META[p.category] || { emoji: '🍽️', label: p.category };
              return (
                <button
                  key={p.id}
                  type="button"
                  className="product-tile"
                  onClick={() => addToCart(p)}
                >
                  <span className="product-tile-cat">
                    {meta.emoji} {meta.label}
                  </span>
                  <span className="product-tile-name">{p.name}</span>
                  <span className="product-tile-price">
                    {formatBRL(getProductPriceForPlatform(p, platform))}
                  </span>
                </button>
              );
            })}
            {filteredProducts.length === 0 && (
              <p className="page-subtitle">
                Nenhum produto ativo nesta categoria para {platform}.
              </p>
            )}
          </div>
        </div>

        {/* Cart */}
        <form id="pdv-cart" className="card cart-panel" onSubmit={handleFinishSale}>
          <div className="card-title">
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <ShoppingCart size={18} /> Pedido ({platform})
            </span>
            {cart.length > 0 && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setCart([])}
              >
                Limpar
              </button>
            )}
          </div>

          {cart.length === 0 ? (
            <p className="page-subtitle" style={{ padding: '1rem 0' }}>
              Toque nos produtos ao lado para montar o pedido.
            </p>
          ) : (
            <div style={{ marginBottom: '1rem' }}>
              {cart.map((item) => (
                <div key={item.product_id} className="cart-item">
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{item.product_name}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {formatBRL(item.unit_price)} cada
                    </div>
                  </div>
                  <div className="qty-controls">
                    <button
                      type="button"
                      className="qty-btn"
                      onClick={() => updateQty(item.product_id, -1)}
                    >
                      -
                    </button>
                    <strong style={{ minWidth: 20, textAlign: 'center' }}>{item.quantity}</strong>
                    <button
                      type="button"
                      className="qty-btn"
                      onClick={() => updateQty(item.product_id, 1)}
                    >
                      +
                    </button>
                  </div>
                  <div style={{ fontWeight: 700, minWidth: 72, textAlign: 'right' }}>
                    {formatBRL(item.unit_price * item.quantity)}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="form-grid" style={{ marginBottom: '0.85rem' }}>
            <div className="form-group">
              <label>Forma de Pagamento</label>
              <select
                className="input"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Cliente (opcional — p/ fidelidade)</label>
              <input
                className="input"
                list="customers-list"
                placeholder="Nome do cliente ou balcão"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
              <datalist id="customers-list">
                {customers.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="form-grid" style={{ marginBottom: '0.85rem' }}>
            <div className="form-group">
              <label>Tipo de Desconto</label>
              <select
                className="input"
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value)}
              >
                <option value="fixed">Valor (R$)</option>
                <option value="percent">Porcentagem (%)</option>
              </select>
            </div>
            <div className="form-group">
              <label>Desconto</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="input"
                placeholder="0,00"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: '1rem' }}>
            <label>Observação (opcional)</label>
            <input
              className="input"
              placeholder="Ex: Sem cebola, entrega..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <div
            style={{
              background: 'var(--surface-alt)',
              padding: '0.85rem',
              borderRadius: 10,
              marginBottom: '1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.3rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
              <span>Subtotal</span>
              <span>{formatBRL(subtotal)}</span>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.9rem',
                color: 'var(--danger)',
              }}
            >
              <span>Desconto</span>
              <span>− {formatBRL(discountAmount)}</span>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '1.25rem',
                fontWeight: 800,
                borderTop: '1px solid var(--border)',
                paddingTop: '0.4rem',
                marginTop: '0.2rem',
              }}
            >
              <span>Total</span>
              <span style={{ color: 'var(--brand-red)' }}>{formatBRL(total)}</span>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-accent"
            style={{ width: '100%', padding: '0.85rem' }}
            disabled={cart.length === 0 || saving}
          >
            <CheckCircle2 size={18} />
            {saving ? 'Registrando...' : 'Finalizar Venda'}
          </button>
        </form>
      </div>

      {/* Barra flutuante mobile quando há itens no carrinho */}
      {cartQty > 0 && (
        <button type="button" className="mobile-cart-fab" onClick={scrollToCart}>
          <span>
            🛒 {cartQty} {cartQty === 1 ? 'item' : 'itens'} • <strong>{formatBRL(total)}</strong>
          </span>
          <span className="mobile-cart-fab-cta">Ver Pedido</span>
        </button>
      )}

      {/* Recent Sales */}
      <div className="card" style={{ marginTop: '1.25rem' }}>
        <div className="card-title">
          <span>Histórico de Vendas do Mês</span>
        </div>
        {sales.length === 0 ? (
          <p className="page-subtitle">Nenhuma venda registrada neste mês ainda.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Data/Hora</th>
                  <th>Plataforma</th>
                  <th>Cliente</th>
                  <th>Itens</th>
                  <th>Pagamento</th>
                  <th>Total</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((s) => (
                  <tr key={s.id}>
                    <td>#{s.id}</td>
                    <td>{s.sale_date}</td>
                    <td>
                      <span className="badge badge-warn">{s.platform || 'Presencial'}</span>
                    </td>
                    <td>{s.customer_name || '-'}</td>
                    <td>
                      {s.items.map((i) => `${i.quantity}x ${i.product_name}`).join(', ')}
                    </td>
                    <td>
                      <span className="badge badge-neutral">{s.payment_method}</span>
                    </td>
                    <td>
                      <strong>{formatBRL(s.total)}</strong>
                    </td>
                    <td>
                      <button
                        className="btn btn-danger btn-sm"
                        title="Estornar venda e devolver materiais ao estoque"
                        onClick={() => handleCancelSale(s.id)}
                      >
                        <RotateCcw size={14} /> Estornar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
