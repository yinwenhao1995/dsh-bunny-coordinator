/**
 * Turn round budget, following Bunny's rule: parallel calls in one step are
 * one round; dispatching and the coordinator's own writes are free, so the
 * budget pushes work toward delegation instead of punishing it.
 */

/** Calls that never cost a round and are never blocked. */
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
export function isFreeTool(name) {
  return FREE_TOOLS.has(name);
}

export class RoundBudget {
  /**
   * @param {{ remindAt?: number, blockAt?: number, enabled?: boolean }} [options]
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
  reset() {
    this.rounds = 0;
    this.reminded = false;
  }
}