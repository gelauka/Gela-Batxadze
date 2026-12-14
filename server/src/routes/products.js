import express from 'express';
import { z } from 'zod';
import { getDb } from '../db.js';
import { parse, pagination, wrap, conflict, notFound, badRequest } from '../http.js';
import { requireAuth } from '../auth.js';
import { requirePerm } from '../permissions.js';
import { audit, diff } from '../audit.js';

const router = express.Router();
router.use(requireAuth);

const UNITS = ['pcs', 'kg', 'g', 'l', 'box', 'pack'];

const nullableText = (max) =>
  z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => (typeof v === 'string' ? v.trim().slice(0, max) || null : null));

const productSchema = z.object({
  sku: z.string().trim().min(1, 'SKU სავალდებულოა').max(60),
  barcode: nullableText(60),
  name: z.string().trim().min(1, 'დასახელება სავალდებულოა').max(200),
  category: nullableText(80),
  unit: z.enum(UNITS).optional(),
  minStock: z.coerce.number().int().min(0).max(1_000_000).optional(),
  costPrice: z.coerce.number().min(0).max(1_000_000_000).optional(),
  salePrice: z.coerce.number().min(0).max(1_000_000_000).optional(),
});

const patchSchema = productSchema.partial();

const SORTS = {
  name: 'p.name COLLATE NOCASE',
  sku: 'p.sku COLLATE NOCASE',
  quantity: 'total_quantity',
  updated_at: 'p.updated_at',
  created_at: 'p.created_at',
};

function uniqueViolation(err) {
  return String(err?.code || '').startsWith('SQLITE_CONSTRAINT');
}

function totalsSubquery() {
  return `(
    SELECT COALESCE(SUM(s.quantity), 0) FROM stock s WHERE s.product_id = p.id
  )`;
}

