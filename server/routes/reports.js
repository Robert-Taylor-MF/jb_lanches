const express = require('express');
const { db } = require('../db');
const { getMonthRange, csvCell, formatNumBR } = require('../utils/formatters');

const router = express.Router();

router.get('/dashboard', (req, res) => {
  const def = getMonthRange();
  const from = req.query.from || def.from;
  const to = req.query.to || def.to;

  const salesAgg = db.prepare(`
    SELECT
      COUNT(*) AS sales_count,
      COALESCE(SUM(subtotal), 0) AS gross_revenue,
      COALESCE(SUM(discount_amount), 0) AS total_discounts,
      COALESCE(SUM(total), 0) AS net_revenue,
      COALESCE(SUM(estimated_cost), 0) AS total_cmv
    FROM sales
    WHERE date(sale_date) BETWEEN date(?) AND date(?)
  `).get(from, to);

  const expensesAgg = db.prepare(`
    SELECT
      COALESCE(SUM(amount), 0) AS total_expenses,
      COALESCE(SUM(CASE WHEN category != 'Compra de Materiais' THEN amount ELSE 0 END), 0) AS operational_expenses,
      COALESCE(SUM(CASE WHEN category = 'Compra de Materiais' THEN amount ELSE 0 END), 0) AS stock_purchases
    FROM expenses
    WHERE date(expense_date) BETWEEN date(?) AND date(?)
  `).get(from, to);

  const expensesByCategory = db.prepare(`
    SELECT category, COALESCE(SUM(amount), 0) AS total
    FROM expenses
    WHERE date(expense_date) BETWEEN date(?) AND date(?)
    GROUP BY category
    ORDER BY total DESC
  `).all(from, to);

  const salesByPayment = db.prepare(`
    SELECT payment_method, COUNT(*) AS count, COALESCE(SUM(total), 0) AS total
    FROM sales
    WHERE date(sale_date) BETWEEN date(?) AND date(?)
    GROUP BY payment_method
    ORDER BY total DESC
  `).all(from, to);

  const lowStockMaterials = db.prepare(`
    SELECT * FROM materials
    WHERE stock_qty <= min_stock
    ORDER BY (stock_qty - min_stock) ASC
  `).all();

  const totalInventoryValue = db.prepare(`
    SELECT COALESCE(SUM(stock_qty * unit_cost), 0) AS value FROM materials
  `).get().value;

  const dailySales = db.prepare(`
    SELECT date(sale_date) AS day, COALESCE(SUM(total), 0) AS revenue
    FROM sales
    WHERE date(sale_date) BETWEEN date(?) AND date(?)
    GROUP BY date(sale_date)
    ORDER BY day ASC
  `).all(from, to);

  const dailyExpenses = db.prepare(`
    SELECT date(expense_date) AS day, COALESCE(SUM(amount), 0) AS expense
    FROM expenses
    WHERE date(expense_date) BETWEEN date(?) AND date(?)
    GROUP BY date(expense_date)
    ORDER BY day ASC
  `).all(from, to);

  const dayMap = new Map();
  for (const s of dailySales) {
    dayMap.set(s.day, { day: s.day, revenue: Number(s.revenue.toFixed(2)), expense: 0 });
  }
  for (const e of dailyExpenses) {
    const cur = dayMap.get(e.day) || { day: e.day, revenue: 0, expense: 0 };
    cur.expense = Number(e.expense.toFixed(2));
    dayMap.set(e.day, cur);
  }
  const dailySeries = Array.from(dayMap.values())
    .sort((a, b) => a.day.localeCompare(b.day))
    .slice(-14);

  const grossProfit = salesAgg.net_revenue - salesAgg.total_cmv;
  const netProfit = grossProfit - expensesAgg.operational_expenses;
  const profitMarginPercent = salesAgg.net_revenue > 0 ? (netProfit / salesAgg.net_revenue) * 100 : 0;

  res.json({
    period: { from, to },
    salesCount: salesAgg.sales_count,
    grossRevenue: Number(salesAgg.gross_revenue.toFixed(2)),
    totalDiscounts: Number(salesAgg.total_discounts.toFixed(2)),
    netRevenue: Number(salesAgg.net_revenue.toFixed(2)),
    totalCmv: Number(salesAgg.total_cmv.toFixed(2)),
    grossProfit: Number(grossProfit.toFixed(2)),
    totalExpenses: Number(expensesAgg.total_expenses.toFixed(2)),
    operationalExpenses: Number(expensesAgg.operational_expenses.toFixed(2)),
    stockPurchases: Number(expensesAgg.stock_purchases.toFixed(2)),
    netProfit: Number(netProfit.toFixed(2)),
    profitMarginPercent: Number(profitMarginPercent.toFixed(1)),
    totalInventoryValue: Number(totalInventoryValue.toFixed(2)),
    lowStockMaterials,
    expensesByCategory,
    salesByPayment,
    dailySeries,
  });
});

