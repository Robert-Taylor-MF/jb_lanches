const express = require('express');
const {
  createBackupPayload,
  saveSnapshot,
  listBackups,
  readBackupFile,
  restoreBackupPayload,
} = require('../services/backup');
const { getTodayStr } = require('../utils/formatters');

const router = express.Router();

router.get('/backups', (_req, res) => {
  res.json({
    backups: listBackups(),
  });
});

router.post('/backups/snapshot', (_req, res) => {
  const { filename } = saveSnapshot('manual');
  res.status(201).json({ ok: true, filename, backups: listBackups() });
});

router.post('/backups/restore', (req, res) => {
  try {
    const { filename, payload } = req.body;
    const data = filename ? readBackupFile(filename) : payload;
    restoreBackupPayload(data);
    res.json({ ok: true, message: 'Backup restaurado com sucesso!', backups: listBackups() });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/backups/download/:filename', (req, res) => {
  try {
    const data = readBackupFile(req.params.filename);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${req.params.filename}"`);
    res.send(JSON.stringify(data, null, 2));
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

router.get('/export/backup', (_req, res) => {
  const backup = createBackupPayload('download');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="jb-lanches-backup-${getTodayStr()}.json"`);
  res.send(JSON.stringify(backup, null, 2));
});

module.exports = router;

