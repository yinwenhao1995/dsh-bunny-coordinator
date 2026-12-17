/**
 * 测试集：复核闸门与等待/恢复流程（src/service/assignment.service.js）。
 *
 * 覆盖等待中的任务释放槽位并能重新入队、失败任务可重试而完成任务不可，
 * 以及开启 requireVerdict 后只有通过复核才能完成。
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
import { canTransition } from '../../src/domain/assignment.js';

async function setup(options = {}) {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-extra-'));
  const store = new JsonStore(dir);
  const spaces = new SpaceRepo(store);
  const repo = new AssignmentRepo(store);
  const space = await spaces.create({ name: 'S', goal: 'G' }, 1);
  let clock = 10;
  const service = new AssignmentService({
    repo, spaces,
    dispatcher: { start: async (t) => ({ sessionId: `sess_${t.id}` }), steer: async () => {}, stop: async () => {} },
    limit: 1,
    now: () => (clock += 10),
    ...options,
  });
  const create = (title) => service.create({ spaceId: space.id, title, content: title, doneWhen: ['x'], userWords: 'go', assignerSessionId: 'root' });
  const cleanup = () => rm(dir, { recursive: true, force: true });
  return { service, repo, create, cleanup };
}

test('a waiting task frees its slot and can resume into the queue', async () => {
  const { service, repo, create, cleanup } = await setup();
  try {
    const a = await create('A');
    const b = await create('B');
    assert.equal(a.task.state, 'running');
    assert.equal(b.task.state, 'queued');
    await service.wait(a.task.id, 'waiting_answer');
    assert.equal((await repo.get(b.task.id)).state, 'running');
    assert.equal((await service.resume(a.task.id)).state, 'queued');
    await service.summary(b.task.id, 'done B');
    assert.equal((await repo.get(a.task.id)).state, 'running');
  } finally {
    await cleanup();
  }
});

test('a waiting task may go back to the queue', () => {
  assert.equal(canTransition('waiting_answer', 'queued'), true);
  assert.equal(canTransition('waiting_approval', 'queued'), true);
});

test('a failed task can be retried but a completed one cannot', async () => {
  const { service, repo, create, cleanup } = await setup();
  try {
    const a = await create('A');
    await service.summary(a.task.id, 'done');
    await assert.rejects(service.retry(a.task.id), /cannot retry/);
    const b = await create('B');
    await repo.update(b.task.id, { state: 'failed' }, 100);
    const retried = await service.retry(b.task.id);
    assert.equal(retried.state, 'running');
  } finally {
    await cleanup();
  }
});

test('the verdict gate requires a passing review', async () => {
  const { service, create, cleanup } = await setup({ requireVerdict: true });
  try {
    const a = await create('A');
    await assert.rejects(service.summary(a.task.id, 'done'), /passing review/);
    await service.review(a.task.id, 'fail', 'missing edge case');
    await assert.rejects(service.summary(a.task.id, 'done'), /passing review/);
    await service.review(a.task.id, 'pass', 'checked by hand');
    assert.equal((await service.summary(a.task.id, 'done')).state, 'completed');
  } finally {
    await cleanup();
  }
});