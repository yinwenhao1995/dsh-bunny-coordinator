/**
 * 导出工具。
 *
 * 所属模块：tools。
 * 职责：注册 bunny_export：把工作线、任务、工作状态与记忆渲染成一份 Markdown；
 * 传 file_path 时落盘，否则直接返回文本。
 * 副作用：传 file_path 时创建目录并写文件。
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

import { renderWorkspace } from '../domain/export.js';

/**
 * One call that renders the coordinator's whole state as Markdown.
 * @param {{ tools: { register: (tool: unknown) => (() => void) | void } }} ctx
 * @param {{ spaces: import('../store/space.repo.js').SpaceRepo, repo: import('../store/assignment.repo.js').AssignmentRepo, ledger: import('../store/ledger.repo.js').LedgerRepo, memory: import('../store/memory.repo.js').MemoryRepo }} deps
 */
/**
 * 注册 bunny_export。
 * @param {{ tools: { register: (tool: unknown) => (() => void) | void } }} ctx
 * @param {{ spaces: import('../store/space.repo.js').SpaceRepo, repo: import('../store/assignment.repo.js').AssignmentRepo, ledger: import('../store/ledger.repo.js').LedgerRepo, memory: import('../store/memory.repo.js').MemoryRepo }} deps
 * @returns {() => void}
 */
export function registerExportTools(ctx, deps) {
  const disposers = [];
  disposers.push(
    ctx.tools.register({
      name: 'bunny_export',
      description:
        'Render spaces, tasks, working state and memory as one Markdown document. Pass file_path to save it instead of returning it.',
      parameters: {
        file_path: { type: 'string', description: 'Where to save the Markdown; omitted returns it.' },
      },
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: value }],
      },
      async execute(args) {
        const text = renderWorkspace({
          spaces: await deps.spaces.list(),
          tasks: await deps.repo.list(),
          ledger: await deps.ledger.list(),
          memory: await deps.memory.list(),
          nowMs: Date.now(),
        });
        if (!args?.file_path) return text;
        await mkdir(dirname(args.file_path), { recursive: true });
        await writeFile(args.file_path, text, 'utf8');
        return `Saved the export to ${args.file_path}`;
      },
    }),
  );
  return () => {
    for (const dispose of disposers.reverse()) if (typeof dispose === 'function') dispose();
  };
}