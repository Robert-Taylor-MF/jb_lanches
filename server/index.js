const express = require('express');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runAutoBackupIfNeeded } = require('./services/backup');

const materialsRoutes = require('./routes/materials');
const productsRoutes = require('./routes/products');
const salesRoutes = require('./routes/sales');
const expensesRoutes = require('./routes/expenses');
const reportsRoutes = require('./routes/reports');
const backupRoutes = require('./routes/backup');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(express.json({ limit: '10mb' }));

function getLocalUrls(port) {
  const nets = os.networkInterfaces();
  const urls = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push(`http://${net.address}:${port}`);
      }
    }
  }
  return urls;
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'JB Lanches API' });
});

app.get('/api/network-info', (_req, res) => {
  res.json({
    port: PORT,
    urls: getLocalUrls(PORT),
  });
});

// Modular API Routes
app.use('/api', materialsRoutes);
app.use('/api', productsRoutes);
app.use('/api', salesRoutes);
app.use('/api', expensesRoutes);
app.use('/api', reportsRoutes);
app.use('/api', backupRoutes);

// Serve uploaded product images
const uploadsDir = path.join(__dirname, '..', 'data', 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
app.use('/uploads', express.static(uploadsDir));

// Serve frontend in production
const clientDist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

// Smart daily auto-backup on startup
const autoBackup = runAutoBackupIfNeeded();
if (autoBackup.created) {
  console.log(`Backup automático diário criado: ${autoBackup.filename}`);
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`JB Lanches rodando em http://localhost:${PORT}`);
  const lanUrls = getLocalUrls(PORT);
  if (lanUrls.length > 0) {
    console.log(`Acesso pelo celular (mesmo Wi-Fi): ${lanUrls.join(' ou ')}`);
  }
  if (process.argv.includes('--open')) {
    const { exec } = require('node:child_process');
    exec(`start "" "http://localhost:${PORT}"`);
  }
});
