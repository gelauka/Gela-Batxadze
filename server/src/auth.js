import { getDb } from './db.js';
import { randomToken, sha256 } from './password.js';

export const SESSION_COOKIE = 'sid';
const SESSION_DAYS = 30;

/** Create a session row and return the raw token (only its hash is stored). */
export function createSession(userId, req) {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  getDb()
    .prepare(
      `INSERT INTO sessions (id, user_id, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?)`
    )
    .run(
      sha256(token),
      userId,
      expires,
      String(req.ip || '').slice(0, 64),
      String(req.get('user-agent') || '').slice(0, 250)
    );
  return { token, expires };
}

export function destroySession(token) {
  if (!token) return;
  getDb().prepare('DELETE FROM sessions WHERE id = ?').run(sha256(token));
}

export function cookieOptions(req, expires) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: Boolean(req.secure),
    path: '/',
    expires: new Date(expires),
  };
}

/** Populate req.user from the session cookie; never throws. */
export function attachUser(req, res, next) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) return next();
  const row = getDb()
    .prepare(
      `SELECT s.id AS sid, s.expires_at, u.id, u.name, u.email, u.role, u.active, u.must_change_password
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id = ?`
    )
    .get(sha256(token));
  if (!row) return next();
  if (new Date(row.expires_at).getTime() < Date.now() || !row.active) {
    getDb().prepare('DELETE FROM sessions WHERE id = ?').run(row.sid);
    return next();
  }
  req.sessionToken = token;
  req.user = {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    mustChangePassword: Boolean(row.must_change_password),
  };
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) return next(Object.assign(new Error('ავტორიზაცია საჭიროა'), { status: 401 }));
  next();
}

/**
 * CSRF defence: every mutating request must carry the custom header the SPA sends.
 * A cross-site form post cannot set it, and cross-origin XHR would need a CORS
 * preflight that this API never grants.
 */
export function requireCsrfHeader(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('x-requested-with') !== 'XMLHttpRequest') {
    return next(Object.assign(new Error('დაუშვებელი მოთხოვნა'), { status: 403 }));
  }
  next();
}

/** Purge expired sessions (called on boot). */
export function pruneSessions() {
  getDb().prepare('DELETE FROM sessions WHERE expires_at < ?').run(new Date().toISOString());
}
