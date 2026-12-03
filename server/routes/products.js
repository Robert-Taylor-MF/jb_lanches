const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const { db } = require('../db');

const router = express.Router();
const PLATFORMS = ['Presencial', '99', 'iFood'];
const UPLOADS_DIR = path.join(__dirname, '..', '..', 'data', 'uploads');

router.post('/upload-image', (req, res) => {
  const { filename = 'produto.png', dataUrl = '' } = req.body || {};
  const match = String(dataUrl).match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/i);
  if (!match) {
    return res.status(400).json({ error: 'Formato de imagem inválido. Envie PNG, JPG ou WEBP.' });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const safeBase = path.basename(filename, path.extname(filename)).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32) || 'img';
  const outName = `${Date.now()}-${safeBase}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, outName), Buffer.from(match[2], 'base64'));
  res.status(201).json({ url: `/uploads/${outName}` });
});

function getProductsWithRecipes() {
  const products = db.prepare('SELECT * FROM products ORDER BY active DESC, category ASC, name ASC').all();
  const pricesRows = db.prepare('SELECT * FROM product_prices').all();
  const recipes = db.prepare(`
    SELECT pm.*, m.name AS material_name, m.unit, m.unit_cost, m.stock_qty
    FROM product_materials pm
    JOIN materials m ON m.id = pm.material_id
    ORDER BY m.name ASC
  `).all();

  const recipeMap = new Map();
  for (const r of recipes) {
    if (!recipeMap.has(r.product_id)) recipeMap.set(r.product_id, []);
    recipeMap.get(r.product_id).push(r);
  }

  const priceMap = new Map();
  for (const pr of pricesRows) {
    if (!priceMap.has(pr.product_id)) priceMap.set(pr.product_id, {});
    priceMap.get(pr.product_id)[pr.platform] = {
      sale_price: pr.sale_price,
      active: Boolean(pr.active),
    };
  }

  return products.map((p) => {
    const recipe = recipeMap.get(p.id) || [];
    const estimated_cost = recipe.reduce((acc, item) => acc + item.quantity * item.unit_cost, 0);
    const prices = {};
    const existingPrices = priceMap.get(p.id) || {};
    for (const plat of PLATFORMS) {
      prices[plat] = existingPrices[plat] || {
        sale_price: p.sale_price,
        active: plat === 'Presencial' ? Boolean(p.active) : false,
      };
    }

    const basePrice = prices.Presencial?.sale_price ?? p.sale_price;
    const margin_value = basePrice - estimated_cost;
    const margin_percent = basePrice > 0 ? (margin_value / basePrice) * 100 : 0;
    return {
      ...p,
      prices,
      recipe,
      estimated_cost: Number(estimated_cost.toFixed(2)),
      margin_value: Number(margin_value.toFixed(2)),
      margin_percent: Number(margin_percent.toFixed(1)),
    };
  });
}

router.get('/products', (_req, res) => {
  res.json(getProductsWithRecipes());
});

router.post('/products', (req, res) => {
  const { name, category = 'Hambúrgueres', sale_price = 0, image_url = '', active = 1, prices = null, recipe = [] } = req.body;
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Nome do produto é obrigatório.' });
  }

  const basePrice = prices?.Presencial?.sale_price !== undefined ? Number(prices.Presencial.sale_price) : (Number(sale_price) || 0);

  db.exec('BEGIN');
  try {
    const result = db.prepare(
      'INSERT INTO products (name, category, sale_price, image_url, active) VALUES (?, ?, ?, ?, ?)'
    ).run(String(name).trim(), category, basePrice, String(image_url || '').trim(), active ? 1 : 0);
    const productId = result.lastInsertRowid;

    const insPrice = db.prepare(
      'INSERT INTO product_prices (product_id, platform, sale_price, active) VALUES (?, ?, ?, ?)'
    );
    for (const plat of PLATFORMS) {
      const cfg = prices?.[plat];
      insPrice.run(
        productId,
        plat,
        cfg ? Number(cfg.sale_price) || 0 : basePrice,
        cfg ? (cfg.active ? 1 : 0) : (plat === 'Presencial' ? 1 : 0)
      );
    }

    const insertRecipe = db.prepare(
      'INSERT INTO product_materials (product_id, material_id, quantity) VALUES (?, ?, ?)'
    );
    for (const item of recipe) {
      if (item.material_id && Number(item.quantity) > 0) {
        insertRecipe.run(productId, Number(item.material_id), Number(item.quantity));
      }
    }
    db.exec('COMMIT');
    const all = getProductsWithRecipes();
    res.status(201).json(all.find((p) => p.id === Number(productId)));
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

router.put('/products/:id', (req, res) => {
  const id = Number(req.params.id);
  const { name, category, sale_price, image_url, active, prices, recipe } = req.body;
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Produto não encontrado.' });

  const basePrice = prices?.Presencial?.sale_price !== undefined
    ? Number(prices.Presencial.sale_price)
    : (sale_price !== undefined ? Number(sale_price) : existing.sale_price);

  db.exec('BEGIN');
  try {
    db.prepare(
      'UPDATE products SET name = ?, category = ?, sale_price = ?, image_url = ?, active = ? WHERE id = ?'
    ).run(
      name !== undefined ? String(name).trim() : existing.name,
      category !== undefined ? category : existing.category,
      basePrice,
      image_url !== undefined ? String(image_url || '').trim() : (existing.image_url || ''),
      active !== undefined ? (active ? 1 : 0) : existing.active,
      id
    );

    if (prices && typeof prices === 'object') {
      const upsertPrice = db.prepare(`
        INSERT INTO product_prices (product_id, platform, sale_price, active)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(product_id, platform) DO UPDATE SET
          sale_price = excluded.sale_price,
          active = excluded.active
      `);
      for (const plat of PLATFORMS) {
        if (prices[plat]) {
          upsertPrice.run(
            id,
            plat,
            Number(prices[plat].sale_price) || 0,
            prices[plat].active ? 1 : 0
          );
        }
      }
    }

    if (Array.isArray(recipe)) {
      db.prepare('DELETE FROM product_materials WHERE product_id = ?').run(id);
      const insertRecipe = db.prepare(
        'INSERT INTO product_materials (product_id, material_id, quantity) VALUES (?, ?, ?)'
      );
      for (const item of recipe) {
        if (item.material_id && Number(item.quantity) > 0) {
          insertRecipe.run(id, Number(item.material_id), Number(item.quantity));
        }
      }
    }

    db.exec('COMMIT');
    const all = getProductsWithRecipes();
    res.json(all.find((p) => p.id === id));
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

router.delete('/products/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM products WHERE id = ?').run(id);
  res.json({ ok: true });
});

module.exports = router;
