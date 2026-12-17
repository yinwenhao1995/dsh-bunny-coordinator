/**
 * 测试集：工作线与简报（src/domain/space.js 与 src/store/space.repo.js）。
 *
 * 覆盖输入规范化、简报的渲染/解析往返与修订号稳定性、手改文本的容错，
 * 以及归档只隐藏不删除。
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { testTmpBase } from '../helpers/tmp.js';
import { normalizeSpaceInput, parseBrief, renderBrief, revisionOf } from '../../src/domain/space.js';

test('normalizeSpaceInput trims and validates', () => {
  assert.deepEqual(normalizeSpaceInput({ name: '  Bunny  ', goal: ' 统一入口 ', projects: [' D:/a ', ''] }), {
    name: 'Bunny',
    goal: '统一入口',
    projects: ['D:/a'],
  });
  assert.throws(() => normalizeSpaceInput({ name: '   ' }), /must not be empty/);
});

test('brief round-trips goal, summary and revision', () => {
  const brief = renderBrief({ goal: '把多工作线收进一个入口', summary: '已完成空间模型', updatedAtMs: 1_700_000_000_000 });
  const parsed = parseBrief(brief);
  assert.equal(parsed.goal, '把多工作线收进一个入口');
  assert.equal(parsed.summary, '已完成空间模型');
  assert.equal(parsed.revision, revisionOf('把多工作线收进一个入口', '已完成空间模型'));
});

test('archiving hides a space without deleting it', async () => {
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const { JsonStore } = await import('../../src/store/json-store.js');
  const { SpaceRepo } = await import('../../src/store/space.repo.js');
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-space-'));
  try {
    const repo = new SpaceRepo(new JsonStore(dir));
    const space = await repo.create({ name: 'S' }, 1000);
    const archived = await repo.setArchived(space.id, true, 2000);
    assert.equal(archived.archived, true);
    assert.equal((await repo.list()).length, 1);
    await repo.setArchived(space.id, false, 3000);
    assert.equal((await repo.get(space.id)).archived, false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('parseBrief degrades on hand-edited text', () => {
  assert.deepEqual(parseBrief('随手写的'), { goal: '', summary: '', revision: '' });
  assert.equal(parseBrief('<summary>只写摘要</summary>').summary, '只写摘要');
});

test('revision changes when content changes', () => {
  assert.notEqual(revisionOf('a', 'b'), revisionOf('a', 'c'));
  assert.equal(revisionOf('a', 'b'), revisionOf('a', 'b'));
});