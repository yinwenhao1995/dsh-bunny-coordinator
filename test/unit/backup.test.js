/**
 * 测试集：备份服务（src/store/backup.service.js）。
 *
 * 覆盖备份后恢复原内容，以及非法备份 id（含 .. 或路径分隔符）不能逃出 backups 目录。
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { testTmpBase } from '../helpers/tmp.js';
import { JsonStore } from '../../src/store/json-store.js';
import { createBackup, listBackups, restoreBackup } from '../../src/store/backup.service.js';

test('a backup restores the earlier content', async () => {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-backup-'));
  try {
    const store = new JsonStore(dir);
    await store.write('spaces', { items: [{ id: 'a' }] });
    const id = await createBackup(dir, 1_700_000_000_000);
    await store.write('spaces', { items: [{ id: 'b' }] });
    assert.equal((await listBackups(dir)).length, 1);
    await restoreBackup(dir, id);
    assert.equal((await store.read('spaces', { items: [] })).items[0].id, 'a');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a backup id cannot escape the backups directory', async () => {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-backup-'));
  try {
    for (const bad of ['..', '../..', 'a/b', 'a\\b', '']) {
      await assert.rejects(() => restoreBackup(dir, bad), /invalid backup id/);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});