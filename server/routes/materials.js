const express = require('express');
const { db } = require('../db');
const { getTodayStr } = require('../utils/formatters');

const router = express.Router();

router.get('/materials', (_req, res) => {
  const rows = db.prepare(`
    SELECT *,
      CASE WHEN stock_qty <= min_stock THEN 1 ELSE 0 END AS is_low_stock
    FROM materials
    ORDER BY is_low_stock DESC, name ASC
  `).all();
  res.json(rows);
});

router.post('/materials', (req, res) => {
  const { name, unit = 'un', stock_qty = 0, min_stock = 0, unit_cost = 0, category = 'Insumo' } = req.body;
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Nome do material é obrigatório.' });
  }
  const qty = Number(stock_qty) || 0;
  const cost = Number(unit_cost) || 0;
  const min = Number(min_stock) || 0;

  db.exec('BEGIN');
  try {
    const result = db.prepare(
      'INSERT INTO materials (name, unit, stock_qty, min_stock, unit_cost, category) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(String(name).trim(), unit, qty, min, cost, category);
    const id = result.lastInsertRowid;

    if (qty > 0) {
      db.prepare(
        'INSERT INTO stock_movements (material_id, type, quantity, unit_cost, note) VALUES (?, ?, ?, ?, ?)'
      ).run(id, 'entrada', qty, cost, 'Estoque inicial');
    }
    db.exec('COMMIT');
    const created = db.prepare('SELECT *, CASE WHEN stock_qty <= min_stock THEN 1 ELSE 0 END AS is_low_stock FROM materials WHERE id = ?').get(id);
    res.status(201).json(created);
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

router.put('/materials/:id', (req, res) => {
  const id = Number(req.params.id);
  const { name, unit, stock_qty, min_stock, unit_cost, category } = req.body;
  const existing = db.prepare('SELECT * FROM materials WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Material não encontrado.' });

  db.prepare(`
    UPDATE materials
    SET name = ?, unit = ?, stock_qty = ?, min_stock = ?, unit_cost = ?, category = ?,
        updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `).run(
    name !== undefined ? String(name).trim() : existing.name,
    unit !== undefined ? unit : existing.unit,
    stock_qty !== undefined ? Number(stock_qty) : existing.stock_qty,
    min_stock !== undefined ? Number(min_stock) : existing.min_stock,
    unit_cost !== undefined ? Number(unit_cost) : existing.unit_cost,
    category !== undefined ? category : existing.category,
    id
  );

  const updated = db.prepare('SELECT *, CASE WHEN stock_qty <= min_stock THEN 1 ELSE 0 END AS is_low_stock FROM materials WHERE id = ?').get(id);
  res.json(updated);
});

router.delete('/materials/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM materials WHERE id = ?').run(id);
  res.json({ ok: true });
});

router.post('/materials/:id/movement', (req, res) => {
  const id = Number(req.params.id);
  const { type, quantity, unit_cost, note = '', register_expense = false } = req.body;
  const material = db.prepare('SELECT * FROM materials WHERE id = ?').get(id);
  if (!material) return res.status(404).json({ error: 'Material não encontrado.' });

  const qty = Number(quantity);
  if (isNaN(qty) || qty < 0) return res.status(400).json({ error: 'Quantidade inválida.' });

  let newStock = material.stock_qty;
  if (type === 'entrada') {
    newStock = material.stock_qty + qty;
  } else if (type === 'saida') {
    newStock = Math.max(0, material.stock_qty - qty);
  } else if (type === 'ajuste') {
    newStock = qty;
  } else {
    return res.status(400).json({ error: 'Tipo de movimentação inválido.' });
  }

  const newCost = unit_cost !== undefined && unit_cost !== '' && Number(unit_cost) >= 0
    ? Number(unit_cost)
    : material.unit_cost;

  db.exec('BEGIN');
  try {
    db.prepare(`
      UPDATE materials
      SET stock_qty = ?, unit_cost = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(newStock, newCost, id);

    db.prepare(
      'INSERT INTO stock_movements (material_id, type, quantity, unit_cost, note) VALUES (?, ?, ?, ?, ?)'
    ).run(id, type, qty, newCost, note || (type === 'entrada' ? 'Entrada manual' : type === 'saida' ? 'Saída manual' : 'Ajuste de estoque'));

    if (type === 'entrada' && register_expense && qty * newCost > 0) {
      db.prepare(`
        INSERT INTO expenses (description, category, expense_type, amount, expense_date, paid, note)
        VALUES (?, 'Compra de Materiais', 'Variável', ?, ?, 1, ?)
      `).run(`Compra: ${material.name} (${qty} ${material.unit})`, Number((qty * newCost).toFixed(2)), getTodayStr(), note || 'Lançado via entrada de estoque');
    }

    db.exec('COMMIT');
    const updated = db.prepare('SELECT *, CASE WHEN stock_qty <= min_stock THEN 1 ELSE 0 END AS is_low_stock FROM materials WHERE id = ?').get(id);
    res.json(updated);
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

router.get('/stock-movements', (_req, res) => {
  const rows = db.prepare(`
    SELECT sm.*, m.name AS material_name, m.unit
    FROM stock_movements sm
    JOIN materials m ON m.id = sm.material_id
    ORDER BY sm.id DESC
    LIMIT 100
  `).all();
  res.json(rows);
});

module.exports = router;

