/**
 * 状态视图工具。
 *
 * 所属模块：tools。
 * 职责：注册 bunny_state_view：一次读取工作线、任务计数和每个任务一行。
 * 副作用：只读。
 */
import { renderStateView } from '../domain/state-view.js';

/**
 * One read that gives the coordinator the whole picture in a few lines.
 * @param {{ tools: { register: (tool: unknown) => (() => void) | void } }} ctx
 * @param {{ spaces: import('../store/space.repo.js').SpaceRepo, repo: import('../store/assignment.repo.js').AssignmentRepo }} deps
 */
/**
 * 注册 bunny_state_view。
 * @param {{ tools: { register: (tool: unknown) => (() => void) | void } }} ctx
 * @param {{ spaces: import('../store/space.repo.js').SpaceRepo, repo: import('../store/assignment.repo.js').AssignmentRepo }} deps
 * @returns {() => void}
 */
export function registerStateTools(ctx, deps) {
  const { spaces, repo } = deps;
  const disposers = [];
  disposers.push(
    ctx.tools.register({
      name: 'bunny_state_view',
      description: 'Show the coordinator state block: spaces, task counts and one line per task.',
      parameters: {},
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: value }],
      },
      async execute() {
        return renderStateView({ spaces: await spaces.list(), tasks: await repo.list() });
      },
    }),
  );
  return () => {
    for (const dispose of disposers.reverse()) if (typeof dispose === 'function') dispose();
  };
}