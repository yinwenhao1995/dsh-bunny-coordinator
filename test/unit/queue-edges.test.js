/**
 * 测试集：队列边界（src/service/assignment.service.js 与 src/domain/assignment.js）。
 *
 * 覆盖依赖优先于优先级、依赖被取消后解除阻塞、并发上限只数执行中的任务，
 * 以及 nextQueued 跳过依赖未完成的任务。
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { testTmpBase } from '../helpers/tmp.js';
import { JsonStore } from '../../src/store/json-store.js';
import { SpaceRepo } from '../../src/store/space.repo.js';
import { AssignmentRepo } from '../../src/store/assignment.repo.js';
import { AssignmentService } from '../../src/service/assignment.service.js';
import { nextQueued } from '../../src/domain/assignment.js';

async function setup(limit) {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-edges-'));
  const store = new JsonStore(dir);
  const spaces = new SpaceRepo(store);
  const repo = new AssignmentRepo(store);
  const space = await spaces.create({ name: 'S', goal: 'G' }, 1);
  let clock = 10;
  const started = [];
  const service = new AssignmentService({
    repo, spaces,
    dispatcher: { start: async (t) => { started.push(t.id); return { sessionId: `s_${t.id}` }; }, steer: async () => {}, stop: async () => {} },
    limit,
    now: () => (clock += 10),
  });
  const create = (title, extra = {}) => service.create({ spaceId: space.id, title, content: title, doneWhen: ['x'], userWords: 'go', assignerSessionId: 'root', ...extra });
  const cleanup = () => rm(dir, { recursive: true, force: true });
  return { service, repo, create, started, cleanup };
}

test('a dependency beats priority', async () => {
  const { service, create, repo, cleanup } = await setup(1);
  try {
    const first = await create('first');
    const blocked = await create('blocked', { priority: 9, dependsOn: [first.task.id] });
    await service.summary(first.task.id, 'done');
    assert.equal((await repo.get(blocked.task.id)).state, 'running');
  } finally {
    await cleanup();
  }
});

test('a canceled dependency no longer blocks', async () => {
  const { service, create, repo, cleanup } = await setup(1);
  try {
    const first = await create('first');
    const dependent = await create('dependent', { dependsOn: [first.task.id] });
    await service.cancel(first.task.id);
    assert.equal((await repo.get(dependent.task.id)).state, 'running');
  } finally {
    await cleanup();
  }
});

test('the limit holds across many tasks and only running ones count', async () => {
  const { service, create, repo, cleanup } = await setup(2);
  try {
    const tasks = [];
    for (let i = 0; i < 6; i += 1) tasks.push(await create(`t${i}`));
    const states = await Promise.all(tasks.map((t) => repo.get(t.task.id)));
    assert.equal(states.filter((s) => s.state === 'running').length, 2);
    assert.equal(states.filter((s) => s.state === 'queued').length, 4);
    await service.summary(tasks[0].task.id, 'done');
    assert.equal((await repo.get(tasks[2].task.id)).state, 'running');
  } finally {
    await cleanup();
  }
});

test('nextQueued ignores tasks whose dependency is open', () => {
  const next = nextQueued([
    { id: 'a', state: 'running', queuedAtMs: 1 },
    { id: 'b', state: 'queued', queuedAtMs: 2, dependsOn: ['a'] },
    { id: 'c', state: 'queued', queuedAtMs: 3 },
  ]);
  assert.equal(next?.id, 'c');
});