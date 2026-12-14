import express from 'express';
import { z } from 'zod';
import { getDb } from '../db.js';
import { parse, pagination, wrap, notFound, badRequest } from '../http.js';
import { requireAuth } from '../auth.js';
import { requirePerm } from '../permissions.js';
import { audit } from '../audit.js';
import { receiveOrIssue } from '../services/stock.js';

const router = express.Router();
router.use(requireAuth);

const itemSchema = z.object({
  productId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().positive().max(1_000_000),
  unitCost: z.coerce.number().min(0).max(1_000_000_000).default(0),
});

const createSchema = z.object({
  supplierId: z.coerce.number().int().positive(),
  warehouseId: z.coerce.number().int().positive(),
  expectedAt: z.string().trim().max(30).optional().nullable(),
  note: z.string().trim().max(300).optional().nullable(),
  status: z.enum(['draft', 'ordered']).optional(),
  items: z.array(itemSchema).min(1, 'დაამატეთ მინიმუმ ერთი პოზიცია').max(200),
});

function nextNumber(db) {
  const year = new Date().getFullYear();
  const row = db
    .prepare('SELECT COUNT(*) AS c FROM purchase_orders WHERE number LIKE ?')
    .get(`PO-${year}-%`);
  return `PO-${year}-${String(row.c + 1).padStart(4, '0')}`;
}

function loadOrder(db, id) {
  const order = db
    .prepare(
      `SELECT o.*, s.name AS supplier_name, w.name AS warehouse_name, u.name AS user_name
       FROM purchase_orders o
       JOIN suppliers s ON s.id = o.supplier_id
       JOIN warehouses w ON w.id = o.warehouse_id
       LEFT JOIN users u ON u.id = o.user_id
       WHERE o.id = ?`
    )
    .get(id);
  if (!order) throw notFound('შეკვეთა ვერ მოიძებნა');
  const items = db
    .prepare(
      `SELECT i.*, p.name AS product_name, p.sku, p.unit
       FROM purchase_order_items i JOIN products p ON p.id = i.product_id
       WHERE i.order_id = ? ORDER BY i.id`
    )
    .all(order.id);
  return { ...order, items };
}

router.get(
  '/',
  requirePerm('purchases.view'),
  wrap(async (req, res) => {
    const db = getDb();
    const { page, limit, offset } = pagination(req.query);
    const where = ['1=1'];
    const params = {};
    if (req.query.status) {
      where.push('o.status = @status');
      params.status = String(req.query.status);
    }
    if (req.query.supplierId) {
      where.push('o.supplier_id = @supplierId');
      params.supplierId = Number(req.query.supplierId);
    }
    if (req.query.search) {
      where.push('(o.number LIKE @q OR s.name LIKE @q)');
      params.q = `%${String(req.query.search).trim()}%`;
    }
    const clause = where.join(' AND ');
    const total = db
      .prepare(
        `SELECT COUNT(*) AS c FROM purchase_orders o JOIN suppliers s ON s.id = o.supplier_id WHERE ${clause}`
      )
      .get(params).c;
    const items = db
      .prepare(
        `SELECT o.*, s.name AS supplier_name, w.name AS warehouse_name,
           (SELECT COUNT(*) FROM purchase_order_items i WHERE i.order_id = o.id) AS item_count
         FROM purchase_orders o
         JOIN suppliers s ON s.id = o.supplier_id
         JOIN warehouses w ON w.id = o.warehouse_id
         WHERE ${clause}
         ORDER BY o.id DESC LIMIT @limit OFFSET @offset`
      )
      .all({ ...params, limit, offset });
    res.json({ items, total, page, limit });
  })
);

router.get(
  '/:id',
  requirePerm('purchases.view'),
  wrap(async (req, res) => {
    res.json({ order: loadOrder(getDb(), req.params.id) });
  })
);

