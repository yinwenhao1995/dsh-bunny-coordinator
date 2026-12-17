/**
 * 人类使用的斜杠命令。
 *
 * 所属模块：commands。
 * 职责：注册 /space（列出工作线或查看某条的简报）与 /tasks（列出任务或查看某条的事件与回传）。
 * 这些命令直接运行在 agent 上，不会变成模型消息，因此是查看协调者状态最便宜的方式。
 * 副作用：只读；返回一个逆序释放所有注册的函数。
 */
import { compareQueueOrder } from '../domain/assignment.js';

/**
 * Human slash commands. They run against the agent without becoming a model
 * message, so they are the cheap way to inspect the coordinator's state.
 *
 * @param {{ commands: { register: (definition: unknown) => (() => void) | void } }} ctx
 * @param {{ spaces: import('../store/space.repo.js').SpaceRepo, repo: import('../store/assignment.repo.js').AssignmentRepo }} deps
 */
/**
 * 注册 /space 与 /tasks 两个命令。
 * @param {{ commands: { register: (definition: unknown) => (() => void) | void } }} ctx
 * @param {{ spaces: import('../store/space.repo.js').SpaceRepo, repo: import('../store/assignment.repo.js').AssignmentRepo }} deps
 * @returns {() => void} 逆序释放所有命令注册。
 */
export function registerCommands(ctx, deps) {
  const { spaces, repo } = deps;
  const disposers = [];

  disposers.push(
    ctx.commands.register({
      name: 'space',
      description: 'List task spaces, or show one space and its brief',
      input: { hint: '[space id]' },
      handler: async ({ rawInput }) => {
        const query = (rawInput ?? '').trim();
        try {
          if (!query) {
            const items = await spaces.list();
            return {
              kind: 'success',
              text: items.length
                ? items
                    .map(
                      (item) =>
                        `${item.id}  ${item.name}${item.archived ? '  (archived)' : ''}${item.goal ? `  ${item.goal}` : ''}`,
                    )
                    .join('\n')
                : 'No task spaces yet.',
            };
          }
          const space = await spaces.get(query);
          const brief = await spaces.readBrief(query);
          const sessions = space.sessions?.length ?? 0;
          return { kind: 'success', text: `${space.name} (${space.id}) · ${sessions} session(s)\n\n${brief.text}` };
        } catch (error) {
          return { kind: 'error', text: String(error?.message ?? error) };
        }
      },
    }),
  );

  disposers.push(
    ctx.commands.register({
      name: 'tasks',
      description: 'List delegated tasks, or show one task with its events and reported reply',
      input: { hint: '[assignment id]' },
      handler: async ({ rawInput }) => {
        const query = (rawInput ?? '').trim();
        if (query) {
          try {
            const task = await repo.get(query);
            const events = await repo.events(query);
            const lines = [
              `${task.id} [${task.state}] ${task.title}`,
              task.summary ? `conclusion: ${task.summary}` : 'conclusion: (none yet)',
            ];
            for (const event of events) {
              const reply = event.payload?.reply;
              lines.push(`- ${event.type}${typeof reply === 'string' ? `: ${reply}` : ''}`);
            }
            return { kind: 'success', text: lines.join('\n') };
          } catch (error) {
            return { kind: 'error', text: String(error?.message ?? error) };
          }
        }
        const items = await repo.list();
        if (items.length === 0) return { kind: 'success', text: 'No assignments yet.' };
        const running = items.filter((item) => item.state === 'running').length;
        const queued = items.filter((item) => item.state === 'queued').length;
        return {
          kind: 'success',
          text: [`running ${running}, queued ${queued}, total ${items.length}`]
            .concat(items.slice().sort(compareQueueOrder).map((item) => `${item.id} [${item.state}] ${item.title}`))
            .join('\n'),
        };
      },
    }),
  );

  return () => {
    for (const dispose of disposers.reverse()) if (typeof dispose === 'function') dispose();
  };
}