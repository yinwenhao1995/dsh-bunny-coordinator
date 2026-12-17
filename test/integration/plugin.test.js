/**
 * 集成测试：插件整体装配（src/index.js）。
 *
 * 用最小宿主跑一遍真实流程：注册工具与命令、创建工作线、派发两个任务观察排队、
 * 完成一个后下一个接替、向任务追加消息，最后执行 /space 命令。
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { testTmpBase } from '../helpers/tmp.js';
import { apply } from '../../src/index.js';

/** A minimal host: the plugin only talks to DSH through these services. */
function fakeHost() {
  const tools = new Map();
  const commands = new Map();
  const delivered = [];
  const cancelled = [];
  const ctx = {
    tools: { register: (tool) => { tools.set(tool.name, tool); return () => tools.delete(tool.name); } },
    commands: { register: (cmd) => { commands.set(cmd.name, cmd); return () => commands.delete(cmd.name); } },
    effect: (run) => run(),
    agents: {
      create: async ({ sessionId }) => ({
        agent: {
          followup: async (message) => delivered.push({ sessionId, text: message.content[0].text }),
          cancel: async () => cancelled.push(sessionId),
        },
        dispose: async () => {},
      }),
    },
  };
  return { ctx, tools, commands, delivered, cancelled };
}

test('the plugin registers tools and commands and runs a full assignment flow', async () => {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-int-'));
  const host = fakeHost();
  try {
    apply(host.ctx, { dataDir: dir, maxActive: 1 });
    assert.ok(host.tools.has('bunny_space_create'));
    assert.ok(host.tools.has('bunny_assignment_create'));
    assert.ok(host.commands.has('space'));
    assert.ok(host.commands.has('tasks'));

    const exec = { agent: { session: { id: 'root-session' } } };
    const created = await host.tools.get('bunny_space_create').execute({ name: 'S', goal: 'G' }, exec);
    const spaceId = /space_[a-z0-9_]+/.exec(created)[0];

    const first = await host.tools.get('bunny_assignment_create').execute({
      space_id: spaceId, title: 'A', content: 'do A', done_when: ['a done'], user_words: 'go',
    }, exec);
    assert.match(first, /\[running\]/);
    assert.equal(host.delivered.length, 1);

    const second = await host.tools.get('bunny_assignment_create').execute({
      space_id: spaceId, title: 'B', content: 'do B', done_when: ['b done'], user_words: 'go',
    }, exec);
    assert.match(second, /\[queued\]/);
    assert.match(second, /position 1/);

    const idA = /task_[a-z0-9_]+/.exec(first)[0];
    await host.tools.get('bunny_assignment_summary').execute({ assignment_id: idA, summary: 'A verified' }, exec);
    // The second task takes the freed slot.
    const list = await host.tools.get('bunny_assignment_list').execute({}, exec);
    assert.match(list, /\[running\]/);
    assert.match(list, /B/);

    const idB = /task_[a-z0-9_]+/.exec(second)[0];
    await host.tools.get('bunny_assignment_send').execute({ assignment_id: idB, content: 'more' }, exec);
    assert.equal(host.delivered.at(-1).text, 'more');

    const cmd = await host.commands.get('space').handler({ rawInput: '', agent: {} });
    assert.match(cmd.text, /space_/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});