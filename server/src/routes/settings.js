import express from 'express';
import { getDb, DB_FILE } from '../db.js';
import { wrap, notFound } from '../http.js';
import { requireAuth } from '../auth.js';
import { requirePerm } from '../permissions.js';
import { audit } from '../audit.js';
import { loadDemo, purgeDemo, demoCounts } from '../services/demo.js';
import {
  createBackup,
  listBackups,
  backupPath,
  deleteBackup,
  databaseSize,
} from '../services/backups.js';

const router = express.Router();
router.use(requireAuth);

// Everything here is administrator-only: requirePerm() with a permission no
// other role holds means only the wildcard role passes.
const adminOnly = requirePerm('settings.manage');

router.get(
  '/overview',
  adminOnly,
  wrap(async (req, res) => {
    const db = getDb();
    const counts = {
      products: db.prepare('SELECT COUNT(*) AS c FROM products WHERE deleted_at IS NULL').get().c,
      warehouses: db.prepare('SELECT COUNT(*) AS c FROM warehouses').get().c,
      suppliers: db.prepare('SELECT COUNT(*) AS c FROM suppliers').get().c,
      orders: db.prepare('SELECT COUNT(*) AS c FROM purchase_orders').get().c,
      movements: db.prepare('SELECT COUNT(*) AS c FROM movements').get().c,
      users: db.prepare('SELECT COUNT(*) AS c FROM users WHERE active = 1').get().c,
      audit: db.prepare('SELECT COUNT(*) AS c FROM audit_log').get().c,
    };
    res.json({
      counts,
      demo: demoCounts(db),
      backups: listBackups(),
      database: { file: DB_FILE, size: databaseSize() },
      version: process.env.APP_VERSION || '1.0.0',
    });
  })
);

router.post(
  '/demo',
  adminOnly,
  wrap(async (req, res) => {
    const db = getDb();
    const result = loadDemo(db, req.user);
    audit(req, { action: 'demo.load', entity: 'system', details: result });
    res.status(result.created ? 201 : 200).json(result);
  })
);

router.delete(
  '/demo',
  adminOnly,
  wrap(async (req, res) => {
    const db = getDb();
    const result = purgeDemo(db);
    audit(req, { action: 'demo.purge', entity: 'system', details: result });
    res.json(result);
  })
);

router.get(
  '/backups',
  adminOnly,
  wrap(async (req, res) => {
    res.json({ items: listBackups() });
  })
);

router.post(
  '/backups',
  adminOnly,
  wrap(async (req, res) => {
    const db = getDb();
    const name = await createBackup(db);
    audit(req, { action: 'backup.create', entity: 'system', entityId: name });
    res.status(201).json({ name, items: listBackups() });
  })
);

router.get(
  '/backups/:name',
  adminOnly,
  wrap(async (req, res) => {
    const full = backupPath(req.params.name);
    if (!full) throw notFound('სარეზერვო ასლი ვერ მოიძებნა');
    audit(req, { action: 'backup.download', entity: 'system', entityId: req.params.name });
    res.download(full, req.params.name);
  })
);

router.delete(
  '/backups/:name',
  adminOnly,
  wrap(async (req, res) => {
    if (!deleteBackup(req.params.name)) throw notFound('სარეზერვო ასლი ვერ მოიძებნა');
    audit(req, { action: 'backup.delete', entity: 'system', entityId: req.params.name });
    res.json({ ok: true, items: listBackups() });
  })
);

export default router;
