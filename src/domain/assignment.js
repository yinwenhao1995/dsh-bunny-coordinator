/**
 * 委派任务的纯领域逻辑：槽位判定、队列排序与状态机。
 *
 * 所属模块：domain。被服务层、队列服务和列表面板共用，因此不依赖 DSH API、不做持久化。
 * 副作用：无；assertTransition 在迁移非法时抛错。
 */
import { EXECUTING_STATES, TERMINAL_STATES, WAITING_STATES } from './contracts.js';

/** A task holds a slot only while it executes; waiting for the user does not. */
/** 判断某状态的任务是否占用并发槽位：只有执行中的任务占槽，排队与等待用户都不占。 */
export function holdsSlot(state) {
  return EXECUTING_STATES.has(state);
}

/** Whether a task may start now: queued, and a slot is free. */
/**
 * 判断任务此刻能否启动：必须处于排队状态，且已占用槽位数小于上限。
 * @param {string} state 任务状态
 * @param {number} occupied 已占用槽位数
 * @param {number} limit 并发上限
 * @returns {boolean}
 */
export function canStart(state, occupied, limit) {
  return state === 'queued' && occupied < limit;
}

/**
 * The one queue order: priority first, then arrival, then id for determinism.
 * Listing and starting must agree, or the board lies about what runs next.
 *
 * @param {{ priority?: number, queuedAtMs: number, id: string }} a
 * @param {{ priority?: number, queuedAtMs: number, id: string }} b
 */
/**
 * 统一的排队顺序：先比优先级（大的在前），再比入队时间（早的在前），最后按 id 字典序兜底。
 * 列表展示与实际启动必须用同一顺序，否则面板上的"下一个"会和真正启动的任务不一致。
 *
 * @param {{ priority?: number, queuedAtMs: number, id: string }} a
 * @param {{ priority?: number, queuedAtMs: number, id: string }} b
 * @returns {number} 负数表示 a 排在 b 前面。
 */
export function compareQueueOrder(a, b) {
  return (b.priority ?? 0) - (a.priority ?? 0) || a.queuedAtMs - b.queuedAtMs || a.id.localeCompare(b.id);
}

/**
 * 选出下一个应启动的排队任务：先排除依赖仍未结束的任务（即使它排得更早），
 * 再按 compareQueueOrder 取第一个。
 *
 * @param {Array<{ id: string, state: string, queuedAtMs: number, priority?: number, dependsOn?: string[] }>} assignments
 * @returns {object | undefined} 没有可启动任务时为 undefined。
 */
export function nextQueued(assignments) {
  // A task whose dependency is still open waits, even if it is the oldest.
  const open = new Set(
    assignments.filter((item) => !TERMINAL_STATES.has(item.state)).map((item) => item.id),
  );
  return assignments
    .filter((item) => item.state === 'queued')
    .filter((item) => !(item.dependsOn ?? []).some((id) => open.has(id)))
    .sort(compareQueueOrder)[0];
}

/** Occupied slots: executing tasks only. */
/**
 * 已占用的并发槽位数：只数执行中的任务（见 holdsSlot）。
 * @param {Array<{ state: string }>} assignments
 * @returns {number}
 */
export function occupiedCount(assignments) {
  return assignments.filter((item) => holdsSlot(item.state)).length;
}

/**
 * The only legal transitions. Anything else is a bug or a stale write.
 * @param {string} from
 * @param {string} to
 */
/**
 * 状态机中唯一合法的迁移集合，其余组合视为 bug 或过期写入。
 *
 * - 同一状态视为合法（幂等）；
 * - 终态不能再迁移；
 * - 进入 queued / running：只能来自 queued 或等待态；
 * - 进入等待态：只能从 running 来；
 * - 进入终态：总是允许，具体语义由调用方决定。
 *
 * @param {string} from @param {string} to
 * @returns {boolean}
 */
export function canTransition(from, to) {
  if (from === to) return true;
  if (TERMINAL_STATES.has(from)) return false;
  // A task that waited for the user goes back to the queue, not straight to running.
  if (to === 'queued') return from === 'queued' || WAITING_STATES.has(from);
  if (to === 'running') return from === 'queued' || WAITING_STATES.has(from);
  if (WAITING_STATES.has(to)) return from === 'running';
  if (TERMINAL_STATES.has(to)) return true;
  return false;
}

/** @param {string} from @param {string} to */
/**
 * canTransition 的断言版本：非法迁移直接抛错，避免把任务写进不一致的状态。
 * @param {string} from @param {string} to
 * @throws {Error} 迁移非法时抛出，消息包含 from -> to。
 */
export function assertTransition(from, to) {
  if (!canTransition(from, to)) throw new Error(`illegal assignment transition: ${from} -> ${to}`);
}