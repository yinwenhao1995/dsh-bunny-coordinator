/**
 * 测试集：任务工具（src/tools/assignment.tools.js）。
 *
 * 覆盖 bunny_assignment_events 的事件历史与回传内容、bunny_assignment_list 的过滤，
 * 以及查询不存在的任务时的错误。
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { testTmpBase } from '../helpers/tmp.js';
import { JsonStore } from '../../src/store/json-store.js';
import { AssignmentRepo } from '../../src/store/assignment.repo.js';
import { registerAssignmentTools } from '../../src/tools/assignment.tools.js';

test('bunny_assignment_events returns the history and the reported reply', async () => {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-tools-'));
  try {
    const repo = new AssignmentRepo(new JsonStore(dir));
    const registered = new Map();
    const ctx = { tools: { register: (tool) => { registered.set(tool.name, tool); return () => registered.delete(tool.name); } } };
    registerAssignmentTools(ctx, { assignments: {}, repo });
    assert.ok(registered.has('bunny_assignment_events'));
    const task = await repo.create({ spaceId: 's', title: 'T', content: 'C', doneWhen: ['x'], userWords: 'u', assignerSessionId: 'root' }, 1000);
    await repo.update(task.id, { state: 'running' }, 2000);
    await repo.appendEvent(task.id, 'round-ended', { reply: 'the reply' }, 'round:1', 3000);
    const text = await registered.get('bunny_assignment_events').execute({ assignment_id: task.id }, {});
    assert.match(text, /\[running\]/);
    assert.match(text, /round-ended: the reply/);
    await assert.rejects(registered.get('bunny_assignment_events').execute({ assignment_id: 'nope' }, {}), /no such assignment/);
    const filtered = await registered.get('bunny_assignment_list').execute({ space_id: 'other' }, {});
    assert.equal(filtered, 'No assignments yet.');
    const own = await registered.get('bunny_assignment_list').execute({ space_id: 's' }, {});
    assert.match(own, /T/);
    const running = await registered.get('bunny_assignment_list').execute({ state: 'running' }, {});
    assert.match(running, /T/);
    const none = await registered.get('bunny_assignment_list').execute({ state: 'canceled' }, {});
    assert.equal(none, 'No assignments yet.');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});