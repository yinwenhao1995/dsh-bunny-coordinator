/**
 * 测试集：报告渲染（src/domain/report.js）。
 *
 * 覆盖任务板排序与等待点名、空任务板、完成但无结论的警告、等待用户的提示与交接行。
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { renderBoard, renderHandoff, renderTaskReport } from '../../src/domain/report.js';

test('the board sorts tasks and calls out waiting ones', () => {
  const board = renderBoard([
    { id: 't2', title: 'B', state: 'waiting_answer' },
    { id: 't1', title: 'A', state: 'running' },
  ]);
  assert.match(board, /2 total/);
  assert.match(board, /waiting for the user 1/);
  assert.ok(board.indexOf('t1') < board.indexOf('t2'));
});

test('an empty board says so', () => {
  assert.equal(renderBoard([]), 'Task board: empty.');
});

test('a completed task without a conclusion is warned about', () => {
  const report = renderTaskReport({ id: 't1', title: 'A', state: 'completed', summary: null, doneWhen: ['x'] });
  assert.match(report, /completed without a conclusion/);
  assert.match(report, /- x/);
});

test('a waiting task is not answered by the coordinator', () => {
  const report = renderTaskReport({ id: 't2', title: 'B', state: 'waiting_approval', summary: null });
  assert.match(report, /do not answer on their behalf/);
});

test('handoff is one line', () => {
  assert.equal(renderHandoff({ id: 't1', state: 'completed', summary: 'ok' }), 't1 completed: ok');
});