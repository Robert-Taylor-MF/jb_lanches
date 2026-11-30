const express = require('express');
const { db } = require('../db');
const { getTodayStr } = require('../utils/formatters');

const router = express.Router();

router.get('/sales/customers', (_req, res) => {
  const rows = db.prepare(`
    SELECT DISTINCT TRIM(customer_name) AS name
    FROM sales
    WHERE TRIM(customer_name) != ''
    ORDER BY name ASC
  `).all();
  res.json(rows.map((r) => r.name));
});

router.get('/sales', (req, res) => {
  const { from, to } = req.query;
  let sql = 'SELECT * FROM sales';
  const params = [];
  if (from && to) {
    sql += ' WHERE date(sale_date) BETWEEN date(?) AND date(?)';
    params.push(from, to);
  }
  sql += ' ORDER BY sale_date DESC, id DESC LIMIT 200';
  const sales = db.prepare(sql).all(...params);

  const itemsStmt = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?');
  const enriched = sales.map((s) => ({
    ...s,
    items: itemsStmt.all(s.id),
  }));
  res.json(enriched);
});

router.post('/sales', (req, res) => {
  const {
    items = [],
    customer_name = '',
    platform = 'Presencial',
    payment_method = 'Pix',
    discount_type = 'fixed',
    discount_value = 0,
    sale_date,
    note = '',
  } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Adicione pelo menos um produto à venda.' });
  }

  db.exec('BEGIN');
  try {
    let subtotal = 0;
    let totalEstimatedCost = 0;
    const preparedItems = [];

    const prodStmt = db.prepare('SELECT * FROM products WHERE id = ?');
    const priceStmt = db.prepare('SELECT sale_price FROM product_prices WHERE product_id = ? AND platform = ?');
    const recipeStmt = db.prepare(`
      SELECT pm.material_id, pm.quantity, m.unit_cost
      FROM product_materials pm
      JOIN materials m ON m.id = pm.material_id
      WHERE pm.product_id = ?
    `);
    const deductMatStmt = db.prepare(`
      UPDATE materials
      SET stock_qty = MAX(0, stock_qty - ?), updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `);
    const moveStmt = db.prepare(
      'INSERT INTO stock_movements (material_id, type, quantity, unit_cost, note) VALUES (?, ?, ?, ?, ?)'
    );

    for (const item of items) {
      const qty = Math.max(1, Number(item.quantity) || 1);
      const product = item.product_id ? prodStmt.get(Number(item.product_id)) : null;
      const productName = product ? product.name : (item.product_name || 'Item avulso');
      const platRow = product ? priceStmt.get(product.id, platform) : null;
      const unitPrice = item.unit_price !== undefined
        ? Number(item.unit_price)
        : (platRow ? platRow.sale_price : (product ? product.sale_price : 0));

      let unitCost = 0;
      if (product) {
        const recipe = recipeStmt.all(product.id);
        for (const r of recipe) {
          unitCost += r.quantity * r.unit_cost;
          const totalDeduct = r.quantity * qty;
          deductMatStmt.run(totalDeduct, r.material_id);
          moveStmt.run(r.material_id, 'venda', totalDeduct, r.unit_cost, `Venda: ${qty}x ${productName}`);
        }
      }

      const lineTotal = unitPrice * qty;
      subtotal += lineTotal;
      totalEstimatedCost += unitCost * qty;

      preparedItems.push({
        product_id: product ? product.id : null,
        product_name: productName,
        quantity: qty,
        unit_price: Number(unitPrice.toFixed(2)),
        unit_cost: Number(unitCost.toFixed(2)),
        total_price: Number(lineTotal.toFixed(2)),
      });
    }

    const discVal = Math.max(0, Number(discount_value) || 0);
    let discountAmount = 0;
    if (discount_type === 'percent') {
      discountAmount = subtotal * (Math.min(100, discVal) / 100);
    } else {
      discountAmount = Math.min(subtotal, discVal);
    }
    const total = Math.max(0, subtotal - discountAmount);
    const finalDate = sale_date || `${getTodayStr()} ${new Date().toTimeString().slice(0, 8)}`;

    const saleResult = db.prepare(`
      INSERT INTO sales (sale_date, customer_name, platform, payment_method, subtotal, discount_type, discount_value, discount_amount, total, estimated_cost, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      finalDate,
      String(customer_name || '').trim(),
      platform,
      payment_method,
      Number(subtotal.toFixed(2)),
      discount_type,
      discVal,
      Number(discountAmount.toFixed(2)),
      Number(total.toFixed(2)),
      Number(totalEstimatedCost.toFixed(2)),
      note
    );

    const saleId = saleResult.lastInsertRowid;
    const insertItem = db.prepare(`
      INSERT INTO sale_items (sale_id, product_id, product_name, quantity, unit_price, unit_cost, total_price)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (const pi of preparedItems) {
      insertItem.run(saleId, pi.product_id, pi.product_name, pi.quantity, pi.unit_price, pi.unit_cost, pi.total_price);
    }

    db.exec('COMMIT');
    const created = db.prepare('SELECT * FROM sales WHERE id = ?').get(saleId);
    created.items = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?').all(saleId);
    res.status(201).json(created);
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

router.delete('/sales/:id', (req, res) => {
  const id = Number(req.params.id);
  const sale = db.prepare('SELECT * FROM sales WHERE id = ?').get(id);
  if (!sale) return res.status(404).json({ error: 'Venda não encontrada.' });

  db.exec('BEGIN');
  try {
    const items = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?').all(id);
    const recipeStmt = db.prepare('SELECT material_id, quantity FROM product_materials WHERE product_id = ?');
    const restoreStmt = db.prepare('UPDATE materials SET stock_qty = stock_qty + ?, updated_at = datetime(\'now\', \'localtime\') WHERE id = ?');
    const moveStmt = db.prepare('INSERT INTO stock_movements (material_id, type, quantity, unit_cost, note) VALUES (?, \'entrada\', ?, 0, ?)');

    for (const item of items) {
      if (item.product_id) {
        const recipe = recipeStmt.all(item.product_id);
        for (const r of recipe) {
          const restoreQty = r.quantity * item.quantity;
          restoreStmt.run(restoreQty, r.material_id);
          moveStmt.run(r.material_id, restoreQty, `Estorno venda #${id} (${item.product_name})`);
        }
      }
    }

    db.prepare('DELETE FROM sales WHERE id = ?').run(id);
    db.exec('COMMIT');
    res.json({ ok: true });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

