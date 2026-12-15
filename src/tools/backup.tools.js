import { createBackup, listBackups, restoreBackup } from '../store/backup.service.js';
import { inspectDataDir, renderHealth } from '../store/health.service.js';

/**
 * Backup tools: snapshot the coordinator's data and put it back on request.
 * @param {{ tools: { register: (tool: unknown) => (() => void) | void } }} ctx
 * @param {{ dataDir: string }} deps
 */
export function registerBackupTools(ctx, deps) {
  const disposers = [];
  disposers.push(
    ctx.tools.register({
      name: 'bunny_backup',
      description:
        'Create, list or restore a backup of the coordinator data (spaces, assignments, ledger). Restoring overwrites current data, so only do it when the user asks.',
      parameters: {
        action: { type: 'string', required: true, enum: ['create', 'list', 'restore'] },
        id: { type: 'string', description: 'Backup id, for restore.' },
      },
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: value }],
      },
      async execute(args) {
        if (args.action === 'create') return `Created backup ${await createBackup(deps.dataDir)}`;
        if (args.action === 'list') {
          const ids = await listBackups(deps.dataDir);
          return ids.length ? ids.join('\n') : 'No backups yet.';
        }
        if (!args.id) throw new Error('id is required for restore');
        // Overwriting live data is irreversible: keep the current state first.
        const safety = await createBackup(deps.dataDir);
        const count = await restoreBackup(deps.dataDir, args.id);
        return `Restored ${count} entries from ${args.id}. Previous state saved as ${safety}.`;
      },
    }),
  );
  disposers.push(
    ctx.tools.register({
      name: 'bunny_health',
      description: 'Check the plugin data directory: which JSON documents parse and how many entries they hold.',
      parameters: {},
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: value }],
      },
      async execute() {
        return renderHealth(await inspectDataDir(deps.dataDir));
      },
    }),
  );

  return () => {
    for (const dispose of disposers.reverse()) if (typeof dispose === 'function') dispose();
  };
}