const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'jb_lanches.db');
const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    unit TEXT NOT NULL DEFAULT 'un',
    stock_qty REAL NOT NULL DEFAULT 0,
    min_stock REAL NOT NULL DEFAULT 0,
    unit_cost REAL NOT NULL DEFAULT 0,
    category TEXT NOT NULL DEFAULT 'Insumo',
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS stock_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    quantity REAL NOT NULL,
    unit_cost REAL NOT NULL DEFAULT 0,
    note TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Hambúrgueres',
    sale_price REAL NOT NULL DEFAULT 0,
    image_url TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS product_prices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    platform TEXT NOT NULL,
    sale_price REAL NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    UNIQUE(product_id, platform)
  );

  CREATE TABLE IF NOT EXISTS product_materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
    quantity REAL NOT NULL,
    UNIQUE(product_id, material_id)
  );

  CREATE TABLE IF NOT EXISTS sales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_date TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    customer_name TEXT DEFAULT '',
    platform TEXT NOT NULL DEFAULT 'Presencial',
    payment_method TEXT NOT NULL DEFAULT 'Pix',
    subtotal REAL NOT NULL DEFAULT 0,
    discount_type TEXT NOT NULL DEFAULT 'fixed',
    discount_value REAL NOT NULL DEFAULT 0,
    discount_amount REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL DEFAULT 0,
    estimated_cost REAL NOT NULL DEFAULT 0,
    note TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS sale_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
    product_name TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    unit_cost REAL NOT NULL DEFAULT 0,
    total_price REAL NOT NULL
  );

  CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    description TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Outros',
    expense_type TEXT NOT NULL DEFAULT 'Variável',
    amount REAL NOT NULL,
    expense_date TEXT NOT NULL,
    paid INTEGER NOT NULL DEFAULT 1,
    note TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
