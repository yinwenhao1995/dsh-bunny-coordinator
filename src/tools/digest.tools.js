import { diffSnapshots, renderDigest, snapshotOf } from '../domain/digest.js';

/**
 * Incremental delivery of the task board: what changed since this
 * conversation last advanced its baseline.
 *
 * @param {{ tools: { register: (tool: unknown) => (() => void) | void } }} ctx
 * @param {{ repo: import('../store/assignment.repo.js').AssignmentRepo, baseline: import('../store/baseline.repo.js').BaselineRepo }} deps
 */
export function registerDigestTools(ctx, deps) {
  const { repo, baseline } = deps;
  const disposers = [];

  disposers.push(
    ctx.tools.register({
      name: 'bunny_assignment_digest',
      description:
        'Show what changed on the task board since the last digest. Set advance to record the current board as delivered.',
      parameters: {
        advance: { type: 'boolean', description: 'Update the baseline to the current board.' },
      },
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: value }],
      },
      async execute(args, exec) {
        const sessionId = exec?.agent?.session?.id ?? exec?.agent?.id ?? 'default';
        const current = snapshotOf(await repo.list());
        const previous = await baseline.get(sessionId);
        const text = renderDigest(diffSnapshots(previous, current));
        if (args.advance !== true) return text;
        await baseline.set(sessionId, current);
        return `${text}\n(baseline advanced)`;
      },
    }),
  );

  return () => {
    for (const dispose of disposers.reverse()) if (typeof dispose === 'function') dispose();
  };
}