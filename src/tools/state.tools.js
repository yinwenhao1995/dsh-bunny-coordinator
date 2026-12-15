import { renderStateView } from '../domain/state-view.js';

/**
 * One read that gives the coordinator the whole picture in a few lines.
 * @param {{ tools: { register: (tool: unknown) => (() => void) | void } }} ctx
 * @param {{ spaces: import('../store/space.repo.js').SpaceRepo, repo: import('../store/assignment.repo.js').AssignmentRepo }} deps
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