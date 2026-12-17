/**
 * 测试集：持久化（src/store 下的 JsonStore、SpaceRepo、AssignmentRepo）。
 *
 * 覆盖并发 update 串行化且不留临时文件、简报随 goal 同步、过期 revision 冲突
 * 带出当前内容，以及事件表对重放去重。
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { testTmpBase } from '../helpers/tmp.js';
import { JsonStore } from '../../src/store/json-store.js';
import { SpaceRepo } from '../../src/store/space.repo.js';
import { AssignmentRepo } from '../../src/store/assignment.repo.js';

async function withDir(run) {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-'));
  try {
    await run(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('JsonStore serializes concurrent updates', () => withDir(async (dir) => {
  const store = new JsonStore(dir);
  await store.write('counter', { value: 0 });
  await Promise.all([
    store.update('counter', { value: 0 }, (doc) => ({ value: doc.value + 1 })),
    store.update('counter', { value: 0 }, (doc) => ({ value: doc.value + 1 })),
    store.update('counter', { value: 0 }, (doc) => ({ value: doc.value + 1 })),
  ]);
  assert.equal((await store.read('counter', { value: 0 })).value, 3);
  // No temp files survive a completed update.
  const { readdir } = await import('node:fs/promises');
  assert.deepEqual((await readdir(dir)).filter((name) => name.endsWith('.tmp')), []);
}));

test('SpaceRepo creates, updates and keeps the brief in sync', () => withDir(async (dir) => {
  const repo = new SpaceRepo(new JsonStore(dir));
  const space = await repo.create({ name: 'Bunny', goal: '统一入口' }, 1000);
  assert.equal((await repo.list()).length, 1);
  assert.match((await repo.readBrief(space.id)).text, /<goal>\n统一入口\n<\/goal>/);
  await repo.update(space.id, { goal: '统一入口与账本' }, 2000);
  const brief = await repo.readBrief(space.id);
  assert.equal(brief.goal, '统一入口与账本');
  await repo.linkSession(space.id, 'sess_1', 3000);
  await repo.linkSession(space.id, 'sess_1', 4000);
  assert.deepEqual((await repo.get(space.id)).sessions, ['sess_1']);
  await assert.rejects(repo.linkSession('nope', 'sess_1', 5000), /no such space/);
  await assert.rejects(repo.writeBrief(space.id, { summary: 'blind' }, 6000), /revision is required/);
}));

test('a stale brief revision is refused with the current content', () => withDir(async (dir) => {
  const repo = new SpaceRepo(new JsonStore(dir));
  const space = await repo.create({ name: 'S', goal: 'G' }, 1000);
  const first = await repo.readBrief(space.id);
  await repo.writeBrief(space.id, { revision: first.revision, summary: 'v1' }, 2000);
  await assert.rejects(
    repo.writeBrief(space.id, { revision: first.revision, summary: 'v2' }, 3000),
    (error) => error.message === 'SPACE_CONTEXT_CONFLICT' && error.current.summary === 'v1',
  );
}));

test('AssignmentRepo records events and dedupes replays', () => withDir(async (dir) => {
  const repo = new AssignmentRepo(new JsonStore(dir));
  const task = await repo.create({
    spaceId: 'space_1',
    title: '调查',
    content: '读代码',
    doneWhen: ['结论有路径'],
    userWords: '看一下',
    assignerSessionId: 's1',
  }, 1000);
  assert.equal(task.state, 'queued');
  await repo.update(task.id, { state: 'running', startedAtMs: 1500 }, 1500);
  assert.equal((await repo.get(task.id)).revision, 1);
  await repo.appendEvent(task.id, 'started', {}, 'task:start', 1500);
  await repo.appendEvent(task.id, 'started', {}, 'task:start', 1600);
  // created + updated + one started; the replayed append is deduped.
  const events = await repo.events(task.id);
  assert.equal(events.length, 3);
  assert.equal(events.filter((event) => event.type === 'started').length, 1);
}));