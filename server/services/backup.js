const fs = require('node:fs');
const path = require('node:path');
const { db } = require('../db');
const { getTodayStr } = require('../utils/formatters');

const BACKUPS_DIR = path.join(__dirname, '..', '..', 'data', 'backups');
const MAX_AUTO_BACKUPS = 10;

function ensureBackupsDir() {
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
}

function createBackupPayload(kind = 'manual') {
  return {
    app: 'jb-lanches',
    version: 1,
    kind,
    exportedAt: new Date().toISOString(),
    materials: db.prepare('SELECT * FROM materials').all(),
    stock_movements: db.prepare('SELECT * FROM stock_movements').all(),
    products: db.prepare('SELECT * FROM products').all(),
    product_prices: db.prepare('SELECT * FROM product_prices').all(),
    product_materials: db.prepare('SELECT * FROM product_materials').all(),
    sales: db.prepare('SELECT * FROM sales').all(),
    sale_items: db.prepare('SELECT * FROM sale_items').all(),
    expenses: db.prepare('SELECT * FROM expenses').all(),
  };
}

function pruneOldAutoBackups() {
  ensureBackupsDir();
  const autoFiles = fs
    .readdirSync(BACKUPS_DIR)
    .filter((f) => f.startsWith('auto-') && f.endsWith('.json'))
    .sort()
    .reverse();

  for (const oldFile of autoFiles.slice(MAX_AUTO_BACKUPS)) {
    fs.unlinkSync(path.join(BACKUPS_DIR, oldFile));
  }
}

function runAutoBackupIfNeeded() {
  ensureBackupsDir();
  const today = getTodayStr();
  const filename = `auto-${today}.json`;
  const target = path.join(BACKUPS_DIR, filename);

  if (!fs.existsSync(target)) {
    const payload = createBackupPayload('auto');
    fs.writeFileSync(target, JSON.stringify(payload, null, 2), 'utf8');
    pruneOldAutoBackups();
    return { created: true, filename };
  }
  return { created: false, filename };
}

function saveSnapshot(prefix = 'manual') {
  ensureBackupsDir();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `${prefix}-${stamp}.json`;
  const payload = createBackupPayload(prefix);
  fs.writeFileSync(path.join(BACKUPS_DIR, filename), JSON.stringify(payload, null, 2), 'utf8');
  if (prefix === 'auto') pruneOldAutoBackups();
  return { filename, payload };
}

function listBackups() {
  ensureBackupsDir();
  const files = fs
    .readdirSync(BACKUPS_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .reverse();

  return files.map((filename) => {
    const fullPath = path.join(BACKUPS_DIR, filename);
    const stat = fs.statSync(fullPath);
    return {
      filename,
      kind: filename.startsWith('auto-') ? 'Automático' : filename.startsWith('pre-restore-') ? 'Pré-Restauração' : 'Manual',
      sizeBytes: stat.size,
      createdAt: stat.mtime.toISOString(),
    };
  });
}

function readBackupFile(filename) {
  const safeName = path.basename(filename);
  const fullPath = path.join(BACKUPS_DIR, safeName);
  if (!fs.existsSync(fullPath)) {
    throw new Error('Arquivo de backup não encontrado.');
  }
  return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
}

function restoreBackupPayload(payload) {
  if (!payload || !Array.isArray(payload.materials) || !Array.isArray(payload.products)) {
    throw new Error('Arquivo de backup inválido ou corrompido.');
  }

  // Segurança: cria um ponto de restauração antes de sobrescrever os dados atuais
  saveSnapshot('pre-restore');

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN');
  try {
    db.exec(`
      DELETE FROM sale_items;
      DELETE FROM sales;
      DELETE FROM product_materials;
      DELETE FROM product_prices;
      DELETE FROM products;
      DELETE FROM stock_movements;
      DELETE FROM materials;
      DELETE FROM expenses;
    `);

    const insMat = db.prepare(
      'INSERT INTO materials (id, name, unit, stock_qty, min_stock, unit_cost, category, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const m of payload.materials || []) {
      insMat.run(m.id, m.name, m.unit, m.stock_qty, m.min_stock, m.unit_cost, m.category, m.updated_at || new Date().toISOString());
    }

    const insMov = db.prepare(
      'INSERT INTO stock_movements (id, material_id, type, quantity, unit_cost, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const mv of payload.stock_movements || []) {
      insMov.run(mv.id, mv.material_id, mv.type, mv.quantity, mv.unit_cost || 0, mv.note || '', mv.created_at || new Date().toISOString());
    }

    const insProd = db.prepare(
      'INSERT INTO products (id, name, category, sale_price, image_url, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const p of payload.products || []) {
      insProd.run(p.id, p.name, p.category, p.sale_price, p.image_url || '', p.active ?? 1, p.created_at || new Date().toISOString());
    }

    const insPrice = db.prepare(
      'INSERT INTO product_prices (id, product_id, platform, sale_price, active) VALUES (?, ?, ?, ?, ?)'
    );
    for (const pr of payload.product_prices || []) {
      insPrice.run(pr.id, pr.product_id, pr.platform, pr.sale_price, pr.active ?? 1);
    }

    const insPm = db.prepare(
      'INSERT INTO product_materials (id, product_id, material_id, quantity) VALUES (?, ?, ?, ?)'
    );
    for (const pm of payload.product_materials || []) {
      insPm.run(pm.id, pm.product_id, pm.material_id, pm.quantity);
    }

    const insSale = db.prepare(
      'INSERT INTO sales (id, sale_date, customer_name, payment_method, subtotal, discount_type, discount_value, discount_amount, total, estimated_cost, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const s of payload.sales || []) {
      insSale.run(
        s.id,
        s.sale_date,
        s.customer_name || '',
        s.payment_method || 'Pix',
        s.subtotal || 0,
        s.discount_type || 'fixed',
        s.discount_value || 0,
        s.discount_amount || 0,
        s.total || 0,
        s.estimated_cost || 0,
        s.note || '',
        s.created_at || s.sale_date
      );
    }

    const insSi = db.prepare(
      'INSERT INTO sale_items (id, sale_id, product_id, product_name, quantity, unit_price, unit_cost, total_price) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const si of payload.sale_items || []) {
      insSi.run(si.id, si.sale_id, si.product_id, si.product_name, si.quantity, si.unit_price, si.unit_cost || 0, si.total_price);
    }

    const insExp = db.prepare(
      'INSERT INTO expenses (id, description, category, expense_type, amount, expense_date, paid, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const e of payload.expenses || []) {
      insExp.run(e.id, e.description, e.category, e.expense_type, e.amount, e.expense_date, e.paid ?? 1, e.note || '', e.created_at || new Date().toISOString());
    }

    db.exec('COMMIT');
    db.exec('PRAGMA foreign_keys = ON;');
  } catch (err) {
    db.exec('ROLLBACK');
    db.exec('PRAGMA foreign_keys = ON;');
    throw err;
  }
}

module.exports = {
  BACKUPS_DIR,
  createBackupPayload,
  runAutoBackupIfNeeded,
  saveSnapshot,
  listBackups,
  readBackupFile,
  restoreBackupPayload,
};

