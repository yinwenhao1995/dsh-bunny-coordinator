/**
 * 测试集：记忆（src/domain/memory.js 与 src/store/memory.repo.js）。
 *
 * 覆盖未知分区回退到 user、同分区同文本只存一条、跨分区算不同事实，以及分组渲染。
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { testTmpBase } from '../helpers/tmp.js';
import { JsonStore } from '../../src/store/json-store.js';
import { MemoryRepo } from '../../src/store/memory.repo.js';
import { normalizeMemory, renderMemory } from '../../src/domain/memory.js';

test('an unknown section falls back to user', () => {
  assert.deepEqual(normalizeMemory({ section: 'nope', text: ' likes short answers ' }), {
    section: 'user',
    text: 'likes short answers',
  });
  assert.throws(() => normalizeMemory({ text: '  ' }), /must not be empty/);
});

test('the same fact is stored once', async () => {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-mem-'));
  try {
    const repo = new MemoryRepo(new JsonStore(dir));
    await repo.add({ section: 'work', text: 'prefers PowerShell on Windows' }, 1000);
    await repo.add({ section: 'work', text: 'prefers PowerShell on Windows' }, 2000);
    assert.equal((await repo.list()).length, 1);
    await repo.add({ section: 'user', text: 'writes in Chinese' }, 3000);
    assert.equal((await repo.list()).length, 2);
    // The same text in another section is a different fact.
    const work = await repo.add({ section: 'work', text: 'writes in Chinese' }, 4000);
    assert.equal(work.section, 'work');
    assert.equal((await repo.list()).length, 3);
    await repo.clear();
    assert.equal((await repo.list()).length, 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('memory renders grouped by section', () => {
  const text = renderMemory([
    { section: 'work', text: 'a' },
    { section: 'user', text: 'b' },
    { section: 'work', text: 'c' },
  ]);
  assert.match(text, /## work\n- a\n- c/);
  assert.match(text, /## user\n- b/);
  assert.equal(renderMemory([]), 'No memory yet.');
});