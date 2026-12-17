/**
 * 记忆工具集。
 *
 * 所属模块：tools。
 * 职责：注册 bunny_memory_add（记录一条长期事实，重复内容被忽略）与 bunny_memory_list
 * （按分区渲染）。
 * 副作用：add 写 memory.json。
 */
import { MEMORY_SECTIONS, renderMemory } from '../domain/memory.js';

/**
 * Memory tools: what the coordinator learned about the user that outlives a task.
 * @param {{ tools: { register: (tool: unknown) => (() => void) | void } }} ctx
 * @param {{ memory: import('../store/memory.repo.js').MemoryRepo, now: () => number }} deps
 */
/**
 * 注册 bunny_memory_add 与 bunny_memory_list。
 * @param {{ tools: { register: (tool: unknown) => (() => void) | void } }} ctx
 * @param {{ memory: import('../store/memory.repo.js').MemoryRepo, now: () => number }} deps
 * @returns {() => void}
 */
export function registerMemoryTools(ctx, deps) {
  const { memory, now } = deps;
  const disposers = [];
  const text = () => ({
    schema: { type: 'string' },
    render: (_args, value) => [{ type: 'text', text: value }],
  });

  disposers.push(
    ctx.tools.register({
      name: 'bunny_memory_add',
      description: 'Record one durable fact about the user or their work. Duplicates are ignored.',
      parameters: {
        section: { type: 'string', enum: MEMORY_SECTIONS, description: 'user, work or habits.' },
        text: { type: 'string', required: true, description: 'One self-contained fact.' },
      },
      output: text(),
      async execute(args, exec) {
        const entry = await memory.add({ ...args, sourceSessionId: exec?.agent?.session?.id ?? exec?.agent?.id }, now());
        return `Remembered ${entry.id} (${entry.section}).`;
      },
    }),
  );

  disposers.push(
    ctx.tools.register({
      name: 'bunny_memory_list',
      description: 'Show the memory grouped by section.',
      parameters: {},
      output: text(),
      async execute() {
        return renderMemory(await memory.list());
      },
    }),
  );

  return () => {
    for (const dispose of disposers.reverse()) if (typeof dispose === 'function') dispose();
  };
}