import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { testTmpBase } from '../helpers/tmp.js';
import { apply } from '../../src/index.js';

function host() {
  const tools = [];
  const commands = [];
  const ctx = {
    tools: { register: (tool) => { tools.push(tool.name); return () => {}; } },
    commands: { register: (cmd) => { commands.push(cmd.name); return () => {}; } },
    effect: (run) => run(),
    agents: { create: async () => ({ agent: { followup: async () => {}, whenIdle: async () => {}, cancel: async () => {} }, dispose: async () => {} }) },
    systemPrompt: { section: () => () => {} },
  };
  return { ctx, tools, commands };
}

test('the plugin registers a complete, duplicate-free surface', async () => {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-surface-'));
  try {
    const { ctx, tools, commands } = host();
    apply(ctx, { dataDir: dir });
    assert.equal(new Set(tools).size, tools.length, 'duplicate tool name');
    assert.ok(tools.every((name) => name.startsWith('bunny_')), 'every tool is namespaced');
    assert.equal(new Set(commands).size, commands.length, 'duplicate command name');
    for (const name of [
      'bunny_space_create',
      'bunny_assignment_create',
      'bunny_assignment_review',
      'bunny_assignment_digest',
      'bunny_working_state_add',
      'bunny_memory_add',
      'bunny_state_view',
      'bunny_export',
      'bunny_backup',
      'bunny_explore',
      'bunny_verify',
    ]) {
      assert.ok(tools.includes(name), `missing tool ${name}`);
    }
    assert.deepEqual(commands.sort(), ['space', 'tasks']);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});