import express from 'express';
import { getDb } from '../db.js';
import { wrap, badRequest } from '../http.js';
import { requireAuth } from '../auth.js';
import { requirePerm } from '../permissions.js';
import { buildXlsx, streamPdf, labels, formatMoney } from '../services/exports.js';

const router = express.Router();
router.use(requireAuth);

const KINDS = ['stock', 'low-stock', 'movements', 'purchases'];

function stockRows(db, filters, L) {
  const params = {};
  let clause = 'p.deleted_at IS NULL';
  if (filters.warehouseId) {
    clause += ' AND s.warehouse_id = @warehouseId';
    params.warehouseId = filters.warehouseId;
  }
  const rows = db
    .prepare(
      `SELECT p.sku, p.name, IFNULL(p.category,'') AS category, w.name AS warehouse,
              s.quantity, p.unit, p.cost_price AS cost,
              ROUND(s.quantity * p.cost_price, 2) AS value
       FROM stock s
       JOIN products p ON p.id = s.product_id
       JOIN warehouses w ON w.id = s.warehouse_id
       WHERE ${clause} AND s.quantity <> 0
       ORDER BY p.name COLLATE NOCASE`
    )
    .all(params)
    .map((r) => ({ ...r, unit: L.units[r.unit] || r.unit }));

  const columns = [
    { key: 'sku', label: L.sku, weight: 1 },
    { key: 'name', label: L.name, weight: 2.4 },
    { key: 'category', label: L.category, weight: 1.2 },
    { key: 'warehouse', label: L.warehouse, weight: 1.4 },
    { key: 'quantity', label: L.quantity, weight: 0.9, align: 'right' },
    { key: 'unit', label: L.unit, weight: 0.7 },
    { key: 'cost', label: L.cost, weight: 1, align: 'right' },
    { key: 'value', label: L.value, weight: 1.1, align: 'right' },
  ];
  const totalQty = rows.reduce((s, r) => s + r.quantity, 0);
  const totalValue = rows.reduce((s, r) => s + r.value, 0);
  return {
    columns,
    rows,
    totals: { label: L.total_row, quantity: totalQty, value: totalValue.toFixed(2) },
    summary: { rows: rows.length, quantity: totalQty, value: totalValue },
  };
}

function lowStockRows(db, filters, L) {
  const rows = db
    .prepare(
      // `on_hand` rather than `quantity`: the stock table owns a real `quantity`
      // column, which would shadow an alias of that name inside HAVING.
      `SELECT p.sku, p.name, COALESCE(SUM(s.quantity),0) AS on_hand, p.min_stock,
              (p.min_stock - COALESCE(SUM(s.quantity),0)) AS deficit, p.unit
       FROM products p LEFT JOIN stock s ON s.product_id = p.id
       WHERE p.deleted_at IS NULL AND p.min_stock > 0
       GROUP BY p.id
       HAVING on_hand <= p.min_stock
       ORDER BY deficit DESC`
    )
    .all()
    .map((r) => ({
      ...r,
      quantity: r.on_hand,
      unit: L.units[r.unit] || r.unit,
    }));
  const columns = [
    { key: 'sku', label: L.sku, weight: 1 },
    { key: 'name', label: L.name, weight: 2.6 },
    { key: 'quantity', label: L.quantity, weight: 1, align: 'right' },
    { key: 'min_stock', label: L.min_stock, weight: 1, align: 'right' },
    { key: 'deficit', label: L.deficit, weight: 1, align: 'right' },
    { key: 'unit', label: L.unit, weight: 0.8 },
  ];
  return {
    columns,
    rows,
    totals: { label: L.total_row, quantity: rows.length },
    summary: { rows: rows.length },
  };
}

function movementRows(db, filters, L) {
  const params = {};
  const where = ['1=1'];
  if (filters.from) {
    where.push('m.created_at >= @from');
    params.from = filters.from;
  }
  if (filters.to) {
    where.push('m.created_at <= @to');
    params.to = filters.to;
  }
  if (filters.warehouseId) {
    where.push('m.warehouse_id = @warehouseId');
    params.warehouseId = filters.warehouseId;
  }
  const rows = db
    .prepare(
      `SELECT substr(m.created_at,1,10) AS created_at, m.type, p.sku, p.name,
              w.name AS warehouse, m.quantity, IFNULL(m.user_name,'') AS user_name,
              IFNULL(m.reference,'') AS reference, IFNULL(m.note,'') AS note
       FROM movements m
       JOIN products p ON p.id = m.product_id
       JOIN warehouses w ON w.id = m.warehouse_id
       WHERE ${where.join(' AND ')}
       ORDER BY m.id DESC LIMIT 5000`
    )
    .all(params)
    .map((r) => ({ ...r, type: L.types[r.type] || r.type }));
  const columns = [
    { key: 'created_at', label: L.created_at, weight: 1.1 },
    { key: 'type', label: L.type, weight: 1 },
    { key: 'sku', label: L.sku, weight: 1 },
    { key: 'name', label: L.name, weight: 2 },
    { key: 'warehouse', label: L.warehouse, weight: 1.3 },
    { key: 'quantity', label: L.quantity, weight: 0.9, align: 'right' },
    { key: 'user_name', label: L.user_name, weight: 1.2 },
    { key: 'reference', label: L.reference, weight: 1.2 },
  ];
  const inbound = rows.filter((r) => r.quantity > 0).reduce((s, r) => s + r.quantity, 0);
  const outbound = rows.filter((r) => r.quantity < 0).reduce((s, r) => s - r.quantity, 0);
  return {
    columns,
    rows,
    totals: { label: L.total_row, quantity: `${inbound} / -${outbound}` },
    summary: { rows: rows.length, inbound, outbound },
  };
}

