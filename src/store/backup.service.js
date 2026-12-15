import { cp, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';

/** Backups live inside the data directory, and are never copied into each other. */
const BACKUP_DIR = 'backups';

/**
 * Copies the plugin's data into a timestamped directory.
 * @param {string} dataDir
 * @param {number} [nowMs]
 * @returns {Promise<string>} the backup id
 */
export async function createBackup(dataDir, nowMs = Date.now()) {
  const id = new Date(nowMs).toISOString().replace(/[:.]/g, '-');
  const target = join(dataDir, BACKUP_DIR, id);
  await mkdir(target, { recursive: true });
  // Copy entry by entry: a directory cannot be copied into its own subtree,
  // and the backups directory must never be copied into itself.
  for (const name of await readdir(dataDir)) {
    if (name === BACKUP_DIR) continue;
    await cp(join(dataDir, name), join(target, name), { recursive: true });
  }
  return id;
}

/** Newest first. @param {string} dataDir */
export async function listBackups(dataDir) {
  try {
    return (await readdir(join(dataDir, BACKUP_DIR))).sort().reverse();
  } catch {
    return [];
  }
}

/**
 * Copies a backup back over the live data. This overwrites: callers confirm first.
 * @param {string} dataDir
 * @param {string} id
 */
export async function restoreBackup(dataDir, id) {
  // The id names one directory under backups/: never let it climb out.
  if (typeof id !== 'string' || !/^[0-9A-Za-z._-]+$/.test(id) || id.includes('..')) {
    throw new Error(`invalid backup id: ${String(id)}`);
  }
  const source = join(dataDir, BACKUP_DIR, id);
  const names = await readdir(source);
  for (const name of names) {
    await cp(join(source, name), join(dataDir, name), { recursive: true, force: true });
  }
  return names.length;
}