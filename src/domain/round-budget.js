/**
 * Turn round budget, following Bunny's rule: parallel calls in one step are
 * one round; dispatching and the coordinator's own writes are free, so the
 * budget pushes work toward delegation instead of punishing it.
 */
/**
 * 回合预算（模块级说明）：同一步里并行发起的多个调用算一个回合；派发任务和
 * 协调者自己的写入不计费，因此预算把工作推向委派而不是惩罚委派。
 * 没有宿主钩子时它只是建议性的，由 bunny_round_step 工具自行上报。
 */

/** Calls that never cost a round and are never blocked. */
/** 永不消耗回合、也永不因预算被拦截的调用。 */
export const FREE_TOOLS = Object.freeze(
  new Set([
    'bunny_assignment_create',
    'bunny_assignment_send',
    'bunny_assignment_summary',
    'bunny_assignment_digest',
    'bunny_space_create',
    'bunny_space_update',
    'bunny_space_context_write',
    'bunny_working_state_add',
    'bunny_working_state_close',
  ]),
);

/** @param {string} name */
/** 判断某个工具名是否属于免费调用。 @param {string} name @returns {boolean} */
export function isFreeTool(name) {
  return FREE_TOOLS.has(name);
}

/**
 * 回合计数器：记录一步用到的工具，返回宿主下一步该做什么（放行 / 提醒 / 拦截）。
 * 实例有状态（rounds、reminded），由 reset 清零。
 */
export class RoundBudget {
  /**
   * @param {{ remindAt?: number, blockAt?: number, enabled?: boolean }} [options]
   */
  /**
   * @param {{ remindAt?: number, blockAt?: number, enabled?: boolean }} [options]
   *   remindAt 默认 3，blockAt 默认 6；enabled 为 false 时只计数、不拦截。
   */
  constructor(options = {}) {
    this.remindAt = options.remindAt ?? 3;
    this.blockAt = options.blockAt ?? 6;
    this.enabled = options.enabled ?? true;
    this.rounds = 0;
    this.reminded = false;
  }

  /**
   * Records one assistant step and returns what the host should do next.
   * A step made only of free calls costs nothing.
   *
   * @param {string[]} toolNames
   * @returns {{ round: number, action: 'none' | 'allow' | 'remind' | 'block', message?: string }}
   */
  /**
   * 记录一步并给出下一步动作。
   *
   * - 空步骤或全部是免费调用：不计数，返回 'none'；
   * - 达到 blockAt 且启用拦截：返回 'block' 并带提示语；
   * - 达到 remindAt 且尚未提醒过：返回 'remind'（每次 reset 后只提醒一次）；
   * - 其余情况返回 'allow'。
   *
   * @param {string[]} toolNames 本步调用的工具名
   * @returns {{ round: number, action: 'none' | 'allow' | 'remind' | 'block', message?: string }}
   */
  recordStep(toolNames) {
    if (toolNames.length === 0 || toolNames.every(isFreeTool)) {
      return { round: this.rounds, action: 'none' };
    }
    this.rounds += 1;
    if (this.enabled && this.rounds >= this.blockAt) {
      return {
        round: this.rounds,
        action: 'block',
        message: `Round ${this.rounds}: the round budget is spent. Delegate the remaining work with bunny_assignment_create, or answer with what you have.`,
      };
    }
    if (this.rounds >= this.remindAt && !this.reminded) {
      this.reminded = true;
      return {
        round: this.rounds,
        action: 'remind',
        message: `Round ${this.rounds}: prefer delegating long work (bunny_assignment_create) over doing it here.`,
      };
    }
    return { round: this.rounds, action: 'allow' };
  }

  /** A new turn or a deliberate fresh start. */
  /** 清零计数与提醒标记：用于新回合或主动重新开始。 */
  reset() {
    this.rounds = 0;
    this.reminded = false;
  }
}