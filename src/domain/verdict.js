/**
 * A review is a judgment about a task's result, separate from the task's own
 * claim of success. Only a passing review lets the coordinator close a task
 * when the gate is on.
 */

/** @typedef {{ verdict: 'pass' | 'fail', notes: string, atMs: number }} Review */

/**
 * @param {{ verdict: unknown, notes?: unknown, atMs?: unknown }} input
 * @returns {Review}
 */
export function normalizeReview(input) {
  if (input.verdict !== 'pass' && input.verdict !== 'fail') throw new Error("verdict must be 'pass' or 'fail'");
  return {
    verdict: input.verdict,
    notes: typeof input.notes === 'string' ? input.notes.trim() : '',
    atMs: typeof input.atMs === 'number' ? input.atMs : 0,
  };
}

/** Whether this review allows the task to be completed. */
export function reviewAllowsCompletion(review) {
  return review?.verdict === 'pass';
}

/**
 * One line per task for the coordinator: a failed review matters more than a
 * missing one, so it is named as a rework request.
 *
 * @param {Array<{ id: string, review?: Review | null }>} tasks
 */
export function renderReviews(tasks) {
  if (tasks.length === 0) return 'No reviews yet.';
  return tasks
    .map((task) => {
      if (task.review?.verdict === 'pass') return `${task.id}: passed`;
      if (task.review?.verdict === 'fail') return `${task.id}: failed, rework: ${task.review.notes || '(no notes)'}`;
      return `${task.id}: not reviewed`;
    })
    .join('\n');
}