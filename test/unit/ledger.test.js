/**
 * 测试集：工作状态账本（src/domain/ledger.js 与 src/store/ledger.repo.js）。
 *
 * 覆盖条目规范化、替换后旧行保留为历史、关闭原因，以及 operationId 重放不重复写入。
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { testTmpBase } from '../helpers/tmp.js';
import { JsonStore } from '../../src/store/json-store.js';
import { LedgerRepo } from '../../src/store/ledger.repo.js';
import { activeEntries, normalizeEntry } from '../../src/domain/ledger.js';

async function withRepo(run) {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-ledger-'));
  try {
    await run(new LedgerRepo(new JsonStore(dir)));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('entries keep their kind and reject empty text', () => {
  assert.deepEqual(normalizeEntry({ kind: 'constraint', text: ' no secrets ', scope: '' }), {
    kind: 'constraint',
    text: 'no secrets',
    scope: 'global',
  });
  assert.throws(() => normalizeEntry({ kind: 'nope', text: 'x' }), /kind must be one of/);
  assert.throws(() => normalizeEntry({ kind: 'constraint', text: '  ' }), /must not be empty/);
});

test('supersede keeps the old row as history', () => withRepo(async (repo) => {
  const old = await repo.add({ kind: 'correction', text: 'use tabs' }, 1000);
  await repo.supersede(old.id, { kind: 'correction', text: 'use spaces' }, 2000);
  const items = await repo.list();
  assert.equal(items.length, 2);
  assert.equal(items[0].status, 'superseded');
  assert.equal(items[1].status, 'active');
  assert.equal(items[1].replaces, old.id);
  assert.equal(activeEntries(items).length, 1);
}));

test('close records a reason and a replayed operation is a no-op', () => withRepo(async (repo) => {
  const entry = await repo.add({ kind: 'open_question', text: 'which model?' }, 1000, 'op-1');
  const replay = await repo.add({ kind: 'open_question', text: 'which model?' }, 1100, 'op-1');
  assert.equal((await repo.list()).length, 1);
  assert.equal(replay.id, entry.id);
  await repo.close(entry.id, { reason: 'answered', note: 'M3' }, 2000);
  const closed = (await repo.list())[0];
  assert.equal(closed.status, 'done');
  assert.equal(closed.closeReason, 'answered');
  await assert.rejects(repo.close(entry.id, { reason: 'done' }, 3000), /is done/);
  const second = await repo.add({ kind: 'constraint', text: 'x' }, 4000);
  await assert.rejects(() => repo.close(second.id, { reason: 'whatever' }, 5000), /reason must be one of/);
}));