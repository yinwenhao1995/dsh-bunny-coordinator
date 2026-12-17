/**
 * 插件入口与组装。
 *
 * 所属模块：根（package.json 的 exports 指向这里）。
 * 职责：apply 读取配置、创建日志与各仓库/服务，并把工具、命令和提示词段落注册到 DSH 上下文。
 * 副作用：写插件数据目录（日志与 JSON 文档）、按需创建/停止 agent 会话。
 */
import { registerCommands } from './commands/index.js';
import { renderTaskReport } from './domain/report.js';
import { RoundBudget } from './domain/round-budget.js';
import { createLogger } from './logger.js';
import { registerPromptSection } from './prompt/sections.js';
import { BaselineRepo } from './store/baseline.repo.js';
import { LedgerRepo } from './store/ledger.repo.js';
import { MemoryRepo } from './store/memory.repo.js';
import { registerBackupTools } from './tools/backup.tools.js';
import { registerDigestTools } from './tools/digest.tools.js';
import { registerExportTools } from './tools/export.tools.js';
import { registerHelperTools } from './tools/helper.tools.js';
import { registerRoundTools } from './tools/round.tools.js';
import { registerLedgerTools } from './tools/ledger.tools.js';
import { registerMemoryTools } from './tools/memory.tools.js';
import { registerStateTools } from './tools/state.tools.js';
import { AssignmentService } from './service/assignment.service.js';
import { createAgentDispatcher } from './service/dispatcher.service.js';
import { createHelperService } from './service/helper.service.js';
import { AssignmentRepo } from './store/assignment.repo.js';
import { JsonStore } from './store/json-store.js';
import { SpaceRepo } from './store/space.repo.js';
import { registerAssignmentTools } from './tools/assignment.tools.js';
import { registerSpaceTools } from './tools/space.tools.js';

/** 插件名，DSH 用来标识这个插件。 */
export const name = 'bunny-coordinator';
/** 声明依赖的宿主服务：工具、命令、子代理和系统提示；缺少任何一项时插件不会加载。 */
export const inject = ['tools', 'commands', 'agents', 'systemPrompt'];

/**
 * Multi-workline coordination: task spaces, delegated assignments and a
 * slot-aware queue. Dispatched tasks run as their own DSH agents.
 *
 * @param {any} ctx
 * @param {{ dataDir?: string, maxActive?: number }} [config]
 */
/**
 * 组装并激活插件。
 *
 * - dataDir 为空字符串时直接抛错；maxActive 默认 20；
 * - 所有仓库共享同一个 JsonStore，因此写入彼此串行；
 * - 每个注册都包在 ctx.effect 中，插件卸载时自动释放；
 * - dispatcher 在本轮结束时把任务报告回派发它的会话，helper 则回报给发起会话。
 *
 * @param {any} ctx DSH 插件上下文，提供 tools / commands / agents / systemPrompt 与 effect。
 * @param {{ dataDir?: string, maxActive?: number, logLevel?: string, taskModel?: { provider: string, model: string, reasoningEffort?: string }, roundBudget?: boolean, requireVerdict?: boolean, coordinatorSessionId?: string }} [config]
 * @returns {void}
 * @throws {Error} dataDir 为空白时抛出。
 */
export function apply(ctx, config = {}) {
  const dataDir = (config.dataDir ?? '.bunny-coordinator').trim();
  if (!dataDir) throw new Error('dataDir must not be empty');
  const limit = config.maxActive ?? 20;
  const log = createLogger({ dir: dataDir + '/logs', level: config.logLevel ?? 'info' }).child('coordinator');
  const store = new JsonStore(dataDir);
  const spaces = new SpaceRepo(store);
  const repo = new AssignmentRepo(store);
  const ledger = new LedgerRepo(store);
  const baseline = new BaselineRepo(store);
  const memory = new MemoryRepo(store);
  const budget = new RoundBudget({ enabled: config.roundBudget !== false });
  const dispatcher = createAgentDispatcher({
    agents: ctx.agents,
    repo,
    model: config.taskModel,
    spaces,
    // Report the round back to the conversation that dispatched it.
    notify: async (task, reply) => {
      if (typeof ctx.agents.get !== 'function') return;
      const coordinator = await ctx.agents.get(task.assignerSessionId);
      if (!coordinator) return;
      await coordinator.followup({
        content: [{ type: 'text', text: renderTaskReport({ ...task, summary: reply ?? null }) }],
        source: { kind: 'bunny-coordinator' },
      });
    },
  });
  const handles = dispatcher.handles;

  const notifyCoordinator = async (message, sessionId) => {
    if (typeof ctx.agents.get !== 'function') return;
    const target = sessionId ?? config.coordinatorSessionId;
    if (!target) return;
    const agent = await ctx.agents.get(target);
    if (!agent) return;
    await agent.followup({ content: [{ type: 'text', text: message }], source: { kind: 'bunny-coordinator' } });
  };
  const helpers = createHelperService({
    agents: ctx.agents,
    model: config.taskModel,
    notify: async (report) =>
      notifyCoordinator(
        `Helper ${report.kind} ${report.id} finished.\n${report.reply ?? '(no reply)'}`,
        report.coordinatorSessionId,
      ),
  });

  const assignments = new AssignmentService({
    repo,
    spaces,
    dispatcher,
    limit,
    requireVerdict: config.requireVerdict ?? false,
    onChange: (task) => {
      log.debug('task changed', { id: task.id, state: task.state, revision: task.revision });
      if (task.state === 'completed' || task.state === 'canceled' || task.state === 'failed') handles.delete(task.id);
    },
  });

  log.info('bunny-coordinator activated', { dataDir, limit });
  ctx.effect(() => registerSpaceTools(ctx, { spaces, now: () => Date.now() }));
  ctx.effect(() => registerAssignmentTools(ctx, { assignments, repo }));
  ctx.effect(() => registerLedgerTools(ctx, { ledger, now: () => Date.now() }));
  ctx.effect(() => registerDigestTools(ctx, { repo, baseline }));
  ctx.effect(() => registerStateTools(ctx, { spaces, repo }));
  ctx.effect(() => registerMemoryTools(ctx, { memory, now: () => Date.now() }));
  ctx.effect(() => registerExportTools(ctx, { spaces, repo, ledger, memory }));
  ctx.effect(() => registerRoundTools(ctx, { budget }));
  ctx.effect(() => registerHelperTools(ctx, { helpers }));
  ctx.effect(() => registerBackupTools(ctx, { dataDir }));
  ctx.effect(() => registerCommands(ctx, { spaces, repo }));
  // systemPrompt is injected above, so the section always has an owner; the
  // nullish fallback keeps the effect's cleanup a function either way.
  ctx.effect(() => registerPromptSection(ctx) ?? (() => {}));
}
