/**
 * 测试集：回合预算工具（src/tools/round.tools.js）。
 *
 * 覆盖 bunny_round_step 与 bunny_round_reset：普通调用计数、免费调用不计数、
 * 第三回合提醒、reset 后重新从零计数。
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { RoundBudget } from '../../src/domain/round-budget.js';
import { registerRoundTools } from '../../src/tools/round.tools.js';

test('the coordinator can report a step and read the budget answer', async () => {
  const registered = new Map();
  registerRoundTools(
    { tools: { register: (tool) => { registered.set(tool.name, tool); return () => registered.delete(tool.name); } } },
    { budget: new RoundBudget() },
  );
  const step = registered.get('bunny_round_step');
  const reset = registered.get('bunny_round_reset');
  assert.equal(await step.execute({ tools_used: ['read'] }, {}), 'round 1: within budget');
  await step.execute({ tools_used: ['grep'] }, {});
  assert.match(await step.execute({ tools_used: ['read'] }, {}), /Round 3: prefer delegating/);
  assert.match(await step.execute({ tools_used: ['bunny_assignment_create'] }, {}), /round 3: within budget/);
  assert.equal(await reset.execute({}, {}), 'round budget reset');
  assert.equal(await step.execute({ tools_used: ['read'] }, {}), 'round 1: within budget');
});