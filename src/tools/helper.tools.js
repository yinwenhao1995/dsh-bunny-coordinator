/**
 * 助手工具集。
 *
 * 所属模块：tools。
 * 职责：注册 bunny_explore（只读调查）与 bunny_verify（核实说法）。
 * 两者只启动助手会话并在后台回报，不占任务槽位、不产出交付物。
 */
/**
 * Helper tools: quick read-only investigation and verification.
 * @param {{ tools: { register: (tool: unknown) => (() => void) | void } }} ctx
 * @param {{ helpers: ReturnType<import('../service/helper.service.js').createHelperService> }} deps
 */
/**
 * 注册 bunny_explore 与 bunny_verify。
 * @param {{ tools: { register: (tool: unknown) => (() => void) | void } }} ctx
 * @param {{ helpers: ReturnType<import('../service/helper.service.js').createHelperService> }} deps
 * @returns {() => void}
 */
export function registerHelperTools(ctx, deps) {
  const { helpers } = deps;
  const disposers = [];
  const text = () => ({
    schema: { type: 'string' },
    render: (_args, value) => [{ type: 'text', text: value }],
  });

  disposers.push(
    ctx.tools.register({
      name: 'bunny_explore',
      description:
        'Send a read-only investigation to a helper session. It reports back; it produces no deliverable and takes no task slot.',
      parameters: {
        question: { type: 'string', required: true, description: 'What to find out.' },
        scope: { type: 'string', description: 'Where to look: paths, files or a subsystem.' },
      },
      output: text(),
      async execute(args, exec) {
        const run = await helpers.start('explore', args, exec?.agent?.session?.id ?? exec?.agent?.id);
        return `Explore started: ${run.id} (session ${run.sessionId}).`;
      },
    }),
  );

  disposers.push(
    ctx.tools.register({
      name: 'bunny_verify',
      description:
        'Ask a helper session to check a claim against the actual files or commands. It reports supported, refuted or unclear.',
      parameters: {
        claim: { type: 'string', required: true, description: 'The claim to check.' },
        evidence: { type: 'string', description: 'What already suggests it is true.' },
      },
      output: text(),
      async execute(args, exec) {
        const run = await helpers.start('verify', args, exec?.agent?.session?.id ?? exec?.agent?.id);
        return `Verification started: ${run.id} (session ${run.sessionId}).`;
      },
    }),
  );

  return () => {
    for (const dispose of disposers.reverse()) if (typeof dispose === 'function') dispose();
  };
}