function purchaseRows(db, filters, L) {
  const params = {};
  const where = ['1=1'];
  if (filters.from) {
    where.push('o.created_at >= @from');
    params.from = filters.from;
  }
  if (filters.to) {
    where.push('o.created_at <= @to');
    params.to = filters.to;
  }
  const rows = db
    .prepare(
      `SELECT o.number, substr(o.created_at,1,10) AS created_at, s.name AS supplier,
              w.name AS warehouse, o.status,
              (SELECT COUNT(*) FROM purchase_order_items i WHERE i.order_id = o.id) AS items,
              o.total
       FROM purchase_orders o
       JOIN suppliers s ON s.id = o.supplier_id
       JOIN warehouses w ON w.id = o.warehouse_id
       WHERE ${where.join(' AND ')}
       ORDER BY o.id DESC LIMIT 5000`
    )
    .all(params)
    .map((r) => ({ ...r, status: L.statuses[r.status] || r.status }));
  const columns = [
    { key: 'number', label: L.number, weight: 1.2 },
    { key: 'created_at', label: L.created_at, weight: 1 },
    { key: 'supplier', label: L.supplier, weight: 2 },
    { key: 'warehouse', label: L.warehouse, weight: 1.4 },
    { key: 'status', label: L.status, weight: 1 },
    { key: 'items', label: L.items, weight: 0.8, align: 'right' },
    { key: 'total', label: L.total, weight: 1.1, align: 'right' },
  ];
  const total = rows.reduce((s, r) => s + Number(r.total || 0), 0);
  return {
    columns,
    rows,
    totals: { label: L.total_row, total: total.toFixed(2) },
    summary: { rows: rows.length, total },
  };
}

router.get(
  '/:kind',
  requirePerm('reports.view'),
  wrap(async (req, res) => {
    const kind = req.params.kind;
    if (!KINDS.includes(kind)) throw badRequest('ანგარიშის ტიპი უცნობია');
    const lang = req.query.lang === 'en' ? 'en' : 'ka';
    const L = labels(lang);
    const db = getDb();
    const filters = {
      from: req.query.from ? String(req.query.from) : null,
      to: req.query.to ? String(req.query.to) : null,
      warehouseId: req.query.warehouseId ? Number(req.query.warehouseId) : null,
    };

    const built =
      kind === 'stock'
        ? stockRows(db, filters, L)
        : kind === 'low-stock'
        ? lowStockRows(db, filters, L)
        : kind === 'movements'
        ? movementRows(db, filters, L)
        : purchaseRows(db, filters, L);

    const format = String(req.query.format || 'json').toLowerCase();
    if (format === 'json') {
      return res.json({ kind, ...built, generatedAt: new Date().toISOString() });
    }

    const date = new Date().toISOString().slice(0, 10);
    const titleMap = {
      stock: L.report_stock,
      'low-stock': L.report_low_stock,
      movements: L.report_movements,
      purchases: L.report_purchases,
    };
    const base = `${kind}-report-${date}`;
    const meta = [`${L.generated}: ${new Date().toLocaleString(lang === 'en' ? 'en-GB' : 'ka-GE')}`];
    if (filters.from || filters.to) {
      meta.push(`${filters.from || '…'} → ${filters.to || '…'}`);
    }
    if (req.user) meta.push(`${L.by}: ${req.user.name}`);

    if (format === 'xlsx') {
      const buffer = buildXlsx({
        sheetName: titleMap[kind],
        columns: built.columns,
        rows: built.rows,
        totals: built.totals,
      });
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${base}.xlsx"`);
      return res.send(buffer);
    }

    if (format === 'pdf') {
      return streamPdf(res, {
        filename: `${base}.pdf`,
        title: titleMap[kind],
        subtitle: '',
        columns: built.columns,
        rows: built.rows,
        totals: built.totals,
        meta,
      });
    }

    throw badRequest('ფორმატი უცნობია');
  })
);

/** Small summary used by the reports screen cards. */
router.get(
  '/',
  requirePerm('reports.view'),
  wrap(async (req, res) => {
    const db = getDb();
    const L = labels('ka');
    const stock = stockRows(db, { warehouseId: null }, L);
    const low = lowStockRows(db, {}, L);
    res.json({
      stock: stock.summary,
      lowStock: low.summary,
    });
  })
);

export default router;
