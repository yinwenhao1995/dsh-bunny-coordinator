/**
 * The host-facing half of delegation: turns a recorded assignment into a real
 * DSH agent session, steers it, stops it, and notes when its round ends.
 * The coordinator itself never runs a task: it only dispatches and judges.
 */

/**
 * The first message a delegated session receives. The space brief, when there
 * is one, is context the task did not have to be told again.
 */
/**
 * 被委派会话收到的第一条消息：任务标题、完整指令、可选的空间简报、完成标准，
 * 以及用户的原话。
 * @param {import('../domain/contracts.js').Assignment} task
 * @param {string} brief 空间简报的 summary，可为空
 * @returns {string}
 */
export function taskPrompt(task, brief) {
  return [
    `# ${task.title}`,
    '',
    task.content,
    '',
    ...(brief ? ['## Space brief', '', brief, ''] : []),
    '## Done when',
    ...task.doneWhen.map((item) => `- ${item}`),
    '',
    `The user's own words: ${task.userWords}`,
  ].join('\n');
}

/**
 * @param {{
 *   agents: { create: (input: { sessionId: string, agentOptions?: unknown }) => Promise<any> },
 *   repo: import('../store/assignment.repo.js').AssignmentRepo,
 *   model?: { provider: string, model: string, reasoningEffort?: string },
 *   readLastReply?: (sessionId: string) => Promise<string | undefined>,
 *   spaces?: Pick<import('../store/space.repo.js').SpaceRepo, 'readBrief'>,
 *   notify?: (task: import('../domain/contracts.js').Assignment, reply: string | undefined) => Promise<void>,
 *   now?: () => number
 * }} deps
 */
/**
 * 创建派发器：start 建会话、发首条消息，并在会话空闲后记录 round-ended 事件、
 * 通知协调者；steer 只能作用于仍然活着的会话；stop 取消会话并释放句柄。
 * @param {{
 *   agents: { create: (input: { sessionId: string, agentOptions?: unknown }) => Promise<any> },
 *   repo: import('../store/assignment.repo.js').AssignmentRepo,
 *   model?: { provider: string, model: string, reasoningEffort?: string },
 *   readLastReply?: (sessionId: string) => Promise<string | undefined>,
 *   spaces?: Pick<import('../store/space.repo.js').SpaceRepo, 'readBrief'>,
 *   notify?: (task: import('../domain/contracts.js').Assignment, reply: string | undefined) => Promise<void>,
 *   now?: () => number
 * }} deps
 * @returns {{ handles: Map<string, any>, start: Function, steer: Function, stop: Function }}
 */
export function createAgentDispatcher(deps) {
  const { agents, repo, model, readLastReply, spaces, notify } = deps;
  const now = deps.now ?? (() => Date.now());
  /** Live handles, so a follow-up reaches the same session. */
  const handles = new Map();

  return {
    handles,

    /** @param {import('../domain/contracts.js').Assignment} task */
    /**
     * 启动任务会话：会话 id 固定为 bunny-task-<任务 id>，同一任务的多轮复用同一个 id。
     * 简报读取失败只当作上下文丢失，不让派发失败；本轮结束事件用 revision 去重。
     * @param {import('../domain/contracts.js').Assignment} task
     * @returns {Promise<{ sessionId: string }>}
     */
    async start(task) {
      const sessionId = `bunny-task-${task.id}`;
      const handle = await agents.create({ sessionId, ...(model ? { agentOptions: model } : {}) });
      handles.set(task.id, handle);
      // A brief that cannot be read is context lost, not a reason to fail the dispatch.
      const brief = spaces
        ? await spaces.readBrief(task.spaceId).then((value) => value.summary).catch(() => '')
        : '';
      await handle.agent.followup({
        content: [{ type: 'text', text: taskPrompt(task, brief) }],
        source: { kind: 'bunny-coordinator' },
      });
      // The round's end is a fact worth keeping even if nobody is watching.
      Promise.resolve(handle.agent.whenIdle?.())
        .then(async () => {
          // The last reply is the task's report; a reader that fails only loses it.
          const reply = await readLastReply?.(sessionId).catch(() => undefined);
          await repo.appendEvent(
            task.id,
            'round-ended',
            { sessionId, ...(reply ? { reply } : {}) },
            // Keyed by the task's revision: a revived task must record a new round.
            `round:${task.id}:${task.revision + 1}`,
            now(),
          );
          // The coordinator asked for this task; a failed notice must not fail the task.
          await notify?.(task, reply).catch(() => {});
        })
        .catch(() => {});
      return { sessionId };
    },

    /**
     * @param {import('../domain/contracts.js').Assignment} task
     * @param {string} content
     */
    /**
     * 把追加内容发给当前活着的会话；句柄不在时抛错，调用方据此把消息保留到下一轮。
     * @param {import('../domain/contracts.js').Assignment} task
     * @param {string} content
     */
    async steer(task, content) {
      const handle = handles.get(task.id);
      if (!handle) throw new Error('the task session is not live; the message is kept for its next round');
      await handle.agent.followup({
        content: [{ type: 'text', text: content }],
        source: { kind: 'bunny-coordinator' },
      });
    },

    /** @param {import('../domain/contracts.js').Assignment} task */
    /**
     * 取消任务会话（以用户主动取消的名义）并丢弃句柄；没有句柄时是 no-op。
     * @param {import('../domain/contracts.js').Assignment} task
     */
    async stop(task) {
      const handle = handles.get(task.id);
      if (handle) await handle.agent.cancel({ kind: 'user' });
      handles.delete(task.id);
    },
  };
}