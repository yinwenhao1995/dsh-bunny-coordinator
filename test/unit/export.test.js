/**
 * 测试集：Markdown 导出（src/domain/export.js 与 src/tools/export.tools.js）。
 *
 * 覆盖空工作区仍有全部小节、只导出活跃的工作状态条目，以及传 file_path 时落盘。
 */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { testTmpBase } from '../helpers/tmp.js';
import { renderWorkspace } from '../../src/domain/export.js';
import { JsonStore } from '../../src/store/json-store.js';
import { SpaceRepo } from '../../src/store/space.repo.js';
import { registerExportTools } from '../../src/tools/export.tools.js';

test('an empty workspace still renders every section', () => {
  const text = renderWorkspace({ spaces: [], tasks: [], ledger: [], memory: [], nowMs: 1_700_000_000_000 });
  assert.match(text, /# Bunny coordinator export/);
  assert.match(text, /## Spaces \(0\)/);
  assert.match(text, /## Tasks \(0\)/);
  assert.match(text, /## Working state \(0 active\)/);
  assert.match(text, /## Memory \(0\)/);
});

test('only active ledger entries are exported', () => {
  const text = renderWorkspace({
    spaces: [{ id: 's1', name: 'Bunny', goal: 'G', projects: ['D:/p'], sessions: ['x'] }],
    tasks: [{ id: 't1', spaceId: 's1', title: 'A', state: 'running', summary: null, deliverables: ['out/report.md'] }],
    ledger: [
      { kind: 'constraint', text: 'keep', status: 'active' },
      { kind: 'correction', text: 'old', status: 'superseded' },
    ],
    memory: [{ section: 'user', text: 'likes short answers' }],
    nowMs: 1_700_000_000_000,
  });
  assert.match(text, /### Bunny/);
  assert.match(text, /goal: G/);
  assert.match(text, /\[running\] A/);
  assert.match(text, /deliverable: out\/report.md/);
  assert.match(text, /\[constraint\] keep/);
  assert.doesNotMatch(text, /old/);
  assert.match(text, /\[user\] likes short answers/);
});

test('a file path saves the export instead of returning it', async () => {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-export-'));
  try {
    const spaces = new SpaceRepo(new JsonStore(dir));
    await spaces.create({ name: 'S', goal: 'G' }, 1);
    const registered = new Map();
    registerExportTools(
      { tools: { register: (tool) => { registered.set(tool.name, tool); return () => registered.delete(tool.name); } } },
      { spaces, repo: { list: async () => [] }, ledger: { list: async () => [] }, memory: { list: async () => [] } },
    );
    const target = join(dir, 'out', 'export.md');
    const saved = await registered.get('bunny_export').execute({ file_path: target }, {});
    assert.match(saved, /Saved the export/);
    assert.match(await readFile(target, 'utf8'), /## Spaces \(1\)/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});