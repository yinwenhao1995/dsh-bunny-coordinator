import assert from 'node:assert/strict';
import test from 'node:test';
import { RoundBudget, isFreeTool } from '../../src/domain/round-budget.js';

test('dispatch and coordinator writes are free', () => {
  assert.equal(isFreeTool('bunny_assignment_create'), true);
  assert.equal(isFreeTool('bunny_space_create'), true);
  assert.equal(isFreeTool('read'), false);
});

test('the budget reminds once at three rounds and blocks at six', () => {
  const budget = new RoundBudget();
  assert.equal(budget.recordStep(['read']).action, 'allow');
  budget.recordStep(['grep']);
  assert.equal(budget.recordStep(['read']).action, 'remind');
  assert.equal(budget.recordStep(['read']).action, 'allow');
  budget.recordStep(['read']);
  const blocked = budget.recordStep(['read']);
  assert.equal(blocked.action, 'block');
  assert.match(blocked.message, /Round 6/);
});

test('a step made only of free calls costs nothing', () => {
  const budget = new RoundBudget();
  assert.deepEqual(budget.recordStep(['bunny_assignment_create', 'bunny_space_create']), { round: 0, action: 'none' });
});

test('blocking can be disabled without changing counting', () => {
  const budget = new RoundBudget({ enabled: false });
  for (let i = 0; i < 8; i += 1) assert.notEqual(budget.recordStep(['read']).action, 'block');
  assert.equal(budget.rounds, 8);
});