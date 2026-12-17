/**
 * 测试集：备份工具（src/tools/backup.tools.js）。
 *
 * 覆盖 bunny_backup 的创建与恢复：恢复前自动保存当前状态，恢复后文件内容回到备份时。
 */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { registerBackupTools } from '../../src/tools/backup.tools.js';
import { listBackups } from '../../src/store/backup.service.js';

test('restoring keeps a safety copy of the previous state', async () => {
  const dir = await mkdtemp(join(process.env.BUNNY_TEST_DIR ?? tmpdir(), 'bunny-bt-'));
  try {
    const registered = new Map();
    registerBackupTools(
      { tools: { register: (tool) => { registered.set(tool.name, tool); return () => registered.delete(tool.name); } } },
      { dataDir: dir },
    );
    const backup = registered.get('bunny_backup');
    await writeFile(join(dir, 'spaces.json'), JSON.stringify({ items: [{ id: 'a' }] }));
    const created = await backup.execute({ action: 'create' }, {});
    const id = /\d{4}-\d{2}-\d{2}T[\d-]+Z/.exec(created)[0];
    await writeFile(join(dir, 'spaces.json'), JSON.stringify({ items: [{ id: 'b' }] }));
    const restored = await backup.execute({ action: 'restore', id }, {});
    assert.match(restored, /Previous state saved as/);
    assert.equal(JSON.parse(await readFile(join(dir, 'spaces.json'), 'utf8')).items[0].id, 'a');
    assert.equal((await listBackups(dir)).length, 2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});