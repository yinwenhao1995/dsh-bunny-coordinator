/**
 * 工作状态工具集。
 *
 * 所属模块：tools。
 * 职责：注册 bunny_working_state_add / list / close：记录跨任务的纠正、约束、开放问题与
 * 上下文缺口，列出活跃条目，或按原因关闭条目（条目保留为历史）。
 * 副作用：add / close 写 ledger.json。
 */
import { activeEntries } from '../domain/ledger.js';

/**
 * Working-state tools: the cross-space corrections, constraints and open
 * questions the coordinator must not forget between tasks.
 *
 * @param {{ tools: { register: (tool: unknown) => (() => void) | void } }} ctx
 * @param {{ ledger: import('../store/ledger.repo.js').LedgerRepo, now: () => number }} deps
 */
/**
 * 注册 bunny_working_state_add / list / close。
 * @param {{ tools: { register: (tool: unknown) => (() => void) | void } }} ctx
 * @param {{ ledger: import('../store/ledger.repo.js').LedgerRepo, now: () => number }} deps
 * @returns {() => void}
 */
export function registerLedgerTools(ctx, deps) {
  const { ledger, now } = deps;
  const disposers = [];
  const text = () => ({
    schema: { type: 'string' },
    render: (_args, value) => [{ type: 'text', text: value }],
  });

  disposers.push(
    ctx.tools.register({
      name: 'bunny_working_state_add',
      description:
        'Record a correction, constraint, open question or context gap that applies across work items or is time-sensitive.',
      parameters: {
        kind: {
          type: 'string',
          required: true,
          enum: ['correction', 'constraint', 'open_question', 'context_gap'],
        },
        text: { type: 'string', required: true, description: 'One self-contained statement.' },
        scope: { type: 'string', description: 'Defaults to global.' },
      },
      output: text(),
      async execute(args, exec) {
        const entry = await ledger.add(
          { ...args, sourceSessionId: exec?.agent?.session?.id ?? exec?.agent?.id },
          now(),
        );
        return `Recorded ${entry.id} (${entry.kind}).`;
      },
    }),
  );

  disposers.push(
    ctx.tools.register({
      name: 'bunny_working_state_list',
      description: 'List the active working-state entries, newest first.',
      parameters: {},
      output: text(),
      async execute() {
        const items = activeEntries(await ledger.list());
        if (items.length === 0) return 'The working-state ledger is empty.';
        return items
          .map((item) => `${item.id}  [${item.kind}]  ${item.text}`)
          .join('\n');
      },
    }),
  );

  disposers.push(
    ctx.tools.register({
      name: 'bunny_working_state_close',
      description: 'Close an entry once it is done, answered, withdrawn or expired. The row stays as history.',
      parameters: {
        entry_id: { type: 'string', required: true },
        reason: { type: 'string', required: true, enum: ['done', 'answered', 'withdrawn', 'expired'] },
        note: { type: 'string' },
      },
      output: text(),
      async execute(args) {
        await ledger.close(args.entry_id, { reason: args.reason, note: args.note }, now());
        return `Closed ${args.entry_id} (${args.reason}).`;
      },
    }),
  );

  return () => {
    for (const dispose of disposers.reverse()) if (typeof dispose === 'function') dispose();
  };
}