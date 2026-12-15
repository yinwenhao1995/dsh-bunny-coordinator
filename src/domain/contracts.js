/**
 * Shared domain types and limits for the coordinator.
 * Plain ESM JavaScript with JSDoc types: no build step, no runtime dependency.
 */

/** Executing tasks one user may hold at once (Bunny uses the same number). */
export const DEFAULT_MAX_ACTIVE = 20;

/** Every state an assignment can be in. */
export const ASSIGNMENT_STATES = Object.freeze([
  'queued',
  'running',
  'waiting_approval',
  'waiting_answer',
  'completed',
  'failed',
  'stopped',
  'canceled',
]);

/** States that hold one of the user's concurrency slots. */
export const EXECUTING_STATES = Object.freeze(new Set(['running']));

/** States in which the task waits for the user and holds no slot. */
export const WAITING_STATES = Object.freeze(new Set(['waiting_approval', 'waiting_answer']));

/** States after which the task never runs again. */
export const TERMINAL_STATES = Object.freeze(
  new Set(['completed', 'failed', 'stopped', 'canceled']),
);

/**
 * @typedef {Object} Space
 * @property {string} id
 * @property {string} name
 * @property {string} goal
 * @property {string[]} projects
 * @property {string[]} sessions
 * @property {boolean} archived
 * @property {number} createdAtMs
 * @property {number} updatedAtMs
 */

/**
 * @typedef {Object} Brief
 * @property {string} summary
 * @property {string} revision
 * @property {number} updatedAtMs
 */

/**
 * @typedef {Object} Assignment
 * @property {string} id
 * @property {string} spaceId
 * @property {string} title
 * @property {string} content
 * @property {string[]} doneWhen
 * @property {string} userWords
 * @property {string} assignerSessionId
 * @property {number} depth
 * @property {boolean} reportBack
 * @property {keyof typeof ASSIGNMENT_STATES | string} state
 * @property {number} priority
 * @property {string[]} dependsOn
 * @property {string[]} deliverables
 * @property {{ verdict: string, notes: string, atMs: number } | null} review
 * @property {number} queuedAtMs
 * @property {number | null} startedAtMs
 * @property {number | null} endedAtMs
 * @property {string | null} summary
 * @property {string | null} sessionId
 * @property {number} revision
 */

/** @param {string} value */
export function nonEmpty(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/** Stable, filesystem-safe id from a prefix and a counter. */
export function makeId(prefix, counter, nowMs) {
  return `${prefix}_${nowMs.toString(36)}_${counter.toString(36)}`;
}