import { createApp } from './app.js';
import { getDb } from './db.js';
import { pruneSessions } from './auth.js';
import { pruneIdempotency } from './idempotency.js';
import { autoBackupIfDue } from './services/backups.js';

const PORT = Number(process.env.PORT || 4000);

const db = getDb();
pruneSessions();
pruneIdempotency();
autoBackupIfDue(db)
  .then((name) => {
    if (name) console.log(`[backup] created ${name}`);
  })
  .catch((err) => console.warn('[backup] skipped:', err.message));

const app = createApp();
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`[api] listening on http://0.0.0.0:${PORT}`);
});

function shutdown(signal) {
  console.log(`[api] ${signal} received, closing`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
