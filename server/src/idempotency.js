import { getDb } from './db.js';

/**
 * Replay protection. A client sends `Idempotency-Key` on every mutation; if the
 * same key was already answered successfully, the stored response is returned
 * instead of running the operation twice (double click, retry, flaky network).
 */
export function idempotency(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || !req.user) return next();
  const key = String(req.get('idempotency-key') || '').trim();
  if (!key) return next();
  if (key.length > 120) return next();

  const db = getDb();
  const existing = db
    .prepare('SELECT status, body FROM idempotency WHERE key = ? AND user_id = ?')
    .get(key, req.user.id);
  if (existing) {
    res.set('x-idempotent-replay', '1');
    return res.status(existing.status).type('application/json').send(existing.body);
  }

  const originalJson = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      try {
        db.prepare(
          `INSERT OR IGNORE INTO idempotency (key, user_id, status, body) VALUES (?, ?, ?, ?)`
        ).run(key, req.user.id, res.statusCode, JSON.stringify(body));
      } catch {
        /* never fail a successful request because of the replay cache */
      }
    }
    return originalJson(body);
  };
  next();
}

/** Housekeeping so the table cannot grow without bound. */
export function pruneIdempotency() {
  getDb()
    .prepare("DELETE FROM idempotency WHERE created_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-2 days')")
    .run();
}
