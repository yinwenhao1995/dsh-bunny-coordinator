import { compareQueueOrder, nextQueued, occupiedCount } from '../domain/assignment.js';

/**
 * User-wide admission: how many slots are in use across every space, and
 * which queued task starts next when one frees up. Pure over a task list so
 * the policy can be tested without a runtime.
 */
export class QueueService {
  /** @param {number} limit */
  constructor(limit) {
    // A zero or fractional limit would silently park every task forever.
    if (!Number.isInteger(limit) || limit < 1) {
      throw new Error(`concurrency limit must be a positive integer, got ${limit}`);
    }
    this.limit = limit;
  }

  /** @param {Array<{ state: string }>} tasks */
  occupied(tasks) {
    return occupiedCount(tasks);
  }

  /** @param {Array<{ state: string }>} tasks */
  isFull(tasks) {
    return this.occupied(tasks) >= this.limit;
  }

  /** 1-based place of `id` in the real queue order; without it, the place a new task would take. */
  position(tasks, id) {
    const ordered = tasks.filter((task) => task.state === 'queued').sort(compareQueueOrder);
    const index = id ? ordered.findIndex((task) => task.id === id) : -1;
    return index >= 0 ? index + 1 : ordered.length + 1;
  }

  /** The next task to start, or undefined when the queue is full. */
  next(tasks) {
    return this.isFull(tasks) ? undefined : nextQueued(tasks);
  }
}