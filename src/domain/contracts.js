/**
 * Shared domain types and limits for the coordinator.
 * Plain ESM JavaScript with JSDoc types: no build step, no runtime dependency.
 */
/**
 * 共享领域类型与上限（模块级说明）。
 *
 * 本文件是 coordinator 的类型正本：状态枚举、槽位判定用的集合，以及 Space / Brief /
 * Assignment 三个核心对象的结构。运行时只导出常量与两个小工具函数，其余都是给编辑器
 * 和类型检查用的注释。改状态语义时，这里的集合和 domain/assignment.js 的状态机必须一起改。
 */

/** 单个用户同时执行的任务上限，默认 20（与 Bunny 保持一致）。 */
/** Executing tasks one user may hold at once (Bunny uses the same number). */
export const DEFAULT_MAX_ACTIVE = 20;

/** Every state an assignment can be in. */
/** 任务可能处于的全部状态：排队、执行、等待批准、等待回答，以及四个终态。 */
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
/** 占用并发槽位的状态集合；目前只有 running。 */
export const EXECUTING_STATES = Object.freeze(new Set(['running']));

/** States in which the task waits for the user and holds no slot. */
/** 等待用户的状态（等待批准 / 等待回答）：期间不占槽位，其他人可以继续排队执行。 */
export const WAITING_STATES = Object.freeze(new Set(['waiting_approval', 'waiting_answer']));

/** States after which the task never runs again. */
/** 终态：任务不会自己再运行，只能通过 retry 或 send 显式复活。 */
export const TERMINAL_STATES = Object.freeze(
  new Set(['completed', 'failed', 'stopped', 'canceled']),
);

/**
 * 工作线（Space）：一段长期存在的工作，带目标、关联项目与已链接的会话。
 * archived 为 true 时只是从默认列表隐藏，数据仍保留。
 */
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
 * 工作线简报（Brief）：context.md 的解析结果，summary 可手改，revision 用于乐观并发校验。
 */
/**
 * @typedef {Object} Brief
 * @property {string} summary
 * @property {string} revision
 * @property {number} updatedAtMs
 */

/**
 * 委派任务（Assignment）：一次派发出去的工作及其完整生命周期数据。
 * revision 每次写入递增，事件去重键依赖它；review 为独立复核结论，可为 null。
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
/**
 * 判断值是否为非空字符串（去掉首尾空白后仍有内容）。
 * @param {string} value
 * @returns {boolean}
 */
export function nonEmpty(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/** Stable, filesystem-safe id from a prefix and a counter. */
/**
 * 由前缀、时间戳与计数器生成稳定 id；时间与序号都转成 36 进制，结果可安全用作文件名。
 * @param {string} prefix 例如 'task'、'space'、'entry'
 * @param {number} counter 同一毫秒内的递增序号，保证唯一
 * @param {number} nowMs 毫秒时间戳
 * @returns {string} 形如 task_m3k2_1 的 id
 */
export function makeId(prefix, counter, nowMs) {
  return `${prefix}_${nowMs.toString(36)}_${counter.toString(36)}`;
}