router.get('/reports/overview', (req, res) => {
  const def = getMonthRange();
  const from = req.query.from || def.from;
  const to = req.query.to || def.to;

  const topProducts = db.prepare(`
    SELECT
      si.product_name,
      COALESCE(p.category, 'Outros') AS category,
      SUM(si.quantity) AS qty,
      COALESCE(SUM(si.total_price), 0) AS revenue,
      COALESCE(SUM(si.unit_cost * si.quantity), 0) AS cost
    FROM sale_items si
    JOIN sales s ON s.id = si.sale_id
    LEFT JOIN products p ON p.id = si.product_id
    WHERE date(s.sale_date) BETWEEN date(?) AND date(?)
    GROUP BY si.product_name, COALESCE(p.category, 'Outros')
    ORDER BY qty DESC, revenue DESC
    LIMIT 15
  `).all(from, to);

  const topCombos = topProducts.filter((item) => item.category === 'Combos');

  const loyalCustomers = db.prepare(`
    SELECT
      MAX(TRIM(s.customer_name)) AS customer_name,
      COUNT(DISTINCT s.id) AS orders_count,
      COALESCE(SUM(s.total), 0) AS total_spent,
      MAX(s.sale_date) AS last_order_date
    FROM sales s
    WHERE TRIM(s.customer_name) != ''
      AND date(s.sale_date) BETWEEN date(?) AND date(?)
    GROUP BY LOWER(TRIM(s.customer_name))
    ORDER BY orders_count DESC, total_spent DESC
    LIMIT 20
  `).all(from, to).map((c) => {
    const fav = db.prepare(`
      SELECT si.product_name, SUM(si.quantity) AS qty
      FROM sale_items si
      JOIN sales s ON s.id = si.sale_id
      WHERE LOWER(TRIM(s.customer_name)) = LOWER(TRIM(?))
        AND date(s.sale_date) BETWEEN date(?) AND date(?)
      GROUP BY si.product_name
      ORDER BY qty DESC
      LIMIT 1
    `).get(c.customer_name, from, to);

    return {
      ...c,
      avg_ticket: c.orders_count > 0 ? Number((c.total_spent / c.orders_count).toFixed(2)) : 0,
      favorite_item: fav ? fav.product_name : '-',
    };
  });

  const salesByPlatform = db.prepare(`
    SELECT COALESCE(platform, 'Presencial') AS platform, COUNT(*) AS count, COALESCE(SUM(total), 0) AS revenue
    FROM sales
    WHERE date(sale_date) BETWEEN date(?) AND date(?)
    GROUP BY COALESCE(platform, 'Presencial')
    ORDER BY revenue DESC
  `).all(from, to);

  res.json({
    period: { from, to },
    topCombos,
    topProducts,
    loyalCustomers,
    salesByPlatform,
  });
});

router.get('/export/materials', (_req, res) => {
  const rows = db.prepare('SELECT * FROM materials ORDER BY name ASC').all();
  const header = ['ID', 'Material', 'Categoria', 'Unidade', 'Estoque Atual', 'Estoque Mínimo', 'Custo Unitário (R$)', 'Valor em Estoque (R$)'];
  const lines = [header.map(csvCell).join(';')];
  for (const r of rows) {
    lines.push([
      r.id,
      r.name,
      r.category,
      r.unit,
      String(r.stock_qty).replace('.', ','),
      String(r.min_stock).replace('.', ','),
      formatNumBR(r.unit_cost),
      formatNumBR(r.stock_qty * r.unit_cost),
    ].map(csvCell).join(';'));
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="jb-lanches-estoque.csv"');
  res.send('\uFEFF' + lines.join('\r\n'));
});

router.get('/export/sales', (req, res) => {
  const def = getMonthRange();
  const from = req.query.from || def.from;
  const to = req.query.to || def.to;
  const sales = db.prepare('SELECT * FROM sales WHERE date(sale_date) BETWEEN date(?) AND date(?) ORDER BY sale_date DESC').all(from, to);
  const itemsStmt = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?');

  const header = ['ID Venda', 'Data/Hora', 'Plataforma', 'Cliente', 'Pagamento', 'Itens', 'Subtotal (R$)', 'Desconto (R$)', 'Total (R$)', 'Custo Estimado (R$)', 'Lucro Bruto (R$)'];
  const lines = [header.map(csvCell).join(';')];
  for (const s of sales) {
    const items = itemsStmt.all(s.id).map((i) => `${i.quantity}x ${i.product_name}`).join(' | ');
    lines.push([
      s.id,
      s.sale_date,
      s.platform || 'Presencial',
      s.customer_name || '-',
      s.payment_method,
      items,
      formatNumBR(s.subtotal),
      formatNumBR(s.discount_amount),
      formatNumBR(s.total),
      formatNumBR(s.estimated_cost),
      formatNumBR(s.total - s.estimated_cost),
    ].map(csvCell).join(';'));
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="jb-lanches-vendas-${from}-a-${to}.csv"`);
  res.send('\uFEFF' + lines.join('\r\n'));
});

router.get('/export/expenses', (req, res) => {
  const def = getMonthRange();
  const from = req.query.from || def.from;
  const to = req.query.to || def.to;
  const rows = db.prepare('SELECT * FROM expenses WHERE date(expense_date) BETWEEN date(?) AND date(?) ORDER BY expense_date DESC').all(from, to);

  const header = ['ID', 'Data', 'Descrição', 'Categoria', 'Tipo', 'Valor (R$)', 'Pago', 'Observação'];
  const lines = [header.map(csvCell).join(';')];
  for (const r of rows) {
    lines.push([
      r.id,
      r.expense_date,
      r.description,
      r.category,
      r.expense_type,
      formatNumBR(r.amount),
      r.paid ? 'Sim' : 'Pendente',
      r.note || '',
    ].map(csvCell).join(';'));
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="jb-lanches-gastos-${from}-a-${to}.csv"`);
  res.send('\uFEFF' + lines.join('\r\n'));
});

module.exports = router;

