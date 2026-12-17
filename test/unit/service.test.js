/**
 * 测试集：任务服务主流程（src/service/assignment.service.js）。
 *
 * 覆盖并发上限与排队位置、引导执行中的任务、派发失败记为 failed、依赖校验与等待、
 * 优先级排序、消息并入指令，以及取消后释放槽位。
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

async function setup(limit = 2) {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-svc-'));
  const store = new JsonStore(dir);
  const spaces = new SpaceRepo(store);
  const repo = new AssignmentRepo(store);
  const space = await spaces.create({ name: 'S', goal: 'G' }, 1000);
  let clock = 2000;
  const started = [];
  const steered = [];
  const stopped = [];
  let sessions = 0;
  const dispatcher = {
    async start(task) { started.push(task.id); return { sessionId: `sess_${++sessions}` }; },
    async steer(task, content) { steered.push({ id: task.id, content }); },
    async stop(task) { stopped.push(task.id); },
  };
  const service = new AssignmentService({ repo, spaces, dispatcher, limit, now: () => (clock += 10) });
  return { dir, space, service, repo, started, steered, stopped };
}

const input = (spaceId, title) => ({ spaceId, title, content: 'do it', doneWhen: ['done'], userWords: 'please', assignerSessionId: 'root' });

test('tasks start while slots are free and queue after the limit', async () => {
  const { dir, space, service, repo } = await setup(2);
  try {
    const a = await service.create(input(space.id, 'a'));
    const b = await service.create(input(space.id, 'b'));
    const c = await service.create(input(space.id, 'c'));
    assert.equal(a.task.state, 'running');
    assert.equal(b.task.state, 'running');
    assert.equal(c.task.state, 'queued');
    assert.equal(c.position, 1);
    await service.summary(a.task.id, 'done a');
    const reloaded = await repo.get(c.task.id);
    assert.equal(reloaded.state, 'running');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('send steers a running task and refuses a canceled one', async () => {
  const { dir, space, service, steered } = await setup(1);
  try {
    const a = await service.create(input(space.id, 'a'));
    await service.send(a.task.id, 'more context');
    assert.deepEqual(steered.map((item) => item.content), ['more context']);
    const b = await service.create(input(space.id, 'b'));
    await service.cancel(b.task.id);
    await assert.rejects(service.send(b.task.id, 'again'), /cannot resume/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a failed dispatch marks the task failed instead of leaving it queued', async () => {
  const { dir, space, service, repo } = await setup(1);
  try {
    const broken = new (service.constructor)({
      repo,
      spaces: { get: async () => ({ id: space.id }) },
      dispatcher: { start: async () => { throw new Error('boom'); }, steer: async () => {}, stop: async () => {} },
      limit: 1,
    });
    await assert.rejects(broken.create(input(space.id, 'a')), /boom/);
    const items = await repo.list();
    assert.equal(items.length, 1);
    assert.equal(items[0].state, 'failed');
    assert.match(items[0].summary, /dispatch failed: boom/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a dependency on a missing task is refused', async () => {
  const { dir, space, service } = await setup(1);
  try {
    await assert.rejects(
      service.create({ ...input(space.id, 'x'), dependsOn: ['task_missing'] }),
      /no such assignment/,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a task waits for its dependency', async () => {
  const { dir, space, service, repo } = await setup(1);
  try {
    const a = await service.create(input(space.id, 'a'));
    const b = await service.create({ ...input(space.id, 'b'), dependsOn: [a.task.id] });
    await service.summary(a.task.id, 'done a');
    assert.equal((await repo.get(b.task.id)).state, 'running');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a higher-priority queued task starts first', async () => {
  const { dir, space, service, repo } = await setup(1);
  try {
    const a = await service.create(input(space.id, 'a'));
    const low = await service.create(input(space.id, 'low'));
    const high = await service.create({ ...input(space.id, 'high'), priority: 5 });
    await service.summary(a.task.id, 'done a');
    assert.equal((await repo.get(high.task.id)).state, 'running');
    assert.equal((await repo.get(low.task.id)).state, 'queued');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a message for a queued task is folded into its instructions', async () => {
  const { dir, space, service, repo } = await setup(1);
  try {
    await service.create(input(space.id, 'a'));
    const b = await service.create(input(space.id, 'b'));
    assert.equal(b.task.state, 'queued');
    await service.send(b.task.id, 'extra detail');
    assert.match((await repo.get(b.task.id)).content, /extra detail/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('cancel stops a running task and frees its slot', async () => {
  const { dir, space, service, repo, stopped } = await setup(1);
  try {
    const a = await service.create(input(space.id, 'a'));
    const b = await service.create(input(space.id, 'b'));
    await service.cancel(a.task.id);
    assert.deepEqual(stopped, [a.task.id]);
    assert.equal((await repo.get(b.task.id)).state, 'running');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});