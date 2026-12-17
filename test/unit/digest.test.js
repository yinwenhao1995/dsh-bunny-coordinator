/**
 * 测试集：增量摘要（src/domain/digest.js）。
 *
 * 覆盖快照、前后差集（新增 / 变化 / 移除），以及无变化时只渲染一行提示。
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { diffSnapshots, renderDigest, snapshotOf } from '../../src/domain/digest.js';

test('a digest reports only what changed', () => {
  const before = snapshotOf([{ id: 'a', state: 'running' }, { id: 'b', state: 'queued' }]);
  const after = snapshotOf([
    { id: 'a', state: 'completed', summary: 'ok' },
    { id: 'c', state: 'queued' },
  ]);
  const diff = diffSnapshots(before, after);
  assert.equal(diff.added.length, 1);
  assert.equal(diff.added[0].id, 'c');
  assert.equal(diff.changed.length, 1);
  assert.equal(diff.changed[0].from.state, 'running');
  assert.equal(diff.changed[0].to.state, 'completed');
  assert.deepEqual(diff.removed, ['b']);
  const text = renderDigest(diff);
  assert.match(text, /New: c/);
  assert.match(text, /Changed: a running -> completed/);
  assert.match(text, /Removed: b/);
});

test('an unchanged board renders one quiet line', () => {
  const snap = snapshotOf([{ id: 'a', state: 'running' }]);
  assert.equal(renderDigest(diffSnapshots(snap, snap)), 'Nothing changed since the last digest.');
});