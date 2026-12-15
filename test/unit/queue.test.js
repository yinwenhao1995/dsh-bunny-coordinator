import assert from 'node:assert/strict';
import test from 'node:test';
import { QueueService } from '../../src/service/queue.service.js';

test('a limit must be a positive integer', () => {
  assert.throws(() => new QueueService(0), /positive integer/);
  assert.throws(() => new QueueService(-1), /positive integer/);
  assert.throws(() => new QueueService(1.5), /positive integer/);
  assert.equal(new QueueService(1).limit, 1);
});

test('only running tasks fill slots', () => {
  const queue = new QueueService(2);
  const tasks = [
    { id: 'a', state: 'running', queuedAtMs: 1 },
    { id: 'b', state: 'waiting_answer', queuedAtMs: 2 },
    { id: 'c', state: 'queued', queuedAtMs: 3 },
  ];
  assert.equal(queue.occupied(tasks), 1);
  assert.equal(queue.isFull(tasks), false);
  assert.equal(queue.next(tasks)?.id, 'c');
  assert.equal(queue.next([...tasks, { id: 'd', state: 'running', queuedAtMs: 4 }]), undefined);
});

test('the queue position excludes the task itself', () => {
  const queue = new QueueService(1);
  const tasks = [{ id: 'a', state: 'queued', queuedAtMs: 1 }, { id: 'b', state: 'queued', queuedAtMs: 2 }];
  assert.equal(queue.position(tasks, 'a'), 1);
  assert.equal(queue.position(tasks, 'b'), 2);
});