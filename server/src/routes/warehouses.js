import express from 'express';
import { z } from 'zod';
import { getDb } from '../db.js';
import { parse, wrap, conflict, notFound, badRequest } from '../http.js';
import { requireAuth } from '../auth.js';
import { requirePerm } from '../permissions.js';
import { audit, diff } from '../audit.js';

const router = express.Router();
router.use(requireAuth);

const schema = z.object({
  code: z.string().trim().min(1, 'კოდი სავალდებულოა').max(20),
  name: z.string().trim().min(1, 'დასახელება სავალდებულოა').max(120),
  address: z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => (typeof v === 'string' ? v.trim().slice(0, 240) || null : null)),
  isDefault: z.boolean().optional(),
});

router.get(
  '/',
  requirePerm('warehouses.view'),
  wrap(async (req, res) => {
    const db = getDb();
    const items = db
      .prepare(
        `SELECT w.*,
           (SELECT COUNT(*) FROM stock s WHERE s.warehouse_id = w.id AND s.quantity > 0) AS product_count,
           (SELECT COALESCE(SUM(s.quantity),0) FROM stock s WHERE s.warehouse_id = w.id) AS total_quantity,
           (SELECT COALESCE(SUM(s.quantity * p.cost_price),0)
              FROM stock s JOIN products p ON p.id = s.product_id
              WHERE s.warehouse_id = w.id AND p.deleted_at IS NULL) AS stock_value
         FROM warehouses w ORDER BY w.is_default DESC, w.name COLLATE NOCASE`
      )
      .all();
    res.json({ items });
  })
);

router.post(
  '/',
  requirePerm('warehouses.write'),
  wrap(async (req, res) => {
    const input = parse(schema, req.body);
    const db = getDb();
    try {
      const info = db.transaction(() => {
        if (input.isDefault) db.prepare('UPDATE warehouses SET is_default = 0').run();
        return db
          .prepare('INSERT INTO warehouses (code, name, address, is_default) VALUES (?, ?, ?, ?)')
          .run(input.code.toUpperCase(), input.name, input.address, input.isDefault ? 1 : 0);
      })();
      const warehouse = db.prepare('SELECT * FROM warehouses WHERE id = ?').get(info.lastInsertRowid);
      audit(req, { action: 'warehouse.create', entity: 'warehouse', entityId: warehouse.id, details: warehouse });
      res.status(201).json({ warehouse });
    } catch (err) {
      if (String(err?.code || '').startsWith('SQLITE_CONSTRAINT')) {
        throw conflict('ასეთი კოდის საწყობი უკვე არსებობს');
      }
      throw err;
    }
  })
);

router.patch(
  '/:id',
  requirePerm('warehouses.write'),
  wrap(async (req, res) => {
    const input = parse(schema.partial(), req.body);
    const db = getDb();
    const before = db.prepare('SELECT * FROM warehouses WHERE id = ?').get(req.params.id);
    if (!before) throw notFound('საწყობი ვერ მოიძებნა');
    const next = {
      code: (input.code ?? before.code).toUpperCase(),
      name: input.name ?? before.name,
      address: input.address === undefined ? before.address : input.address,
      is_default: input.isDefault === undefined ? before.is_default : input.isDefault ? 1 : 0,
    };
    try {
      db.transaction(() => {
        if (next.is_default) {
          db.prepare('UPDATE warehouses SET is_default = 0 WHERE id <> ?').run(before.id);
        }
        db.prepare(
          'UPDATE warehouses SET code=@code, name=@name, address=@address, is_default=@is_default WHERE id=@id'
        ).run({ ...next, id: before.id });
      })();
    } catch (err) {
      if (String(err?.code || '').startsWith('SQLITE_CONSTRAINT')) {
        throw conflict('ასეთი კოდის საწყობი უკვე არსებობს');
      }
      throw err;
    }
    const after = db.prepare('SELECT * FROM warehouses WHERE id = ?').get(before.id);
    audit(req, {
      action: 'warehouse.update',
      entity: 'warehouse',
      entityId: before.id,
      details: diff(before, after),
    });
    res.json({ warehouse: after });
  })
);

router.delete(
  '/:id',
  requirePerm('warehouses.write'),
  wrap(async (req, res) => {
    const db = getDb();
    const warehouse = db.prepare('SELECT * FROM warehouses WHERE id = ?').get(req.params.id);
    if (!warehouse) throw notFound('საწყობი ვერ მოიძებნა');
    if (warehouse.is_default) throw badRequest('მთავარი საწყობის წაშლა შეუძლებელია');
    const qty = db
      .prepare('SELECT COALESCE(SUM(quantity),0) AS q FROM stock WHERE warehouse_id = ?')
      .get(warehouse.id).q;
    if (qty > 0) throw badRequest('საწყობში არის ნაშთი — ჯერ გადაიტანეთ ან ჩამოწერეთ');
    const movements = db
      .prepare('SELECT COUNT(*) AS c FROM movements WHERE warehouse_id = ?')
      .get(warehouse.id).c;
    if (movements > 0) {
      throw badRequest('საწყობს აქვს ოპერაციების ისტორია — წაშლა შეუძლებელია');
    }
    db.prepare('DELETE FROM warehouses WHERE id = ?').run(warehouse.id);
    audit(req, { action: 'warehouse.delete', entity: 'warehouse', entityId: warehouse.id, details: warehouse });
    res.json({ ok: true });
  })
);

export default router;
