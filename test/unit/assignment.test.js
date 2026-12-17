/**
 * 测试集：任务领域逻辑（src/domain/assignment.js）。
 *
 * 覆盖槽位判定、队列顺序、启动条件、等待任务不占槽，以及终态不可再迁移。
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { assertTransition, canStart, canTransition, holdsSlot, nextQueued, occupiedCount } from '../../src/domain/assignment.js';

test('only executing tasks hold a slot', () => {
  assert.equal(holdsSlot('running'), true);
  // A queued task is waiting for a slot, not holding one.
  assert.equal(holdsSlot('queued'), false);
  assert.equal(holdsSlot('waiting_answer'), false);
  assert.equal(holdsSlot('completed'), false);
});

test('the oldest queued task starts first, across spaces', () => {
  const tasks = [
    { id: 'b', state: 'queued', queuedAtMs: 20 },
    { id: 'a', state: 'queued', queuedAtMs: 10 },
    { id: 'c', state: 'running', queuedAtMs: 5 },
  ];
  assert.equal(nextQueued(tasks)?.id, 'a');
});

test('a task starts only when a slot is free', () => {
  assert.equal(canStart('queued', 19, 20), true);
  assert.equal(canStart('queued', 20, 20), false);
  assert.equal(canStart('running', 0, 20), false);
});

test('waiting tasks do not occupy slots', () => {
  assert.equal(
    occupiedCount([{ state: 'running' }, { state: 'waiting_approval' }, { state: 'queued' }]),
    1,
  );
});

test('terminal tasks never transition again', () => {
  assert.equal(canTransition('running', 'completed'), true);
  assert.equal(canTransition('completed', 'running'), false);
  assert.equal(canTransition('queued', 'running'), true);
  assert.throws(() => assertTransition('canceled', 'running'), /illegal assignment transition/);
});