router.post(
  '/',
  requirePerm('purchases.write'),
  wrap(async (req, res) => {
    const input = parse(createSchema, req.body);
    const db = getDb();
    const total = input.items.reduce((sum, i) => sum + i.quantity * i.unitCost, 0);
    const create = db.transaction(() => {
      const supplier = db.prepare('SELECT id FROM suppliers WHERE id = ?').get(input.supplierId);
      if (!supplier) throw badRequest('მომწოდებელი ვერ მოიძებნა');
      const warehouse = db.prepare('SELECT id FROM warehouses WHERE id = ?').get(input.warehouseId);
      if (!warehouse) throw badRequest('საწყობი ვერ მოიძებნა');

      let info;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          info = db
            .prepare(
              `INSERT INTO purchase_orders (number, supplier_id, warehouse_id, status, expected_at, note, total, user_id)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              nextNumber(db),
              input.supplierId,
              input.warehouseId,
              input.status || 'draft',
              input.expectedAt || null,
              input.note || null,
              total,
              req.user.id
            );
          break;
        } catch (err) {
          if (!String(err?.code || '').includes('UNIQUE') || attempt === 2) throw err;
        }
      }
      const orderId = info.lastInsertRowid;
      const insertItem = db.prepare(
        'INSERT INTO purchase_order_items (order_id, product_id, quantity, unit_cost) VALUES (?, ?, ?, ?)'
      );
      for (const item of input.items) {
        const product = db
          .prepare('SELECT id FROM products WHERE id = ? AND deleted_at IS NULL')
          .get(item.productId);
        if (!product) throw badRequest('პროდუქტი ვერ მოიძებნა');
        insertItem.run(orderId, item.productId, item.quantity, item.unitCost);
      }
      return orderId;
    });
    const orderId = create();
    audit(req, { action: 'purchase.create', entity: 'purchase_order', entityId: orderId, details: input });
    res.status(201).json({ order: loadOrder(db, orderId) });
  })
);

router.patch(
  '/:id',
  requirePerm('purchases.write'),
  wrap(async (req, res) => {
    const schema = z.object({
      status: z.enum(['draft', 'ordered', 'cancelled']).optional(),
      expectedAt: z.string().trim().max(30).optional().nullable(),
      note: z.string().trim().max(300).optional().nullable(),
      items: z.array(itemSchema).min(1).max(200).optional(),
    });
    const input = parse(schema, req.body);
    const db = getDb();
    const order = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(req.params.id);
    if (!order) throw notFound('შეკვეთა ვერ მოიძებნა');
    if (order.status === 'received') throw badRequest('მიღებული შეკვეთის შეცვლა შეუძლებელია');
    if (input.items && order.status !== 'draft') {
      throw badRequest('პოზიციების შეცვლა მხოლოდ დრაფტშია შესაძლებელი');
    }
    if (input.status === 'cancelled' && order.status === 'cancelled') {
      throw badRequest('შეკვეთა უკვე გაუქმებულია');
    }

    const run = db.transaction(() => {
      if (input.items) {
        db.prepare('DELETE FROM purchase_order_items WHERE order_id = ?').run(order.id);
        const insertItem = db.prepare(
          'INSERT INTO purchase_order_items (order_id, product_id, quantity, unit_cost) VALUES (?, ?, ?, ?)'
        );
        for (const item of input.items) {
          insertItem.run(order.id, item.productId, item.quantity, item.unitCost);
        }
        const total = input.items.reduce((sum, i) => sum + i.quantity * i.unitCost, 0);
        db.prepare('UPDATE purchase_orders SET total = ? WHERE id = ?').run(total, order.id);
      }
      db.prepare(
        `UPDATE purchase_orders SET status=@status, expected_at=@expected_at, note=@note WHERE id=@id`
      ).run({
        status: input.status ?? order.status,
        expected_at: input.expectedAt === undefined ? order.expected_at : input.expectedAt,
        note: input.note === undefined ? order.note : input.note,
        id: order.id,
      });
    });
    run();
    audit(req, {
      action: 'purchase.update',
      entity: 'purchase_order',
      entityId: order.id,
      details: { status: input.status, items: input.items?.length },
    });
    res.json({ order: loadOrder(db, order.id) });
  })
);

/** Receive the outstanding quantities into stock (idempotent per order). */
router.post(
  '/:id/receive',
  requirePerm('purchases.receive'),
  wrap(async (req, res) => {
    const db = getDb();
    const order = loadOrder(db, req.params.id);
    if (order.status === 'received') throw badRequest('შეკვეთა უკვე მიღებულია');
    if (order.status === 'cancelled') throw badRequest('გაუქმებული შეკვეთა ვერ მიიღება');

    const outstanding = order.items.filter((i) => i.quantity - i.received_quantity > 0);
    if (!outstanding.length) throw badRequest('მისაღები რაოდენობა არ არის');

    const run = db.transaction(() => {
      receiveOrIssue(db, {
        type: 'in',
        warehouseId: order.warehouse_id,
        lines: outstanding.map((i) => ({
          productId: i.product_id,
          quantity: i.quantity - i.received_quantity,
          unitCost: i.unit_cost,
        })),
        reference: order.number,
        note: `შესყიდვა — ${order.supplier_name}`,
        user: req.user,
      });
      const updateItem = db.prepare(
        'UPDATE purchase_order_items SET received_quantity = quantity WHERE id = ?'
      );
      for (const item of outstanding) updateItem.run(item.id);
      db.prepare(
        "UPDATE purchase_orders SET status='received', received_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?"
      ).run(order.id);
    });
    run();
    audit(req, {
      action: 'purchase.receive',
      entity: 'purchase_order',
      entityId: order.id,
      details: { number: order.number, lines: outstanding.length },
    });
    res.json({ order: loadOrder(db, order.id) });
  })
);

router.delete(
  '/:id',
  requirePerm('purchases.write'),
  wrap(async (req, res) => {
    const db = getDb();
    const order = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(req.params.id);
    if (!order) throw notFound('შეკვეთა ვერ მოიძებნა');
    if (order.status !== 'draft') throw badRequest('წაშლა მხოლოდ დრაფტისთვისაა შესაძლებელი');
    db.prepare('DELETE FROM purchase_orders WHERE id = ?').run(order.id);
    audit(req, { action: 'purchase.delete', entity: 'purchase_order', entityId: order.id, details: order });
    res.json({ ok: true });
  })
);

export default router;
