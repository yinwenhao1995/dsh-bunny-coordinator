/**
 * 测试集：派发器（src/service/dispatcher.service.js）。
 *
 * 覆盖建会话与发首条消息、本轮结束事件与通知、revision 决定去重键、无模型时用宿主默认，
 * 以及空间简报和任务提示词的内容。
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { createAgentDispatcher, taskPrompt } from '../../src/service/dispatcher.service.js';

test('start creates one session, sends the prompt and records the round end', async () => {
  const calls = [];
  const events = [];
  const notified = [];
  const dispatcher = createAgentDispatcher({
    agents: {
      create: async (input) => {
        calls.push(input);
        return {
          agent: {
            followup: async () => {},
            whenIdle: async () => {},
            cancel: async () => {},
          },
        };
      },
    },
    repo: { appendEvent: async (...args) => events.push(args) },
    model: { provider: 'deepseek', model: 'deepseek-chat' },
    readLastReply: async () => 'the task reply',
    notify: async (t, reply) => notified.push({ id: t.id, reply }),
    now: () => 42,
  });
  const task = { id: 'task_1', revision: 0, title: 'A', content: 'do it', doneWhen: ['x'], userWords: 'go' };
  assert.equal((await dispatcher.start(task)).sessionId, 'bunny-task-task_1');
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].agentOptions, { provider: 'deepseek', model: 'deepseek-chat' });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(events[0][1], 'round-ended');
  assert.equal(events[0][2].reply, 'the task reply');
  assert.deepEqual(notified[0], { id: 'task_1', reply: 'the task reply' });
  // A revived task (higher revision) gets a different dedupe key.
  await dispatcher.start({ ...task, revision: 3 });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.notEqual(events[0][3], events[1][3]);
});

test('without a model the session uses the host default', async () => {
  const calls = [];
  const dispatcher = createAgentDispatcher({
    agents: { create: async (input) => { calls.push(input); return { agent: { followup: async () => {}, whenIdle: async () => {}, cancel: async () => {} } }; } },
    repo: { appendEvent: async () => {} },
  });
  await dispatcher.start({ id: 't', title: 'A', content: 'c', doneWhen: [], userWords: 'u' });
  assert.equal(calls[0].agentOptions, undefined);
});

test('the space brief is included when available', async () => {
  const sent = [];
  const dispatcher = createAgentDispatcher({
    agents: { create: async () => ({ agent: { followup: async (m) => sent.push(m.content[0].text), whenIdle: async () => {}, cancel: async () => {} } }) },
    repo: { appendEvent: async () => {} },
    spaces: { readBrief: async () => ({ summary: 'the brief summary' }) },
  });
  await dispatcher.start({ id: 't', spaceId: 's', title: 'A', content: 'c', doneWhen: [], userWords: 'u' });
  assert.match(sent[0], /## Space brief\n\nthe brief summary/);
});

test('taskPrompt carries the instructions and done criteria', () => {
  const text = taskPrompt({ title: 'T', content: 'C', doneWhen: ['a', 'b'], userWords: 'mine' });
  assert.match(text, /# T/);
  assert.match(text, /- a\n- b/);
  assert.match(text, /The user's own words: mine/);
});