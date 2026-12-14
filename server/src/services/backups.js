import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, DB_FILE } from '../db.js';

export const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const KEEP = 14;

function ensureDir() {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

export function backupName(prefix = 'backup') {
  return `${prefix}-${new Date().toISOString().replace(/[:.]/g, '-')}.db`;
}

/** Online copy of the SQLite file (safe while the app is serving). */
export async function createBackup(db, prefix = 'backup') {
  ensureDir();
  const name = backupName(prefix);
  await db.backup(path.join(BACKUP_DIR, name));
  pruneOld();
  return name;
}

export function listBackups() {
  ensureDir();
  return fs
    .readdirSync(BACKUP_DIR)
    .filter((name) => name.endsWith('.db'))
    .map((name) => {
      const stat = fs.statSync(path.join(BACKUP_DIR, name));
      return { name, size: stat.size, createdAt: stat.mtime.toISOString() };
    })
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export function backupPath(name) {
  const safe = path.basename(String(name));
  if (!/^[A-Za-z0-9._-]+\.db$/.test(safe)) return null;
  const full = path.join(BACKUP_DIR, safe);
  return fs.existsSync(full) ? full : null;
}

export function deleteBackup(name) {
  const full = backupPath(name);
  if (!full) return false;
  fs.unlinkSync(full);
  return true;
}

function pruneOld() {
  const items = listBackups();
  for (const item of items.slice(KEEP)) {
    try {
      fs.unlinkSync(path.join(BACKUP_DIR, item.name));
    } catch {
      /* ignore */
    }
  }
}

/** Nightly-style automatic backup: at most one per 24h. */
export async function autoBackupIfDue(db) {
  ensureDir();
  const items = listBackups();
  const newest = items[0] ? new Date(items[0].createdAt).getTime() : 0;
  if (Date.now() - newest < 24 * 60 * 60 * 1000) return null;
  return createBackup(db, 'auto');
}

export function databaseSize() {
  try {
    const total = [DB_FILE, `${DB_FILE}-wal`]
      .map((file) => (fs.existsSync(file) ? fs.statSync(file).size : 0))
      .reduce((a, b) => a + b, 0);
    return total;
  } catch {
    return 0;
  }
}
