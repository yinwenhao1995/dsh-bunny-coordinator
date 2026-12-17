/**
 * 工作线工具集。
 *
 * 所属模块：tools。
 * 职责：注册 bunny_space_list / create / update / archive / link_session 以及
 * bunny_space_context_read / write；context_write 用 revision 做乐观并发，
 * 冲突时把当前简报原样返回。
 * 副作用：除 list / context_read 外都会写 spaces.json。
 */
/**
 * Space tools: the coordinator's own work items.
 * Every registration is owned by the caller's effect, so an unload removes it.
 *
 * @param {{ tools: { register: (tool: unknown) => (() => void) | void } }} ctx
 * @param {{ spaces: import('../store/space.repo.js').SpaceRepo, now: () => number }} deps
 */
/**
 * 注册全部工作线工具。每个注册都由调用方的 effect 托管，卸载时自动移除。
 * @param {{ tools: { register: (tool: unknown) => (() => void) | void } }} ctx
 * @param {{ spaces: import('../store/space.repo.js').SpaceRepo, now: () => number }} deps
 * @returns {() => void}
 */
export function registerSpaceTools(ctx, deps) {
  const { spaces, now } = deps;
  const disposers = [];

  const text = () => ({
    schema: { type: 'string' },
    render: (_args, value) => [{ type: 'text', text: value }],
  });

  disposers.push(
    ctx.tools.register(
      ({
        name: 'bunny_space_list',
        description: 'List the task spaces (worklines) with their goal and projects. Archived spaces are hidden unless asked for.',
        parameters: {
          include_archived: { type: 'boolean', description: 'Also list archived spaces.' },
        },
        output: text(),
        async execute(args) {
          const items = (await spaces.list()).filter((item) => args?.include_archived || !item.archived);
          if (items.length === 0) return 'No task spaces yet.';
          return items
            .map((item) => `${item.id}  ${item.name}${item.goal ? `  — ${item.goal}` : ''}`)
            .join('\n');
        },
      }),
    ),
  );

  disposers.push(
    ctx.tools.register(
      ({
        name: 'bunny_space_create',
        description: 'Create a task space: a long-lived body of work with a goal and a brief.',
        parameters: {
          name: { type: 'string', required: true, description: 'Short name of the work.' },
          goal: { type: 'string', description: 'What this work is meant to accomplish.' },
          projects: {
            type: 'array',
            items: { type: 'string' },
            description: 'Directories or project names this work touches.',
          },
        },
        output: text(),
        async execute(args) {
          const space = await spaces.create(args, now());
          return `Created ${space.id} (${space.name}).`;
        },
      }),
    ),
  );

  disposers.push(
    ctx.tools.register(
      ({
        name: 'bunny_space_update',
        description: 'Change a task space name, goal or projects. The brief keeps its summary.',
        parameters: {
          space_id: { type: 'string', required: true },
          name: { type: 'string' },
          goal: { type: 'string' },
          projects: { type: 'array', items: { type: 'string' } },
        },
        output: text(),
        async execute(args) {
          const space = await spaces.update(args.space_id, args, now());
          return `Updated ${space.id} (${space.name}).`;
        },
      }),
    ),
  );

  disposers.push(
    ctx.tools.register(
      ({
        name: 'bunny_space_archive',
        description: 'Archive or restore a space. Archiving only hides it; nothing is deleted.',
        parameters: {
          space_id: { type: 'string', required: true },
          archived: { type: 'boolean', description: 'Defaults to true.' },
        },
        output: text(),
        async execute(args) {
          const archived = args.archived !== false;
          const space = await spaces.setArchived(args.space_id, archived, now());
          return `${space.id} ${archived ? 'archived' : 'restored'}.`;
        },
      }),
    ),
  );

  disposers.push(
    ctx.tools.register(
      ({
        name: 'bunny_space_link_session',
        description: 'Record that a session belongs to a space (for example the task session a space dispatched).',
        parameters: {
          space_id: { type: 'string', required: true },
          session_id: { type: 'string', required: true },
        },
        output: text(),
        async execute(args) {
          const space = await spaces.linkSession(args.space_id, args.session_id, now());
          return `${space.id} now has ${space.sessions.length} linked session(s).`;
        },
      }),
    ),
  );

  disposers.push(
    ctx.tools.register(
      ({
        name: 'bunny_space_context_read',
        description: 'Read a task space brief (context.md) and its revision.',
        parameters: { space_id: { type: 'string', required: true } },
        output: text(),
        async execute(args) {
          const brief = await spaces.readBrief(args.space_id);
          return brief.text;
        },
      }),
    ),
  );

  disposers.push(
    ctx.tools.register(
      ({
        name: 'bunny_space_context_write',
        description:
          'Write the summary of a task space brief. Pass the revision from the latest read; a stale revision is refused and the current brief is returned.',
        parameters: {
          space_id: { type: 'string', required: true },
          summary: { type: 'string', required: true, description: 'The new summary section.' },
          revision: { type: 'string', required: true, description: 'Revision returned by the last read.' },
        },
        output: text(),
        async execute(args) {
          try {
            const written = await spaces.writeBrief(args.space_id, args, now());
            return `Brief written (revision ${written.revision}).`;
          } catch (error) {
            if (error?.message === 'SPACE_CONTEXT_CONFLICT') {
              return `SPACE_CONTEXT_CONFLICT: the brief changed. Current content:\n${error.current?.text ?? ''}`;
            }
            throw error;
          }
        },
      }),
    ),
  );

  return () => {
    for (const dispose of disposers.reverse()) if (typeof dispose === 'function') dispose();
  };
}