/**
 * 测试集：状态块（src/domain/state-view.js）。
 *
 * 覆盖空状态仍是合法块、任务计数、每个工作线的未终结任务数，以及终态任务不计入 open。
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { renderStateView } from '../../src/domain/state-view.js';

test('an empty coordinator state is still a valid block', () => {
  const text = renderStateView({ spaces: [], tasks: [] });
  assert.match(text, /^<coordinator-state>/);
  assert.match(text, /spaces: 0/);
  assert.match(text, /tasks: 0 total/);
  assert.match(text, /<\/coordinator-state>$/);
});

test('counts and open work per space are reported', () => {
  const text = renderStateView({
    spaces: [{ id: 's1', name: 'Bunny' }],
    tasks: [
      { id: 't1', spaceId: 's1', state: 'running', title: 'A' },
      { id: 't2', spaceId: 's1', state: 'queued', title: 'B' },
      { id: 't3', spaceId: 's1', state: 'waiting_answer', title: 'C' },
      { id: 't4', spaceId: 's1', state: 'completed', title: 'D' },
    ],
  });
  assert.match(text, /- s1 Bunny \(3 open\)/);
  assert.match(text, /running 1 · queued 1 · waiting 1 · completed 1/);
  assert.match(text, /- t3 \[waiting_answer\] C/);
  // A stopped task is closed, not open.
  assert.match(renderStateView({ spaces: [{ id: 's2', name: 'X' }], tasks: [{ id: 't9', spaceId: 's2', state: 'stopped', title: 'Z' }] }), /- s2 X \(0 open\)/);
});