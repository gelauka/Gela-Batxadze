import express from 'express';
import { z } from 'zod';
import { getDb } from '../db.js';
import { parse, pagination, wrap } from '../http.js';
import { requireAuth } from '../auth.js';
import { requirePerm } from '../permissions.js';
import { audit } from '../audit.js';
import { receiveOrIssue, transferStock, stocktake } from '../services/stock.js';

const router = express.Router();
router.use(requireAuth);

const lineSchema = z.object({
  productId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().positive().max(1_000_000),
  unitCost: z.coerce.number().min(0).max(1_000_000_000).optional().nullable(),
});

const movementSchema = z.object({
  type: z.enum(['in', 'out']),
  warehouseId: z.coerce.number().int().positive(),
  reference: z.string().trim().max(60).optional().nullable(),
  note: z.string().trim().max(300).optional().nullable(),
  lines: z.array(lineSchema).min(1, 'დაამატეთ მინიმუმ ერთი პროდუქტი').max(200),
});

const transferSchema = z.object({
  fromWarehouseId: z.coerce.number().int().positive(),
  toWarehouseId: z.coerce.number().int().positive(),
  note: z.string().trim().max(300).optional().nullable(),
  lines: z.array(lineSchema).min(1).max(200),
});

const stocktakeSchema = z.object({
  warehouseId: z.coerce.number().int().positive(),
  note: z.string().trim().max(300).optional().nullable(),
  lines: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        counted: z.coerce.number().int().min(0).max(1_000_000),
      })
    )
    .min(1)
    .max(500),
});

/** Stock levels, optionally narrowed to one warehouse. */
router.get(
  '/',
  requirePerm('stock.view'),
  wrap(async (req, res) => {
    const db = getDb();
    const warehouseId = req.query.warehouseId ? Number(req.query.warehouseId) : null;
    const search = String(req.query.search || '').trim();
    const params = {};
    const where = ['p.deleted_at IS NULL'];
    if (warehouseId) {
      where.push('s.warehouse_id = @warehouseId');
      params.warehouseId = warehouseId;
    }
    if (search) {
      where.push("(p.name LIKE @q OR p.sku LIKE @q OR IFNULL(p.barcode,'') LIKE @q)");
      params.q = `%${search}%`;
    }
    const items = db
      .prepare(
        `SELECT p.id AS product_id, p.sku, p.name, p.unit, p.min_stock, p.cost_price,
                w.id AS warehouse_id, w.name AS warehouse_name, s.quantity, s.updated_at
         FROM stock s
         JOIN products p ON p.id = s.product_id
         JOIN warehouses w ON w.id = s.warehouse_id
         WHERE ${where.join(' AND ')}
         ORDER BY p.name COLLATE NOCASE`
      )
      .all(params);
    res.json({ items });
  })
);

router.get(
  '/movements',
  requirePerm('stock.view'),
  wrap(async (req, res) => {
    const db = getDb();
    const { page, limit, offset } = pagination(req.query);
    const where = ['1=1'];
    const params = {};
    if (req.query.type) {
      where.push('m.type = @type');
      params.type = String(req.query.type);
    }
    if (req.query.warehouseId) {
      where.push('m.warehouse_id = @warehouseId');
      params.warehouseId = Number(req.query.warehouseId);
    }
    if (req.query.productId) {
      where.push('m.product_id = @productId');
      params.productId = Number(req.query.productId);
    }
    if (req.query.from) {
      where.push('m.created_at >= @from');
      params.from = String(req.query.from);
    }
    if (req.query.to) {
      where.push('m.created_at <= @to');
      params.to = String(req.query.to);
    }
    if (req.query.search) {
      where.push("(p.name LIKE @q OR p.sku LIKE @q OR IFNULL(m.reference,'') LIKE @q)");
      params.q = `%${String(req.query.search).trim()}%`;
    }
    const clause = where.join(' AND ');
    const total = db
      .prepare(
        `SELECT COUNT(*) AS c FROM movements m JOIN products p ON p.id = m.product_id WHERE ${clause}`
      )
      .get(params).c;
    const items = db
      .prepare(
        `SELECT m.*, p.name AS product_name, p.sku, w.name AS warehouse_name
         FROM movements m
         JOIN products p ON p.id = m.product_id
         JOIN warehouses w ON w.id = m.warehouse_id
         WHERE ${clause}
         ORDER BY m.id DESC
         LIMIT @limit OFFSET @offset`
      )
      .all({ ...params, limit, offset });
    res.json({ items, total, page, limit });
  })
);

router.post(
  '/movements',
  requirePerm('stock.write'),
  wrap(async (req, res) => {
    const input = parse(movementSchema, req.body);
    const db = getDb();
    const created = receiveOrIssue(db, {
      type: input.type,
      warehouseId: input.warehouseId,
      lines: input.lines,
      reference: input.reference,
      note: input.note,
      user: req.user,
    });
    audit(req, {
      action: input.type === 'in' ? 'stock.receive' : 'stock.issue',
      entity: 'movement',
      entityId: created.map((c) => c.id).join(','),
      details: { warehouseId: input.warehouseId, reference: input.reference, lines: input.lines },
    });
    res.status(201).json({ created: created.length, lines: created });
  })
);

router.post(
  '/transfers',
  requirePerm('stock.write'),
  wrap(async (req, res) => {
    const input = parse(transferSchema, req.body);
    const db = getDb();
    const result = transferStock(db, {
      fromWarehouseId: input.fromWarehouseId,
      toWarehouseId: input.toWarehouseId,
      lines: input.lines,
      note: input.note,
      user: req.user,
    });
    audit(req, {
      action: 'stock.transfer',
      entity: 'movement',
      entityId: result.reference,
      details: input,
    });
    res.status(201).json(result);
  })
);

router.post(
  '/stocktakes',
  requirePerm('stock.write'),
  wrap(async (req, res) => {
    const input = parse(stocktakeSchema, req.body);
    const db = getDb();
    const result = stocktake(db, {
      warehouseId: input.warehouseId,
      lines: input.lines,
      note: input.note,
      user: req.user,
    });
    audit(req, {
      action: 'stock.stocktake',
      entity: 'movement',
      entityId: input.warehouseId,
      details: { adjusted: result.adjusted, unchanged: result.unchanged },
    });
    res.status(201).json(result);
  })
);

export default router;
