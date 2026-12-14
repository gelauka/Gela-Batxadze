import { getDb } from './db.js';

/**
 * Append an entry to the immutable change log. Every mutation calls this so the
 * history answers "who changed what, when, from which value to which value".
 */
export function audit(req, { action, entity, entityId = null, details = null }) {
  const db = getDb();
  db.prepare(
    `INSERT INTO audit_log (user_id, user_name, action, entity, entity_id, details, ip)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    req.user?.id ?? null,
    req.user?.name ?? null,
    action,
    entity,
    entityId == null ? null : String(entityId),
    details == null ? null : JSON.stringify(details),
    String(req.ip || '').slice(0, 64)
  );
}

/** Only the changed fields, so the log stays readable. */
export function diff(before, after) {
  if (!before || !after) return null;
  const changes = {};
  for (const key of Object.keys(after)) {
    if (['updated_at', 'created_at'].includes(key)) continue;
    const a = before[key];
    const b = after[key];
    if (a === undefined) continue;
    if (JSON.stringify(a) !== JSON.stringify(b)) changes[key] = { from: a, to: b };
  }
  return Object.keys(changes).length ? changes : null;
}