router.get(
  '/',
  requirePerm('products.view'),
  wrap(async (req, res) => {
    const db = getDb();
    const { page, limit, offset } = pagination(req.query);
    const search = String(req.query.search || '').trim();
    const category = String(req.query.category || '').trim();
    const low = req.query.low === '1' || req.query.low === 'true';
    const sortKey = SORTS[req.query.sort] || SORTS.name;
    const dir = String(req.query.dir || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';

    const where = ['p.deleted_at IS NULL'];
    const params = {};
    if (search) {
      where.push('(p.name LIKE @q OR p.sku LIKE @q OR IFNULL(p.barcode, \'\') LIKE @q)');
      params.q = `%${search}%`;
    }
    if (category) {
      where.push('p.category = @category');
      params.category = category;
    }
    if (low) where.push('p.min_stock > 0 AND total_quantity <= p.min_stock');

    const base = `FROM (SELECT p.*, ${totalsSubquery()} AS total_quantity
                          FROM products p WHERE p.deleted_at IS NULL) p
                  WHERE ${where.join(' AND ')}`;

    const hasParams = Object.keys(params).length > 0;
    const countStmt = db.prepare(`SELECT COUNT(*) AS c ${base}`);
    const total = (hasParams ? countStmt.get(params) : countStmt.get()).c;
    const items = db
      .prepare(
        `SELECT p.* ${base}
         ORDER BY ${sortKey} ${dir}
         LIMIT @limit OFFSET @offset`
      )
      .all({ ...params, limit, offset });

    res.json({ items, total, page, limit });
  })
);

router.get(
  '/meta',
  requirePerm('products.view'),
  wrap(async (req, res) => {
    const db = getDb();
    const categories = db
      .prepare(
        `SELECT DISTINCT category FROM products
         WHERE deleted_at IS NULL AND category IS NOT NULL AND category <> ''
         ORDER BY category COLLATE NOCASE`
      )
      .all()
      .map((r) => r.category);
    res.json({ categories, units: UNITS });
  })
);

/** Barcode / SKU lookup used by the scanner inputs. */
router.get(
  '/lookup',
  requirePerm('products.view'),
  wrap(async (req, res) => {
    const code = String(req.query.code || '').trim();
    if (!code) throw badRequest('შეიყვანეთ ბარკოდი ან კოდი');
    const db = getDb();
    const product = db
      .prepare(
        `SELECT p.*, ${totalsSubquery()} AS total_quantity
         FROM products p
         WHERE p.deleted_at IS NULL AND (p.barcode = @code OR p.sku = @code COLLATE NOCASE)
         LIMIT 1`
      )
      .get({ code });
    if (!product) throw notFound('პროდუქტი ვერ მოიძებნა');
    res.json({ product });
  })
);

router.get(
  '/:id',
  requirePerm('products.view'),
  wrap(async (req, res) => {
    const db = getDb();
    const product = db
      .prepare(
        `SELECT p.*, ${totalsSubquery()} AS total_quantity
         FROM products p WHERE p.id = ? AND p.deleted_at IS NULL`
      )
      .get(req.params.id);
    if (!product) throw notFound('პროდუქტი ვერ მოიძებნა');
    const stock = db
      .prepare(
        `SELECT s.warehouse_id, w.name AS warehouse_name, w.code, s.quantity
         FROM stock s JOIN warehouses w ON w.id = s.warehouse_id
         WHERE s.product_id = ? ORDER BY w.name`
      )
      .all(product.id);
    const movements = db
      .prepare(
        `SELECT m.*, w.name AS warehouse_name
         FROM movements m JOIN warehouses w ON w.id = m.warehouse_id
         WHERE m.product_id = ? ORDER BY m.id DESC LIMIT 20`
      )
      .all(product.id);
    res.json({ product, stock, movements });
  })
);

router.post(
  '/',
  requirePerm('products.write'),
  wrap(async (req, res) => {
    const input = parse(productSchema, req.body);
    const db = getDb();
    try {
      const info = db
        .prepare(
          `INSERT INTO products (sku, barcode, name, category, unit, min_stock, cost_price, sale_price)
           VALUES (@sku, @barcode, @name, @category, @unit, @min_stock, @cost_price, @sale_price)`
        )
        .run({
          sku: input.sku,
          barcode: input.barcode,
          name: input.name,
          category: input.category,
          unit: input.unit || 'pcs',
          min_stock: input.minStock ?? 0,
          cost_price: input.costPrice ?? 0,
          sale_price: input.salePrice ?? 0,
        });
      const product = db.prepare('SELECT * FROM products WHERE id = ?').get(info.lastInsertRowid);
      audit(req, { action: 'product.create', entity: 'product', entityId: product.id, details: product });
      res.status(201).json({ product });
    } catch (err) {
      if (uniqueViolation(err)) throw conflict('ასეთი SKU ან ბარკოდი უკვე არსებობს');
      throw err;
    }
  })
);

router.patch(
  '/:id',
  requirePerm('products.write'),
  wrap(async (req, res) => {
    const input = parse(patchSchema, req.body);
    const db = getDb();
    const before = db
      .prepare('SELECT * FROM products WHERE id = ? AND deleted_at IS NULL')
      .get(req.params.id);
    if (!before) throw notFound('პროდუქტი ვერ მოიძებნა');

    const fields = {
      sku: input.sku ?? before.sku,
      barcode: input.barcode === undefined ? before.barcode : input.barcode,
      name: input.name ?? before.name,
      category: input.category === undefined ? before.category : input.category,
      unit: input.unit ?? before.unit,
      min_stock: input.minStock ?? before.min_stock,
      cost_price: input.costPrice ?? before.cost_price,
      sale_price: input.salePrice ?? before.sale_price,
    };
    try {
      db.prepare(
        `UPDATE products SET sku=@sku, barcode=@barcode, name=@name, category=@category,
           unit=@unit, min_stock=@min_stock, cost_price=@cost_price, sale_price=@sale_price,
           updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
         WHERE id=@id`
      ).run({ ...fields, id: before.id });
    } catch (err) {
      if (uniqueViolation(err)) throw conflict('ასეთი SKU ან ბარკოდი უკვე არსებობს');
      throw err;
    }
    const after = db.prepare('SELECT * FROM products WHERE id = ?').get(before.id);
    audit(req, {
      action: 'product.update',
      entity: 'product',
      entityId: before.id,
      details: diff(before, after),
    });
    res.json({ product: after });
  })
);

router.delete(
  '/:id',
  requirePerm('products.write'),
  wrap(async (req, res) => {
    const db = getDb();
    const product = db
      .prepare('SELECT * FROM products WHERE id = ? AND deleted_at IS NULL')
      .get(req.params.id);
    if (!product) throw notFound('პროდუქტი ვერ მოიძებნა');
    const qty = db
      .prepare('SELECT COALESCE(SUM(quantity),0) AS q FROM stock WHERE product_id = ?')
      .get(product.id).q;
    if (qty > 0) {
      throw badRequest(`პროდუქტს აქვს ნაშთი (${qty}). ჯერ ჩამოწერეთ ან გადაიტანეთ.`);
    }
    db.prepare(
      "UPDATE products SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?"
    ).run(product.id);
    audit(req, { action: 'product.delete', entity: 'product', entityId: product.id, details: product });
    res.json({ ok: true });
  })
);

export default router;
