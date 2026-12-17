/**
 * 委派任务工具集（模型可调用）。
 *
 * 所属模块：tools。
 * 职责：把 AssignmentService 与任务仓库暴露成 bunny_assignment_* 工具：创建、追加、
 * 汇总、取消、停止、重试、复核、等待、恢复，以及事件与列表查询。
 * 副作用：除 events / list 外都会写数据，并可能启动或停止会话。
 */
import { compareQueueOrder } from '../domain/assignment.js';

/**
 * Assignment tools: delegated work and its queue.
 *
 * @param {{ tools: { register: (tool: unknown) => (() => void) | void } }} ctx
 * @param {{ assignments: import('../service/assignment.service.js').AssignmentService, repo: import('../store/assignment.repo.js').AssignmentRepo }} deps
 */
/**
 * 注册全部任务工具。每个工具都声明文本输出；返回的 disposer 在插件卸载时逐个释放。
 * @param {{ tools: { register: (tool: unknown) => (() => void) | void } }} ctx
 * @param {{ assignments: import('../service/assignment.service.js').AssignmentService, repo: import('../store/assignment.repo.js').AssignmentRepo }} deps
 * @returns {() => void}
 */
export function registerAssignmentTools(ctx, deps) {
  const { assignments, repo } = deps;
  const disposers = [];

  const text = () => ({
    schema: { type: 'string' },
    render: (_args, value) => [{ type: 'text', text: value }],
  });

  const line = (task) =>
    `${task.id}  [${task.state}]  ${task.title}${task.sessionId ? `  session=${task.sessionId}` : ''}`;

  disposers.push(
    ctx.tools.register(
      ({
        name: 'bunny_assignment_create',
        description:
          'Dispatch a task in a space: it runs in its own session, may queue behind other tasks, and reports back with a summary. Returns the task id, its state and its queue position.',
        parameters: {
          space_id: { type: 'string', required: true, description: 'Space the work belongs to.' },
          title: { type: 'string', required: true, description: 'Short, stable label for the work.' },
          content: { type: 'string', required: true, description: 'Complete instructions: what to do, why, and where the materials are.' },
          done_when: {
            type: 'array',
            items: { type: 'string' },
            required: true,
            description: 'Checkable completion criteria.',
          },
          user_words: { type: 'string', required: true, description: "The user's own words that led to this task." },
          priority: { type: 'number', description: 'Higher starts first among queued tasks; default 0.' },
          depends_on: {
            type: 'array',
            items: { type: 'string' },
            description: 'Assignment ids that must finish before this one starts.',
          },
        },
        output: text(),
        async execute(args, exec) {
          const result = await assignments.create({
            spaceId: args.space_id,
            title: args.title,
            content: args.content,
            doneWhen: args.done_when,
            userWords: args.user_words,
            priority: args.priority,
            dependsOn: args.depends_on,
            assignerSessionId: exec?.agent?.session?.id ?? exec?.agent?.id ?? 'unknown',
          });
          return [
            line(result.task),
            result.position ? `queued at position ${result.position}` : 'running now',
          ].join('\n');
        },
      }),
    ),
  );

  disposers.push(
    ctx.tools.register(
      ({
        name: 'bunny_assignment_send',
        description:
          'Send follow-up work to an existing task: a running task is steered in its current turn, a finished one starts again. Set next_turn to queue it instead.',
        parameters: {
          assignment_id: { type: 'string', required: true },
          content: { type: 'string', required: true },
          next_turn: { type: 'boolean', description: 'Queue behind the current turn.' },
        },
        output: text(),
        async execute(args) {
          const task = await assignments.send(args.assignment_id, args.content, {
            nextTurn: args.next_turn === true,
          });
          return line(task);
        },
      }),
    ),
  );

  disposers.push(
    ctx.tools.register(
      ({
        name: 'bunny_assignment_summary',
        description:
          'Record a verified conclusion for a task after checking it against its completion criteria. It marks the task complete and frees its slot.',
        parameters: {
          assignment_id: { type: 'string', required: true },
          summary: { type: 'string', required: true, description: 'What was verified and what the result is.' },
          deliverables: {
            type: 'array',
            items: { type: 'string' },
            description: 'Files or links the user should open.',
          },
        },
        output: text(),
        async execute(args) {
          const task = await assignments.summary(args.assignment_id, args.summary, args.deliverables);
          return line(task);
        },
      }),
    ),
  );

  disposers.push(
    ctx.tools.register(
      ({
        name: 'bunny_assignment_cancel',
        description: 'Cancel a task permanently, interrupting it if it runs. It cannot resume.',
        parameters: { assignment_id: { type: 'string', required: true } },
        output: text(),
        async execute(args) {
          return line(await assignments.cancel(args.assignment_id));
        },
      }),
    ),
  );

  disposers.push(
    ctx.tools.register(
      ({
        name: 'bunny_assignment_stop',
        description: 'Stop the current turn of a task; it stays open as stopped.',
        parameters: { assignment_id: { type: 'string', required: true } },
        output: text(),
        async execute(args) {
          return line(await assignments.stop(args.assignment_id));
        },
      }),
    ),
  );

  disposers.push(
    ctx.tools.register(
      ({
        name: 'bunny_assignment_retry',
        description: 'Requeue a failed or stopped task. A canceled or completed task cannot be retried.',
        parameters: { assignment_id: { type: 'string', required: true } },
        output: text(),
        async execute(args) {
          return line(await assignments.retry(args.assignment_id));
        },
      }),
    ),
  );

  disposers.push(
    ctx.tools.register(
      ({
        name: 'bunny_assignment_review',
        description:
          'Record an independent review of a task result: pass or fail with notes. A failed review is a rework request. When the gate is on, only a passing review allows completion.',
        parameters: {
          assignment_id: { type: 'string', required: true },
          verdict: { type: 'string', required: true, enum: ['pass', 'fail'] },
          notes: { type: 'string', description: 'What was checked and what remains wrong.' },
        },
        output: text(),
        async execute(args) {
          const task = await assignments.review(args.assignment_id, args.verdict, args.notes);
          return `${task.id} reviewed: ${task.review?.verdict}${task.review?.notes ? ` (${task.review.notes})` : ''}`;
        },
      }),
    ),
  );

  disposers.push(
    ctx.tools.register(
      ({
        name: 'bunny_assignment_wait',
        description:
          'Mark a running task as waiting for the user (approval or answer). It stops holding a concurrency slot.',
        parameters: {
          assignment_id: { type: 'string', required: true },
          state: { type: 'string', required: true, enum: ['waiting_approval', 'waiting_answer'] },
        },
        output: text(),
        async execute(args) {
          return line(await assignments.wait(args.assignment_id, args.state));
        },
      }),
    ),
  );

  disposers.push(
    ctx.tools.register(
      ({
        name: 'bunny_assignment_resume',
        description: 'Put a waiting task back in the queue; it starts when a slot is free.',
        parameters: { assignment_id: { type: 'string', required: true } },
        output: text(),
        async execute(args) {
          return line(await assignments.resume(args.assignment_id));
        },
      }),
    ),
  );

  disposers.push(
    ctx.tools.register(
      ({
        name: 'bunny_assignment_events',
        description: 'Read one task with its full event history, including the replies it reported back.',
        parameters: { assignment_id: { type: 'string', required: true } },
        output: text(),
        async execute(args) {
          const task = await repo.get(args.assignment_id);
          const events = await repo.events(args.assignment_id);
          const lines = [
            `${task.id} [${task.state}] ${task.title}`,
            task.summary ? `conclusion: ${task.summary}` : 'conclusion: (none yet)',
          ];
          for (const event of events) {
            const reply = event.payload?.reply;
            lines.push(`- #${event.seq} ${event.type}${typeof reply === 'string' ? `: ${reply}` : ''}`);
          }
          return lines.join('\n');
        },
      }),
    ),
  );

  disposers.push(
    ctx.tools.register(
      ({
        name: 'bunny_assignment_list',
        description: 'List assignments with their state, in queue order. Filter by space when one workline is in question.',
        parameters: {
          space_id: { type: 'string', description: 'Only tasks in this space.' },
          state: { type: 'string', description: 'Only tasks in this state, e.g. running or queued.' },
        },
        output: text(),
        async execute(args) {
          const items = (await repo.list()).filter(
            (item) =>
              (!args?.space_id || item.spaceId === args.space_id) && (!args?.state || item.state === args.state),
          );
          if (items.length === 0) return 'No assignments yet.';
          return items
            .slice()
            .sort(compareQueueOrder)
            .map(line)
            .join('\n');
        },
      }),
    ),
  );

  return () => {
    for (const dispose of disposers.reverse()) if (typeof dispose === 'function') dispose();
  };
}