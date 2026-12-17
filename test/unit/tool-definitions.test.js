/**
 * 测试集：工具与命令定义完整性。
 *
 * 装配插件后逐个检查：工具都有 execute、parameters、输出 schema 与 render、非空描述；
 * 命令名合法、有 handler 与描述；同时覆盖 dataDir 为空白时的启动错误。
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { testTmpBase } from '../helpers/tmp.js';
import { apply } from '../../src/index.js';

function host() {
  const ctx = {
    tools: { register: () => () => {} },
    commands: { register: () => () => {} },
    effect: (run) => run(),
    agents: { create: async () => ({ agent: { followup: async () => {}, whenIdle: async () => {}, cancel: async () => {} }, dispose: async () => {} }) },
    systemPrompt: { section: () => () => {} },
  };
  return { ctx };
}

test('every registered tool and command is a complete definition', async () => {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-defs-'));
  try {
    const tools = new Map();
    const commands = new Map();
    const ctx = {
      tools: { register: (tool) => { tools.set(tool.name, tool); return () => tools.delete(tool.name); } },
      commands: { register: (cmd) => { commands.set(cmd.name, cmd); return () => commands.delete(cmd.name); } },
      effect: (run) => run(),
      agents: { create: async () => ({ agent: { followup: async () => {}, whenIdle: async () => {}, cancel: async () => {} }, dispose: async () => {} }) },
      systemPrompt: { section: () => () => {} },
    };
    assert.throws(() => apply(host().ctx, { dataDir: '   ' }), /dataDir must not be empty/);
    apply(ctx, { dataDir: dir });

    for (const [name, tool] of tools) {
      assert.equal(typeof tool.execute, 'function', `${name} has execute`);
      assert.ok(tool.parameters && typeof tool.parameters === 'object', `${name} declares parameters`);
      assert.ok(tool.output?.schema, `${name} declares an output schema`);
      assert.equal(typeof tool.output.render, 'function', `${name} renders its output`);
      assert.ok(typeof tool.description === 'string' && tool.description.length > 10, `${name} describes itself`);
    }
    for (const [name, cmd] of commands) {
      assert.match(name, /^[a-z][a-z0-9-]*$/, `${name} is a valid command name`);
      assert.equal(typeof cmd.handler, 'function', `${name} has a handler`);
      assert.ok(cmd.description, `${name} describes itself`);
    }
    assert.ok(tools.size > 20);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});