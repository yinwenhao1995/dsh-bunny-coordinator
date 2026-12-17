/**
 * Lightweight helper agents: a read-only investigation or a verification of a
 * claim, run in their own session and reported back. Unlike an assignment they
 * produce no deliverable and hold no queue slot.
 */
/**
 * 轻量助手（模块级说明）：在独立会话里做只读调查或核实某个说法，然后把结论报回。
 * 与委派任务不同，它不产出交付物，也不占任务队列的槽位。
 */

/** The instruction each helper kind starts with. */
/**
 * 生成助手会话的第一条指令：explore 要求只读调查并给出事实与查过的路径；
 * verify 要求对照真实文件或命令判断说法，并输出 supported / refuted / unclear。
 * @param {'explore' | 'verify'} kind
 * @param {{ question?: string, scope?: string, claim?: string, evidence?: string }} input
 * @returns {string}
 */
export function helperPrompt(kind, input) {
  if (kind === 'explore') {
    return [
      '# Explore',
      '',
      input.question,
      '',
      ...(input.scope ? [`Scope: ${input.scope}`, ''] : []),
      'Read only. Do not modify files. Answer with the facts and the file paths you checked.',
    ].join('\n');
  }
  return [
    '# Verify',
    '',
    `Claim: ${input.claim}`,
    ...(input.evidence ? ['', `Evidence to check: ${input.evidence}`] : []),
    '',
    'Judge the claim against the actual files or commands, not against how plausible it sounds.',
    'Answer with: verdict (supported / refuted / unclear), the evidence, and what you could not check.',
  ].join('\n');
}

/**
 * Starts a helper session and reports its answer when the round ends.
 *
 * @param {{
 *   agents: { create: (input: { sessionId: string, agentOptions?: unknown }) => Promise<any> },
 *   model?: { provider: string, model: string, reasoningEffort?: string },
 *   readLastReply?: (sessionId: string) => Promise<string | undefined>,
 *   notify?: (report: { id: string, kind: string, sessionId: string, coordinatorSessionId?: string, reply?: string }) => Promise<void>,
 *   now?: () => number
 * }} deps
 */
/**
 * 创建助手服务。start 会建会话、发指令，并在会话空闲后读取最后一条回复、
 * 通知协调者，最后从 runs 中移除；收尾过程中的失败不会抛给调用方。
 * @param {{
 *   agents: { create: (input: { sessionId: string, agentOptions?: unknown }) => Promise<any> },
 *   model?: { provider: string, model: string, reasoningEffort?: string },
 *   readLastReply?: (sessionId: string) => Promise<string | undefined>,
 *   notify?: (report: { id: string, kind: string, sessionId: string, coordinatorSessionId?: string, reply?: string }) => Promise<void>,
 *   now?: () => number
 * }} deps
 * @returns {{ runs: Map<string, any>, start: (kind: 'explore' | 'verify', input: object, coordinatorSessionId?: string) => Promise<{ id: string, sessionId: string, kind: string }> }}
 */
export function createHelperService(deps) {
  const { agents, model, readLastReply, notify } = deps;
  const now = deps.now ?? (() => Date.now());
  const runs = new Map();
  /** Two starts in the same millisecond must still get distinct ids. */
  let seq = 0;

  return {
    runs,
    /**
     * @param {'explore' | 'verify'} kind
     * @param {{ question?: string, scope?: string, claim?: string, evidence?: string }} input
     * @param {string} [coordinatorSessionId] the session that started it, so the report can return there
     */
    /**
     * 启动一次助手运行：先校验必填输入（空输入不建会话），再创建会话并发送指令。
     * 会话空闲后的收尾在后台进行，不阻塞返回。
     * @param {'explore' | 'verify'} kind
     * @param {{ question?: string, scope?: string, claim?: string, evidence?: string }} input
     * @param {string} [coordinatorSessionId] 发起它的会话，报告会回到这里
     * @returns {Promise<{ id: string, sessionId: string, kind: string }>}
     */
    async start(kind, input, coordinatorSessionId) {
      if (kind === 'explore' && !input.question?.trim()) throw new Error('question must not be empty');
      if (kind === 'verify' && !input.claim?.trim()) throw new Error('claim must not be empty');
      seq += 1;
      const id = `${kind}_${now().toString(36)}_${seq.toString(36)}`;
      const sessionId = `bunny-${id}`;
      const handle = await agents.create({ sessionId, ...(model ? { agentOptions: model } : {}) });
      runs.set(id, handle);
      await handle.agent.followup({
        content: [{ type: 'text', text: helperPrompt(kind, input) }],
        source: { kind: 'bunny-coordinator' },
      });
      Promise.resolve(handle.agent.whenIdle?.())
        .then(async () => {
          const reply = await readLastReply?.(sessionId).catch(() => undefined);
          await notify?.({ id, kind, sessionId, coordinatorSessionId, reply }).catch(() => {});
          runs.delete(id);
        })
        .catch(() => runs.delete(id));
      return { id, sessionId, kind };
    },
  };
}