`);

// Migração segura: adiciona coluna platform em sales se ainda não existir
const salesCols = db.prepare('PRAGMA table_info(sales)').all();
if (!salesCols.some((c) => c.name === 'platform')) {
  db.exec("ALTER TABLE sales ADD COLUMN platform TEXT NOT NULL DEFAULT 'Presencial';");
}

// Migração segura: adiciona coluna image_url em products se ainda não existir
const prodCols = db.prepare('PRAGMA table_info(products)').all();
if (!prodCols.some((c) => c.name === 'image_url')) {
  db.exec("ALTER TABLE products ADD COLUMN image_url TEXT NOT NULL DEFAULT '';");
}

function seedRealMenu() {
  const priceCount = db.prepare('SELECT COUNT(*) as total FROM product_prices').get().total;
  const salesCount = db.prepare('SELECT COUNT(*) as total FROM sales').get().total;

  // Se já existem preços configurados, não sobrescreve
  if (priceCount > 0) return;

  // Se já existem vendas reais, apenas migra os produtos existentes para Presencial
  if (salesCount > 0) {
    const existingProds = db.prepare('SELECT id, sale_price, active FROM products').all();
    const insPrice = db.prepare(
      'INSERT OR IGNORE INTO product_prices (product_id, platform, sale_price, active) VALUES (?, ?, ?, ?)'
    );
    for (const p of existingProds) {
      insPrice.run(p.id, 'Presencial', p.sale_price, p.active);
      insPrice.run(p.id, '99', p.sale_price, 0);
      insPrice.run(p.id, 'iFood', p.sale_price, 0);
    }
    return;
  }

  // Limpa catálogo de exemplo anterior (sem vendas) para cadastrar o cardápio real das imagens
  db.exec('BEGIN');
  try {
    db.exec(`
      DELETE FROM product_materials;
      DELETE FROM product_prices;
      DELETE FROM products;
      DELETE FROM stock_movements;
      DELETE FROM materials;
    `);

    const insMat = db.prepare(
      'INSERT INTO materials (name, unit, stock_qty, min_stock, unit_cost, category) VALUES (?, ?, ?, ?, ?, ?)'
    );

    const pao = insMat.run('Pão de Hambúrguer', 'un', 60, 20, 1.00, 'Insumo').lastInsertRowid;
    const carne = insMat.run('Carne de Hambúrguer', 'un', 60, 20, 2.20, 'Insumo').lastInsertRowid;
    const ovo = insMat.run('Ovo', 'un', 60, 18, 0.70, 'Insumo').lastInsertRowid;
    const queijo = insMat.run('Queijo (fatia)', 'fatia', 80, 20, 0.65, 'Insumo').lastInsertRowid;
    const presunto = insMat.run('Presunto (fatia)', 'fatia', 80, 20, 0.50, 'Insumo').lastInsertRowid;
    const alface = insMat.run('Alface (porção)', 'porção', 60, 15, 0.25, 'Insumo').lastInsertRowid;
    const calabresa = insMat.run('Calabresa (porção)', 'porção', 40, 10, 1.40, 'Insumo').lastInsertRowid;
    const bacon = insMat.run('Bacon (porção)', 'porção', 40, 10, 1.80, 'Insumo').lastInsertRowid;
    const salgado = insMat.run('Salgadinho Variado', 'un', 300, 80, 0.35, 'Insumo').lastInsertRowid;
    const nuggets = insMat.run('Nugget de Frango', 'un', 80, 20, 0.55, 'Insumo').lastInsertRowid;
    const anelCebola = insMat.run('Anel de Cebola', 'un', 80, 20, 0.60, 'Insumo').lastInsertRowid;
    const batata = insMat.run('Batata Frita (porção 100g)', 'porção', 60, 15, 1.80, 'Insumo').lastInsertRowid;
    const cheddar = insMat.run('Cheddar Cremoso (porção)', 'porção', 40, 10, 1.20, 'Molho').lastInsertRowid;
    const molho = insMat.run('Molho (Ketchup / Maionese Temperada)', 'un', 100, 30, 0.45, 'Molho').lastInsertRowid;
    const embalagemLanche = insMat.run('Embalagem Lanche / Papel', 'un', 100, 25, 0.35, 'Embalagem').lastInsertRowid;
    const embalagemCombo = insMat.run('Caixa / Embalagem Combo', 'un', 40, 10, 1.50, 'Embalagem').lastInsertRowid;

    // Bebidas
    const coca2l = insMat.run('Coca Cola 2L', 'un', 12, 4, 8.50, 'Bebida').lastInsertRowid;
    const cocaZero2l = insMat.run('Coca Cola Zero 2L', 'un', 8, 3, 8.50, 'Bebida').lastInsertRowid;
    const guarana2l = insMat.run('Guaraná Antártica 2L', 'un', 12, 4, 7.80, 'Bebida').lastInsertRowid;
    const coca15 = insMat.run('Coca Cola 1,5L', 'un', 12, 4, 6.80, 'Bebida').lastInsertRowid;
    const cocaZero15 = insMat.run('Coca Cola Zero 1,5L', 'un', 8, 3, 6.80, 'Bebida').lastInsertRowid;
    const guarana15 = insMat.run('Guaraná Antártica 1,5L', 'un', 12, 4, 6.20, 'Bebida').lastInsertRowid;
    const guaravita = insMat.run('Guaravita', 'un', 24, 8, 1.10, 'Bebida').lastInsertRowid;

    const insProd = db.prepare(
      'INSERT INTO products (name, category, sale_price, active) VALUES (?, ?, ?, 1)'
    );
    const insPrice = db.prepare(
      'INSERT INTO product_prices (product_id, platform, sale_price, active) VALUES (?, ?, ?, ?)'
    );
    const insRecipe = db.prepare(
      'INSERT INTO product_materials (product_id, material_id, quantity) VALUES (?, ?, ?)'
    );

    function addMenuItem({ name, category, pricePresencial, price99 = null, priceIfood = null, recipe = [] }) {
      const prodId = insProd.run(name, category, pricePresencial).lastInsertRowid;
      insPrice.run(prodId, 'Presencial', pricePresencial, 1);
      insPrice.run(prodId, '99', price99 ?? pricePresencial, price99 !== null ? 1 : 0);
      insPrice.run(prodId, 'iFood', priceIfood ?? (price99 ?? pricePresencial), priceIfood !== null ? 1 : 0);
      for (const [matId, qty] of recipe) {
        insRecipe.run(prodId, matId, qty);
      }
      return prodId;
    }

    // ========== LANCHES (Presencial + 99) ==========
    addMenuItem({
      name: 'Hambúrguer',
      category: 'Hambúrgueres',
      pricePresencial: 8.00,
      price99: 11.00,
      recipe: [[pao, 1], [carne, 1], [queijo, 1], [presunto, 1], [alface, 1], [molho, 2], [embalagemLanche, 1]],
    });
    addMenuItem({
      name: 'X-Egg',
      category: 'Hambúrgueres',
      pricePresencial: 10.00,
      price99: 13.00,
      recipe: [[pao, 1], [carne, 1], [ovo, 1], [queijo, 1], [presunto, 1], [alface, 1], [molho, 2], [embalagemLanche, 1]],
    });
    addMenuItem({
      name: 'X-Calabresa',
      category: 'Hambúrgueres',
      pricePresencial: 12.00,
      price99: 15.00,
      recipe: [[pao, 1], [carne, 1], [ovo, 1], [queijo, 1], [presunto, 1], [alface, 1], [calabresa, 1], [molho, 2], [embalagemLanche, 1]],
    });
    addMenuItem({
      name: 'X-Bacon',
      category: 'Hambúrgueres',
      pricePresencial: 13.00,
      price99: 16.00,
      recipe: [[pao, 1], [carne, 1], [ovo, 1], [queijo, 1], [presunto, 1], [alface, 1], [bacon, 1], [molho, 2], [embalagemLanche, 1]],
    });
    addMenuItem({
      name: 'X-Tudo',
      category: 'Hambúrgueres',
      pricePresencial: 15.00,
      price99: 18.00,
      recipe: [[pao, 1], [carne, 1], [ovo, 1], [queijo, 1], [presunto, 1], [alface, 1], [bacon, 1], [calabresa, 1], [molho, 2], [embalagemLanche, 1]],
    });
    addMenuItem({
      name: 'X-Duplo',
      category: 'Hambúrgueres',
      pricePresencial: 20.00,
      price99: 23.00,
      recipe: [[pao, 1], [carne, 2], [ovo, 2], [queijo, 2], [presunto, 1], [alface, 1], [bacon, 1], [calabresa, 1], [molho, 2], [embalagemLanche, 1]],
    });
    addMenuItem({
      name: 'X-Triplo',
      category: 'Hambúrgueres',
      pricePresencial: 25.00,
      price99: 28.00,
      recipe: [[pao, 1], [carne, 3], [ovo, 3], [queijo, 3], [presunto, 1], [alface, 1], [bacon, 1], [calabresa, 1], [molho, 2], [embalagemLanche, 1]],
    });

    // ========== COMBOS (Presencial + 99) ==========
    function comboRecipe(xEggCount, salgadosCount, nuggetsCount, aneisCount, batataPorcoes = 2) {
      return [
        [pao, xEggCount],
        [carne, xEggCount],
        [ovo, xEggCount],
        [queijo, xEggCount],
        [presunto, xEggCount],
        [alface, xEggCount],
        [salgado, salgadosCount],
        [nuggets, nuggetsCount],
        [anelCebola, aneisCount],
        [batata, batataPorcoes],
        [cheddar, 1],
        [calabresa, 1],
        [molho, 2],
        [embalagemCombo, 1],
      ];
    }

    addMenuItem({ name: 'Combo Individual', category: 'Combos', pricePresencial: 25.00, price99: 30.00, recipe: comboRecipe(1, 15, 1, 1, 1) });
    addMenuItem({ name: 'Combo Casal', category: 'Combos', pricePresencial: 45.00, price99: 50.00, recipe: comboRecipe(2, 20, 2, 2, 2) });
    addMenuItem({ name: 'Combo Trio', category: 'Combos', pricePresencial: 55.00, price99: 65.00, recipe: comboRecipe(3, 30, 3, 3, 2) });
    addMenuItem({ name: 'Combo Família', category: 'Combos', pricePresencial: 80.00, price99: 90.00, recipe: comboRecipe(4, 40, 4, 4, 3) });
    addMenuItem({ name: 'Combo Família 2.0', category: 'Combos', pricePresencial: 90.00, price99: 100.00, recipe: comboRecipe(5, 50, 5, 5, 3) });
    addMenuItem({ name: 'Combo Super', category: 'Combos', pricePresencial: 110.00, price99: 120.00, recipe: comboRecipe(6, 60, 6, 6, 4) });
    addMenuItem({ name: 'Combo Mega', category: 'Combos', pricePresencial: 150.00, price99: 160.00, recipe: comboRecipe(8, 80, 8, 8, 4) });
    addMenuItem({ name: 'Combo Super Mega', category: 'Combos', pricePresencial: 190.00, price99: 200.00, recipe: comboRecipe(12, 120, 12, 12, 5) });

    // ========== PETISCOS (Presencial) ==========
    addMenuItem({ name: 'Cento Salgado', category: 'Petiscos', pricePresencial: 60.00, recipe: [[salgado, 100], [embalagemCombo, 1]] });
    addMenuItem({ name: 'Cada 10 Salgados', category: 'Petiscos', pricePresencial: 6.00, recipe: [[salgado, 10], [embalagemLanche, 1]] });
    addMenuItem({ name: 'Batata Individual', category: 'Petiscos', pricePresencial: 6.00, recipe: [[batata, 1], [embalagemLanche, 1]] });
    addMenuItem({ name: 'Batata Média', category: 'Petiscos', pricePresencial: 15.00, recipe: [[batata, 2], [embalagemCombo, 1]] });
    addMenuItem({ name: 'Batata Grande', category: 'Petiscos', pricePresencial: 25.00, recipe: [[batata, 4], [embalagemCombo, 1]] });

    // ========== BEBIDAS (Presencial) ==========
    addMenuItem({ name: 'Coca Cola 2L', category: 'Bebidas', pricePresencial: 13.00, recipe: [[coca2l, 1]] });
    addMenuItem({ name: 'Coca Cola Zero 2L', category: 'Bebidas', pricePresencial: 13.00, recipe: [[cocaZero2l, 1]] });
    addMenuItem({ name: 'Guaraná Antártica 2L', category: 'Bebidas', pricePresencial: 13.00, recipe: [[guarana2l, 1]] });
    addMenuItem({ name: 'Coca Cola 1,5L', category: 'Bebidas', pricePresencial: 10.00, recipe: [[coca15, 1]] });
    addMenuItem({ name: 'Coca Cola Zero 1,5L', category: 'Bebidas', pricePresencial: 10.00, recipe: [[cocaZero15, 1]] });
    addMenuItem({ name: 'Guaraná Antártica 1,5L', category: 'Bebidas', pricePresencial: 10.00, recipe: [[guarana15, 1]] });
    addMenuItem({ name: 'Guaravita', category: 'Bebidas', pricePresencial: 2.00, recipe: [[guaravita, 1]] });

    // Gastos de exemplo iniciais se ainda não houver nenhum
    const expCount = db.prepare('SELECT COUNT(*) as total FROM expenses').get().total;
    if (expCount === 0) {
      const today = new Date().toISOString().slice(0, 10);
      const insertExp = db.prepare(
        'INSERT INTO expenses (description, category, expense_type, amount, expense_date, paid, note) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );
      insertExp.run('Aluguel do Ponto (Exemplo)', 'Aluguel', 'Fixo', 1200.00, today, 1, 'Edite ou remova conforme seu valor real');
      insertExp.run('Conta de Energia / Luz (Exemplo)', 'Energia (Luz)', 'Fixo', 280.00, today, 1, 'Previsão mensal de energia');
      insertExp.run('Diária Ajudante Fim de Semana (Exemplo)', 'Diárias / Mão de Obra', 'Diária/Mensalidade', 100.00, today, 1, 'Exemplo de diária');
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

seedRealMenu();

function assignDefaultMenuImages() {
  const imageByName = {
    'Hambúrguer': '/menu/hamburguer.jpg',
    'X-Egg': '/menu/x-egg.jpg',
    'X-Calabresa': '/menu/x-egg.jpg',
    'X-Bacon': '/menu/x-tudo.jpg',
    'X-Tudo': '/menu/x-tudo.jpg',
    'X-Duplo': '/menu/x-duplo.jpg',
    'X-Triplo': '/menu/x-duplo.jpg',
  };
  const imageByCategory = {
    Combos: '/menu/combo.jpg',
    Petiscos: '/menu/petiscos.jpg',
    Bebidas: '/menu/bebidas.jpg',
    Hambúrgueres: '/menu/hamburguer.jpg',
  };

  const rows = db.prepare("SELECT id, name, category, image_url FROM products WHERE COALESCE(image_url, '') = ''").all();
  const upd = db.prepare('UPDATE products SET image_url = ? WHERE id = ?');
  for (const r of rows) {
    const img = imageByName[r.name] || imageByCategory[r.category] || '';
    if (img) upd.run(img, r.id);
  }
}

assignDefaultMenuImages();

module.exports = { db, dbPath };
