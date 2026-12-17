/**
 * 数据目录的备份与恢复。
 *
 * 所属模块：store。
 * 职责：把数据目录复制到 backups/<时间戳>/，列出备份，并按 id 恢复。
 * 副作用：复制与覆盖磁盘文件；恢复会覆盖当前数据，调用方必须先确认。
 */
import { cp, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';

/** Backups live inside the data directory, and are never copied into each other. */
/** 备份子目录名：备份存放在数据目录内部，但永远不会被复制进另一个备份。 */
const BACKUP_DIR = 'backups';

/**
 * Copies the plugin's data into a timestamped directory.
 * @param {string} dataDir
 * @param {number} [nowMs]
 * @returns {Promise<string>} the backup id
 */
/**
 * 把数据目录复制进带时间戳的备份目录，返回备份 id。
 * 逐项复制并跳过 backups 自身：目录不能被复制进自己的子树。
 * @param {string} dataDir @param {number} [nowMs]
 * @returns {Promise<string>} 备份 id（ISO 时间，冒号与点替换为 -）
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
/** 列出备份 id，最新的在前；没有备份目录时返回空数组。 @param {string} dataDir @returns {Promise<string[]>} */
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
/**
 * 用指定备份覆盖当前数据（会覆盖，调用方必须先确认）。
 * id 只允许字母数字与 ._-，且不能含 ..，防止路径穿越出 backups 目录。
 * @param {string} dataDir @param {string} id
 * @returns {Promise<number>} 恢复的顶层条目数
 * @throws {Error} id 非法或备份不存在时抛出。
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