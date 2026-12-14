import express from 'express';
import { z } from 'zod';
import { getDb } from '../db.js';
import { parse, unauthorized, badRequest, conflict, wrap } from '../http.js';
import { hashPassword, verifyPassword } from '../password.js';
import {
  SESSION_COOKIE,
  cookieOptions,
  createSession,
  destroySession,
  requireAuth,
} from '../auth.js';
import { audit } from '../audit.js';
import { permissionsFor } from '../permissions.js';

const router = express.Router();

const loginSchema = z.object({
  email: z.string().trim().min(1).email(),
  password: z.string().min(1).max(200),
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'სახელი სავალდებულოა').max(120),
  email: z.string().trim().min(1).email('ელფოსტა არასწორია').max(160),
  password: z.string().min(8, 'მინიმუმ 8 სიმბოლო').max(200),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(8, 'მინიმუმ 8 სიმბოლო').max(200),
});

// Simple in-memory throttle: 8 failed attempts per e-mail+IP per 10 minutes.
const attempts = new Map();
const WINDOW = 10 * 60 * 1000;
const MAX_ATTEMPTS = 8;

function throttled(key) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || now - entry.first > WINDOW) {
    attempts.set(key, { first: now, count: 0 });
    return false;
  }
  return entry.count >= MAX_ATTEMPTS;
}

function noteFailure(key) {
  const entry = attempts.get(key) || { first: Date.now(), count: 0 };
  entry.count += 1;
  attempts.set(key, entry);
}

// Simple in-memory throttle: 5 new accounts per IP per hour.
const signups = new Map();
const SIGNUP_WINDOW = 60 * 60 * 1000;
const MAX_SIGNUPS = 5;

function signupThrottled(ip) {
  const now = Date.now();
  const entry = signups.get(ip);
  if (!entry || now - entry.first > SIGNUP_WINDOW) {
    signups.set(ip, { first: now, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_SIGNUPS;
}

router.post(
  '/login',
  wrap(async (req, res) => {
    const { email, password } = parse(loginSchema, req.body);
    const key = `${email.toLowerCase()}|${req.ip}`;
    if (throttled(key)) {
      throw Object.assign(new Error('ძალიან ბევრი მცდელობა. სცადეთ მოგვიანებით.'), {
        status: 429,
      });
    }
    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(email);
    if (!user || !user.active || !verifyPassword(password, user.password_hash)) {
      noteFailure(key);
      throw unauthorized('ელფოსტა ან პაროლი არასწორია');
    }
    attempts.delete(key);
    const { token, expires } = createSession(user.id, req);
    db.prepare(
      "UPDATE users SET last_login_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?"
    ).run(user.id);
    res.cookie(SESSION_COOKIE, token, cookieOptions(req, expires));
    req.user = { id: user.id, name: user.name, email: user.email, role: user.role };
    audit(req, { action: 'login', entity: 'user', entityId: user.id });
    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        mustChangePassword: Boolean(user.must_change_password),
      },
      permissions: permissionsFor(user.role),
    });
  })
);

/**
 * Self-service sign-up. The very first account on an empty system becomes the
 * administrator; everyone else starts as a read-only viewer until an
 * administrator raises their permissions (Employees screen).
 */
router.post(
  '/register',
  wrap(async (req, res) => {
    const input = parse(registerSchema, req.body);
    if (signupThrottled(req.ip)) {
      throw Object.assign(new Error('ძალიან ბევრი რეგისტრაცია. სცადეთ მოგვიანებით.'), {
        status: 429,
      });
    }
    const db = getDb();
    const admins = db
      .prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND active = 1")
      .get().c;
    const role = admins === 0 ? 'admin' : 'viewer';
    let info;
    try {
      info = db
        .prepare(
          `INSERT INTO users (name, email, password_hash, role, active, must_change_password)
           VALUES (?, ?, ?, ?, 1, 0)`
        )
        .run(input.name, input.email.toLowerCase(), hashPassword(input.password), role);
    } catch (err) {
      if (String(err?.code || '').startsWith('SQLITE_CONSTRAINT')) {
        throw conflict('ამ ელფოსტით მომხმარებელი უკვე არსებობს');
      }
      throw err;
    }
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    const { token, expires } = createSession(user.id, req);
    res.cookie(SESSION_COOKIE, token, cookieOptions(req, expires));
    req.user = { id: user.id, name: user.name, email: user.email, role: user.role };
    audit(req, {
      action: 'user.register',
      entity: 'user',
      entityId: user.id,
      details: { email: user.email, role },
    });
    res.status(201).json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        mustChangePassword: false,
      },
      permissions: permissionsFor(user.role),
    });
  })
);

router.post(
  '/logout',
  wrap(async (req, res) => {
    if (req.sessionToken) destroySession(req.sessionToken);
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    res.json({ ok: true });
  })
);

router.get(
  '/me',
  requireAuth,
  wrap(async (req, res) => {
    res.json({
      user: req.user,
      permissions: permissionsFor(req.user.role),
    });
  })
);

router.post(
  '/me/password',
  requireAuth,
  wrap(async (req, res) => {
    const { currentPassword, newPassword } = parse(passwordSchema, req.body);
    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!verifyPassword(currentPassword, user.password_hash)) {
      throw badRequest('მიმდინარე პაროლი არასწორია', { currentPassword: 'არასწორია' });
    }
    if (currentPassword === newPassword) {
      throw badRequest('ახალი პაროლი უნდა განსხვავდებოდეს ძველისგან');
    }
    db.prepare(
      'UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?'
    ).run(hashPassword(newPassword), req.user.id);
    audit(req, { action: 'password.change', entity: 'user', entityId: req.user.id });
    res.json({ ok: true });
  })
);

export default router;
