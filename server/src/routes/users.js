import express from 'express';
import { z } from 'zod';
import { getDb } from '../db.js';
import { parse, wrap, notFound, badRequest, conflict } from '../http.js';
import { requireAuth } from '../auth.js';
import { requirePerm, ROLES } from '../permissions.js';
import { audit } from '../audit.js';
import { hashPassword } from '../password.js';

const router = express.Router();
router.use(requireAuth);

const createSchema = z.object({
  name: z.string().trim().min(2, 'სახელი სავალდებულოა').max(120),
  email: z.string().trim().email('ელფოსტა არასწორია').max(160),
  password: z.string().min(8, 'მინიმუმ 8 სიმბოლო').max(200),
  role: z.enum(ROLES),
});

const patchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  role: z.enum(ROLES).optional(),
  active: z.boolean().optional(),
});

const resetSchema = z.object({
  password: z.string().min(8, 'მინიმუმ 8 სიმბოლო').max(200),
});

function activeAdmins(db, excludeId = null) {
  return db
    .prepare(
      `SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND active = 1 ${excludeId ? 'AND id <> ?' : ''}`
    )
    .get(...(excludeId ? [excludeId] : [])).c;
}

router.get(
  '/',
  requirePerm('users.view'),
  wrap(async (req, res) => {
    const db = getDb();
    const items = db
      .prepare(
        `SELECT id, name, email, role, active, must_change_password, created_at, last_login_at
         FROM users ORDER BY active DESC, name COLLATE NOCASE`
      )
      .all();
    res.json({ items, roles: ROLES });
  })
);

router.post(
  '/',
  requirePerm('users.write'),
  wrap(async (req, res) => {
    const input = parse(createSchema, req.body);
    const db = getDb();
    try {
      const info = db
        .prepare(
          `INSERT INTO users (name, email, password_hash, role, active, must_change_password)
           VALUES (?, ?, ?, ?, 1, 1)`
        )
        .run(input.name, input.email.toLowerCase(), hashPassword(input.password), input.role);
      const user = db
        .prepare('SELECT id, name, email, role, active, created_at FROM users WHERE id = ?')
        .get(info.lastInsertRowid);
      audit(req, { action: 'user.create', entity: 'user', entityId: user.id, details: { email: user.email, role: user.role } });
      res.status(201).json({ user });
    } catch (err) {
      if (String(err?.code || '').startsWith('SQLITE_CONSTRAINT')) {
        throw conflict('ამ ელფოსტით მომხმარებელი უკვე არსებობს');
      }
      throw err;
    }
  })
);

router.patch(
  '/:id',
  requirePerm('users.write'),
  wrap(async (req, res) => {
    const input = parse(patchSchema, req.body);
    const db = getDb();
    const before = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
    if (!before) throw notFound('მომხმარებელი ვერ მოიძებნა');

    const nextRole = input.role ?? before.role;
    const nextActive = input.active === undefined ? Boolean(before.active) : input.active;
    if (before.id === req.user.id && (nextRole !== 'admin' || !nextActive)) {
      throw badRequest('საკუთარი ანგარიშის როლის შეცვლა ან გამორთვა შეუძლებელია');
    }
    const losingAdmin = before.role === 'admin' && (nextRole !== 'admin' || !nextActive);
    if (losingAdmin && activeAdmins(db, before.id) === 0) {
      throw badRequest('სისტემას მინიმუმ ერთი აქტიური ადმინისტრატორი სჭირდება');
    }

    db.prepare('UPDATE users SET name=?, role=?, active=? WHERE id=?').run(
      input.name ?? before.name,
      nextRole,
      nextActive ? 1 : 0,
      before.id
    );
    if (!nextActive) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(before.id);
    audit(req, {
      action: 'user.update',
      entity: 'user',
      entityId: before.id,
      details: { role: nextRole, active: nextActive, name: input.name ?? before.name },
    });
    const user = db
      .prepare('SELECT id, name, email, role, active, created_at, last_login_at FROM users WHERE id = ?')
      .get(before.id);
    res.json({ user });
  })
);

router.post(
  '/:id/password',
  requirePerm('users.write'),
  wrap(async (req, res) => {
    const input = parse(resetSchema, req.body);
    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
    if (!user) throw notFound('მომხმარებელი ვერ მოიძებნა');
    db.prepare(
      'UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?'
    ).run(hashPassword(input.password), user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
    audit(req, { action: 'user.password_reset', entity: 'user', entityId: user.id });
    res.json({ ok: true });
  })
);

router.delete(
  '/:id',
  requirePerm('users.write'),
  wrap(async (req, res) => {
    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
    if (!user) throw notFound('მომხმარებელი ვერ მოიძებნა');
    if (user.id === req.user.id) throw badRequest('საკუთარი ანგარიშის წაშლა შეუძლებელია');
    if (user.role === 'admin' && activeAdmins(db, user.id) === 0) {
      throw badRequest('სისტემას მინიმუმ ერთი აქტიური ადმინისტრატორი სჭირდება');
    }
    db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
    audit(req, { action: 'user.deactivate', entity: 'user', entityId: user.id, details: { email: user.email } });
    res.json({ ok: true });
  })
);

export default router;
