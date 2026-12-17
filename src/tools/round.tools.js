/**
 * 回合预算工具集。
 *
 * 所属模块：tools。
 * 职责：注册 bunny_round_step（上报本步工具并读取预算判定）与 bunny_round_reset（清零）。
 * 没有宿主钩子时，这是协调者自报的、建议性的预算。
 */
/**
 * Self-reported round budget. Without a host hook this is advisory: the
 * coordinator reports the tools of a step and reads the budget's answer.
 *
 * @param {{ tools: { register: (tool: unknown) => (() => void) | void } }} ctx
 * @param {{ budget: import('../domain/round-budget.js').RoundBudget }} deps
 */
/**
 * 注册 bunny_round_step 与 bunny_round_reset。
 * @param {{ tools: { register: (tool: unknown) => (() => void) | void } }} ctx
 * @param {{ budget: import('../domain/round-budget.js').RoundBudget }} deps
 * @returns {() => void}
 */
export function registerRoundTools(ctx, deps) {
  const { budget } = deps;
  const disposers = [];
  const text = () => ({
    schema: { type: 'string' },
    render: (_args, value) => [{ type: 'text', text: value }],
  });

  disposers.push(
    ctx.tools.register({
      name: 'bunny_round_step',
      description:
        'Report the tools used in this step and read the round budget answer. Free calls such as dispatching do not count.',
      parameters: {
        tools_used: {
          type: 'array',
          items: { type: 'string' },
          required: true,
          description: 'Tool names called in this step.',
        },
      },
      output: text(),
      async execute(args) {
        const result = budget.recordStep(args.tools_used ?? []);
        return result.message ?? `round ${result.round}: within budget`;
      },
    }),
  );

  disposers.push(
    ctx.tools.register({
      name: 'bunny_round_reset',
      description: 'Reset the round budget, for example when starting a new turn.',
      parameters: {},
      output: text(),
      async execute() {
        budget.reset();
        return 'round budget reset';
      },
    }),
  );

  return () => {
    for (const dispose of disposers.reverse()) if (typeof dispose === 'function') dispose();
  };
}