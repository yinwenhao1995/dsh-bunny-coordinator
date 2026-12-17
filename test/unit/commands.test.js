/**
 * 测试集：斜杠命令（src/commands/index.js）。
 *
 * 覆盖 /space 与 /tasks 的列表、详情（简报 / 事件回传）、缺省输入与错误分支。
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { testTmpBase } from '../helpers/tmp.js';
import { JsonStore } from '../../src/store/json-store.js';
import { SpaceRepo } from '../../src/store/space.repo.js';
import { AssignmentRepo } from '../../src/store/assignment.repo.js';
import { registerCommands } from '../../src/commands/index.js';

async function setup() {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-cmd-'));
  const store = new JsonStore(dir);
  const spaces = new SpaceRepo(store);
  const repo = new AssignmentRepo(store);
  const commands = new Map();
  registerCommands({ commands: { register: (cmd) => { commands.set(cmd.name, cmd); return () => commands.delete(cmd.name); } } }, { spaces, repo });
  return { dir, spaces, repo, commands };
}

test('/space lists spaces and shows one brief', async () => {
  const { dir, spaces, commands } = await setup();
  try {
    const empty = await commands.get('space').handler({ rawInput: '' });
    assert.equal(empty.text, 'No task spaces yet.');
    const space = await spaces.create({ name: 'S', goal: 'G' }, 1000);
    const list = await commands.get('space').handler({ rawInput: '' });
    assert.match(list.text, /S/);
    await spaces.linkSession(space.id, 'sess_1', 2000);
    const one = await commands.get('space').handler({ rawInput: space.id });
    assert.match(one.text, /<goal>/);
    assert.match(one.text, /1 session\(s\)/);
    // A missing rawInput must not throw.
    assert.equal((await commands.get('space').handler({})).kind, 'success');
    await spaces.setArchived(space.id, true, 3000);
    assert.match((await commands.get('space').handler({ rawInput: '' })).text, /\(archived\)/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('/tasks lists tasks and shows one with its reported reply', async () => {
  const { dir, spaces, repo, commands } = await setup();
  try {
    const space = await spaces.create({ name: 'S', goal: 'G' }, 1000);
    const task = await repo.create({ spaceId: space.id, title: 'T', content: 'C', doneWhen: ['x'], userWords: 'u', assignerSessionId: 'root' }, 2000);
    await repo.update(task.id, { state: 'running' }, 3000);
    await repo.appendEvent(task.id, 'round-ended', { reply: 'the task reply' }, 'round:1', 4000);
    const list = await commands.get('tasks').handler({ rawInput: '' });
    assert.match(list.text, /running 1/);
    const one = await commands.get('tasks').handler({ rawInput: task.id });
    assert.match(one.text, /\[running\]/);
    assert.match(one.text, /round-ended: the task reply/);
    const missing = await commands.get('tasks').handler({ rawInput: 'nope' });
    assert.equal(missing.kind, 'error');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});