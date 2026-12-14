import express from 'express';
import { getDb } from '../db.js';
import { pagination, wrap } from '../http.js';
import { requireAuth } from '../auth.js';
import { requirePerm } from '../permissions.js';

const router = express.Router();
router.use(requireAuth);

router.get(
  '/',
  requirePerm('audit.view'),
  wrap(async (req, res) => {
    const db = getDb();
    const { page, limit, offset } = pagination(req.query);
    const where = ['1=1'];
    const params = {};
    if (req.query.entity) {
      where.push('a.entity = @entity');
      params.entity = String(req.query.entity);
    }
    if (req.query.action) {
      where.push('a.action LIKE @action');
      params.action = `%${String(req.query.action)}%`;
    }
    if (req.query.userId) {
      where.push('a.user_id = @userId');
      params.userId = Number(req.query.userId);
    }
    if (req.query.from) {
      where.push('a.created_at >= @from');
      params.from = String(req.query.from);
    }
    if (req.query.to) {
      where.push('a.created_at <= @to');
      params.to = String(req.query.to);
    }
    if (req.query.search) {
      where.push("(IFNULL(a.user_name,'') LIKE @q OR IFNULL(a.entity_id,'') LIKE @q OR a.action LIKE @q)");
      params.q = `%${String(req.query.search).trim()}%`;
    }
    const clause = where.join(' AND ');
    const total = db.prepare(`SELECT COUNT(*) AS c FROM audit_log a WHERE ${clause}`).get(params).c;
    const items = db
      .prepare(
        `SELECT a.* FROM audit_log a WHERE ${clause} ORDER BY a.id DESC LIMIT @limit OFFSET @offset`
      )
      .all({ ...params, limit, offset })
      .map((row) => {
        let details = null;
        if (row.details) {
          try {
            details = JSON.parse(row.details);
          } catch {
            details = row.details;
          }
        }
        return { ...row, details };
      });
    res.json({ items, total, page, limit });
  })
);

router.get(
  '/meta',
  requirePerm('audit.view'),
  wrap(async (req, res) => {
    const db = getDb();
    const entities = db
      .prepare('SELECT DISTINCT entity FROM audit_log ORDER BY entity')
      .all()
      .map((r) => r.entity);
    const actions = db
      .prepare('SELECT DISTINCT action FROM audit_log ORDER BY action')
      .all()
      .map((r) => r.action);
    res.json({ entities, actions });
  })
);

export default router;
