/**
 * 入队与准入的纯策略。
 *
 * 所属模块：service（不依赖运行时，可单测）。
 * 职责：统计全空间已用槽位、判断队列是否已满、给出下一个启动的任务与排队位置。
 * 副作用：无；只读任务列表。
 */
import { compareQueueOrder, nextQueued, occupiedCount } from '../domain/assignment.js';

/**
 * User-wide admission: how many slots are in use across every space, and
 * which queued task starts next when one frees up. Pure over a task list so
 * the policy can be tested without a runtime.
 */
/**
 * 用户级准入控制：一个用户在所有工作线之间共享同一个并发上限。
 */
export class QueueService {
  /** @param {number} limit */
  /**
   * @param {number} limit 并发上限，必须是正整数；0 或小数会让所有任务永远停住，因此直接拒绝。
   */
  constructor(limit) {
    // A zero or fractional limit would silently park every task forever.
    if (!Number.isInteger(limit) || limit < 1) {
      throw new Error(`concurrency limit must be a positive integer, got ${limit}`);
    }
    this.limit = limit;
  }

  /** @param {Array<{ state: string }>} tasks */
  /** 当前占用的槽位数（只数执行中的任务）。 @param {Array<{ state: string }>} tasks @returns {number} */
  occupied(tasks) {
    return occupiedCount(tasks);
  }

  /** @param {Array<{ state: string }>} tasks */
  /** 队列是否已满：占用数达到上限。 @param {Array<{ state: string }>} tasks @returns {boolean} */
  isFull(tasks) {
    return this.occupied(tasks) >= this.limit;
  }

  /** 1-based place of `id` in the real queue order; without it, the place a new task would take. */
  /**
   * 任务在真实排队顺序中的位置（从 1 起）；不传 id 时返回新任务将占据的位置。
   * @param {Array<{ id: string, state: string }>} tasks @param {string} [id] @returns {number}
   */
  position(tasks, id) {
    const ordered = tasks.filter((task) => task.state === 'queued').sort(compareQueueOrder);
    const index = id ? ordered.findIndex((task) => task.id === id) : -1;
    return index >= 0 ? index + 1 : ordered.length + 1;
  }

  /** The next task to start, or undefined when the queue is full. */
  /** 下一个应启动的任务；队列已满时返回 undefined。 @param {Array<{ state: string }>} tasks */
  next(tasks) {
    return this.isFull(tasks) ? undefined : nextQueued(tasks);
  }
}