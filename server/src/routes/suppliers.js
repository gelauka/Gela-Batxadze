import express from 'express';
import { z } from 'zod';
import { getDb } from '../db.js';
import { parse, wrap, notFound, badRequest } from '../http.js';
import { requireAuth } from '../auth.js';
import { requirePerm } from '../permissions.js';
import { audit, diff } from '../audit.js';

const router = express.Router();
router.use(requireAuth);

const optionalText = (max) =>
  z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => (typeof v === 'string' ? v.trim().slice(0, max) || null : null));

const schema = z.object({
  name: z.string().trim().min(1, 'დასახელება სავალდებულოა').max(160),
  contactPerson: optionalText(120),
  phone: optionalText(40),
  email: optionalText(160),
  address: optionalText(240),
  taxId: optionalText(40),
  note: optionalText(400),
});

router.get(
  '/',
  requirePerm('suppliers.view'),
  wrap(async (req, res) => {
    const db = getDb();
    const search = String(req.query.search || '').trim();
    const params = {};
    let where = '1=1';
    if (search) {
      where += " AND (s.name LIKE @q OR IFNULL(s.contact_person,'') LIKE @q OR IFNULL(s.phone,'') LIKE @q)";
      params.q = `%${search}%`;
    }
    const items = db
      .prepare(
        `SELECT s.*,
           (SELECT COUNT(*) FROM purchase_orders o WHERE o.supplier_id = s.id) AS order_count,
           (SELECT COALESCE(SUM(o.total),0) FROM purchase_orders o
             WHERE o.supplier_id = s.id AND o.status = 'received') AS purchased_total
         FROM suppliers s WHERE ${where} ORDER BY s.name COLLATE NOCASE`
      )
      .all(params);
    res.json({ items });
  })
);

router.post(
  '/',
  requirePerm('suppliers.write'),
  wrap(async (req, res) => {
    const input = parse(schema, req.body);
    const db = getDb();
    const info = db
      .prepare(
        `INSERT INTO suppliers (name, contact_person, phone, email, address, tax_id, note)
         VALUES (@name, @contact_person, @phone, @email, @address, @tax_id, @note)`
      )
      .run({
        name: input.name,
        contact_person: input.contactPerson,
        phone: input.phone,
        email: input.email,
        address: input.address,
        tax_id: input.taxId,
        note: input.note,
      });
    const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(info.lastInsertRowid);
    audit(req, { action: 'supplier.create', entity: 'supplier', entityId: supplier.id, details: supplier });
    res.status(201).json({ supplier });
  })
);

router.patch(
  '/:id',
  requirePerm('suppliers.write'),
  wrap(async (req, res) => {
    const input = parse(schema.partial(), req.body);
    const db = getDb();
    const before = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(req.params.id);
    if (!before) throw notFound('მომწოდებელი ვერ მოიძებნა');
    db.prepare(
      `UPDATE suppliers SET name=@name, contact_person=@contact_person, phone=@phone,
         email=@email, address=@address, tax_id=@tax_id, note=@note WHERE id=@id`
    ).run({
      name: input.name ?? before.name,
      contact_person: input.contactPerson === undefined ? before.contact_person : input.contactPerson,
      phone: input.phone === undefined ? before.phone : input.phone,
      email: input.email === undefined ? before.email : input.email,
      address: input.address === undefined ? before.address : input.address,
      tax_id: input.taxId === undefined ? before.tax_id : input.taxId,
      note: input.note === undefined ? before.note : input.note,
      id: before.id,
    });
    const after = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(before.id);
    audit(req, {
      action: 'supplier.update',
      entity: 'supplier',
      entityId: before.id,
      details: diff(before, after),
    });
    res.json({ supplier: after });
  })
);

router.delete(
  '/:id',
  requirePerm('suppliers.write'),
  wrap(async (req, res) => {
    const db = getDb();
    const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(req.params.id);
    if (!supplier) throw notFound('მომწოდებელი ვერ მოიძებნა');
    const orders = db
      .prepare('SELECT COUNT(*) AS c FROM purchase_orders WHERE supplier_id = ?')
      .get(supplier.id).c;
    if (orders > 0) throw badRequest('მომწოდებელს აქვს შეკვეთები — წაშლა შეუძლებელია');
    db.prepare('DELETE FROM suppliers WHERE id = ?').run(supplier.id);
    audit(req, { action: 'supplier.delete', entity: 'supplier', entityId: supplier.id, details: supplier });
    res.json({ ok: true });
  })
);

export default router;
