/**
 * 测试集：助手服务（src/service/helper.service.js）。
 *
 * 覆盖 explore 的独立会话与后台回报、同毫秒启动的 id 唯一性、verify 提示词内容，
 * 以及空输入在创建会话之前就被拒绝。
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { createHelperService, helperPrompt } from '../../src/service/helper.service.js';

function fakeAgents() {
  const created = [];
  const sent = [];
  return {
    created,
    sent,
    agents: {
      create: async (input) => {
        created.push(input);
        return {
          agent: {
            followup: async (message) => sent.push(message.content[0].text),
            whenIdle: async () => {},
          },
        };
      },
    },
  };
}

test('an explore run gets its own session and reports back', async () => {
  const fake = fakeAgents();
  const reports = [];
  const helpers = createHelperService({
    agents: fake.agents,
    readLastReply: async () => 'the answer',
    notify: async (report) => reports.push(report),
    now: () => 1000,
  });
  const run = await helpers.start('explore', { question: 'where is the queue?', scope: 'src/service' }, 'coordinator-1');
  assert.equal(run.kind, 'explore');
  assert.equal(fake.created.length, 1);
  assert.match(fake.sent[0], /where is the queue\?/);
  assert.match(fake.sent[0], /Scope: src\/service/);
  assert.match(fake.sent[0], /Read only/);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(reports.length, 1);
  assert.equal(reports[0].reply, 'the answer');
  assert.equal(reports[0].coordinatorSessionId, 'coordinator-1');
});

test('two starts in the same millisecond get different ids', async () => {
  const fake = fakeAgents();
  const helpers = createHelperService({ agents: fake.agents, now: () => 1000 });
  const first = await helpers.start('explore', { question: 'a' });
  const second = await helpers.start('explore', { question: 'b' });
  assert.notEqual(first.id, second.id);
  assert.notEqual(first.sessionId, second.sessionId);
});

test('a verify run asks for a verdict', () => {
  const text = helperPrompt('verify', { claim: 'the queue is FIFO', evidence: 'test names' });
  assert.match(text, /Claim: the queue is FIFO/);
  assert.match(text, /verdict \(supported \/ refuted \/ unclear\)/);
});

test('empty input is refused before a session is created', async () => {
  const fake = fakeAgents();
  const helpers = createHelperService({ agents: fake.agents });
  await assert.rejects(helpers.start('explore', { question: '  ' }), /question must not be empty/);
  await assert.rejects(helpers.start('verify', {}), /claim must not be empty/);
  assert.equal(fake.created.length, 0);
});