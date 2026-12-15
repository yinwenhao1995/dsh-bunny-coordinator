/**
 * Lightweight helper agents: a read-only investigation or a verification of a
 * claim, run in their own session and reported back. Unlike an assignment they
 * produce no deliverable and hold no queue slot.
 */

/** The instruction each helper kind starts with. */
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