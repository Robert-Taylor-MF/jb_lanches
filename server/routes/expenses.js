const express = require('express');
const { db } = require('../db');
const { getTodayStr } = require('../utils/formatters');

const router = express.Router();

router.get('/expenses', (req, res) => {
  const { from, to } = req.query;
  let sql = 'SELECT * FROM expenses';
  const params = [];
  if (from && to) {
    sql += ' WHERE date(expense_date) BETWEEN date(?) AND date(?)';
    params.push(from, to);
  }
  sql += ' ORDER BY expense_date DESC, id DESC';
  res.json(db.prepare(sql).all(...params));
});

router.post('/expenses', (req, res) => {
  const {
    description,
    category = 'Outros',
    expense_type = 'Variável',
    amount,
    expense_date,
    paid = 1,
    note = '',
  } = req.body;

  if (!description || !String(description).trim()) {
    return res.status(400).json({ error: 'Descrição do gasto é obrigatória.' });
  }
  const val = Number(amount);
  if (isNaN(val) || val <= 0) {
    return res.status(400).json({ error: 'Valor do gasto deve ser maior que zero.' });
  }

  const result = db.prepare(`
    INSERT INTO expenses (description, category, expense_type, amount, expense_date, paid, note)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    String(description).trim(),
    category,
    expense_type,
    Number(val.toFixed(2)),
    expense_date || getTodayStr(),
    paid ? 1 : 0,
    note
  );

  const created = db.prepare('SELECT * FROM expenses WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(created);
});

router.put('/expenses/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Gasto não encontrado.' });

  const { description, category, expense_type, amount, expense_date, paid, note } = req.body;
  db.prepare(`
    UPDATE expenses
    SET description = ?, category = ?, expense_type = ?, amount = ?, expense_date = ?, paid = ?, note = ?
    WHERE id = ?
  `).run(
    description !== undefined ? String(description).trim() : existing.description,
    category !== undefined ? category : existing.category,
    expense_type !== undefined ? expense_type : existing.expense_type,
    amount !== undefined ? Number(amount) : existing.amount,
    expense_date !== undefined ? expense_date : existing.expense_date,
    paid !== undefined ? (paid ? 1 : 0) : existing.paid,
    note !== undefined ? note : existing.note,
    id
  );
  res.json(db.prepare('SELECT * FROM expenses WHERE id = ?').get(id));
});

router.delete('/expenses/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
  res.json({ ok: true });
});

module.exports = router;

