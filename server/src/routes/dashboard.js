import express from 'express';
import { getDb } from '../db.js';
import { wrap } from '../http.js';
import { requireAuth } from '../auth.js';
import { requirePerm } from '../permissions.js';

const router = express.Router();
router.use(requireAuth);

router.get(
  '/',
  requirePerm('dashboard.view'),
  wrap(async (req, res) => {
    const db = getDb();
    const warehouseId = req.query.warehouseId ? Number(req.query.warehouseId) : null;

    const productCount = db
      .prepare('SELECT COUNT(*) AS c FROM products WHERE deleted_at IS NULL')
      .get().c;
    const warehouseCount = db.prepare('SELECT COUNT(*) AS c FROM warehouses').get().c;
    const totals = db
      .prepare(
        `SELECT COALESCE(SUM(s.quantity),0) AS units,
                COALESCE(SUM(s.quantity * p.cost_price),0) AS value
         FROM stock s JOIN products p ON p.id = s.product_id
         WHERE p.deleted_at IS NULL ${warehouseId ? 'AND s.warehouse_id = ?' : ''}`
      )
      .get(...(warehouseId ? [warehouseId] : []));

    // The aggregate must not be aliased "quantity": the joined stock table has a
    // real column by that name, which would shadow the alias inside HAVING.
    const lowStock = db
      .prepare(
        `SELECT p.id, p.name, p.sku, p.min_stock, p.unit,
                COALESCE(SUM(s.quantity),0) AS on_hand
         FROM products p LEFT JOIN stock s ON s.product_id = p.id
         WHERE p.deleted_at IS NULL AND p.min_stock > 0
         GROUP BY p.id
         HAVING on_hand <= p.min_stock
         ORDER BY (p.min_stock - on_hand) DESC
         LIMIT 8`
      )
      .all();

    const lowStockCount = db
      .prepare(
        `SELECT COUNT(*) AS c FROM (
           SELECT p.id, COALESCE(SUM(s.quantity),0) AS on_hand, p.min_stock
           FROM products p LEFT JOIN stock s ON s.product_id = p.id
           WHERE p.deleted_at IS NULL AND p.min_stock > 0
           GROUP BY p.id HAVING on_hand <= p.min_stock)`
      )
      .get().c;

    const pendingOrders = db
      .prepare("SELECT COUNT(*) AS c FROM purchase_orders WHERE status IN ('draft','ordered')")
      .get().c;

    const today = db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN quantity > 0 THEN quantity ELSE 0 END),0) AS in_qty,
           COALESCE(SUM(CASE WHEN quantity < 0 THEN -quantity ELSE 0 END),0) AS out_qty,
           COUNT(*) AS operations
         FROM movements
         WHERE created_at >= strftime('%Y-%m-%dT00:00:00.000Z','now')`
      )
      .get();

    const recent = db
      .prepare(
        `SELECT m.id, m.type, m.quantity, m.reference, m.created_at, m.user_name,
                p.name AS product_name, p.sku, p.unit, w.name AS warehouse_name
         FROM movements m
         JOIN products p ON p.id = m.product_id
         JOIN warehouses w ON w.id = m.warehouse_id
         ORDER BY m.id DESC LIMIT 8`
      )
      .all();

    const series = db
      .prepare(
        `WITH days(day) AS (
           SELECT strftime('%Y-%m-%d','now', '-' || (n) || ' days')
           FROM (SELECT 0 AS n UNION SELECT 1 UNION SELECT 2 UNION SELECT 3 UNION SELECT 4
                 UNION SELECT 5 UNION SELECT 6 UNION SELECT 7 UNION SELECT 8 UNION SELECT 9
                 UNION SELECT 10 UNION SELECT 11 UNION SELECT 12 UNION SELECT 13)
         )
         SELECT days.day AS day,
           COALESCE(SUM(CASE WHEN m.quantity > 0 THEN m.quantity ELSE 0 END),0) AS inbound,
           COALESCE(SUM(CASE WHEN m.quantity < 0 THEN -m.quantity ELSE 0 END),0) AS outbound
         FROM days
         LEFT JOIN movements m ON substr(m.created_at,1,10) = days.day
         GROUP BY days.day ORDER BY days.day`
      )
      .all();

    const byWarehouse = db
      .prepare(
        `SELECT w.id, w.name,
                COALESCE(SUM(s.quantity),0) AS units,
                COALESCE(SUM(s.quantity * p.cost_price),0) AS value
         FROM warehouses w
         LEFT JOIN stock s ON s.warehouse_id = w.id
         LEFT JOIN products p ON p.id = s.product_id AND p.deleted_at IS NULL
         GROUP BY w.id ORDER BY units DESC`
      )
      .all();

    res.json({
      stats: {
        productCount,
        warehouseCount,
        stockUnits: totals.units,
        stockValue: totals.value,
        lowStockCount,
        pendingOrders,
        todayIn: today.in_qty,
        todayOut: today.out_qty,
        todayOperations: today.operations,
      },
      lowStock,
      recent,
      series,
      byWarehouse,
    });
  })
);

export default router;
