/**
 * A review is a judgment about a task's result, separate from the task's own
 * claim of success. Only a passing review lets the coordinator close a task
 * when the gate is on.
 */
/**
 * 复核（模块级说明）：复核是对任务结果的独立判断，与任务自己声称成功是两回事。
 * 开启闸门时，只有复核通过才允许把任务标记完成。
 */

/** 一次复核：结论（pass / fail）、说明与时间戳。 */
/** @typedef {{ verdict: 'pass' | 'fail', notes: string, atMs: number }} Review */

/**
 * @param {{ verdict: unknown, notes?: unknown, atMs?: unknown }} input
 * @returns {Review}
 */
/**
 * 校验并规范化复核输入：verdict 只能是 pass 或 fail，notes 去空白，atMs 非数字时记 0。
 * @param {{ verdict: unknown, notes?: unknown, atMs?: unknown }} input
 * @returns {Review}
 * @throws {Error} verdict 不是 pass / fail 时抛出。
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
/**
 * 该复核是否允许任务完成：只有 pass 允许；没有复核也不允许。
 * @param {Review | null | undefined} review
 * @returns {boolean}
 */
export function reviewAllowsCompletion(review) {
  return review?.verdict === 'pass';
}

/**
 * One line per task for the coordinator: a failed review matters more than a
 * missing one, so it is named as a rework request.
 *
 * @param {Array<{ id: string, review?: Review | null }>} tasks
 */
/**
 * 渲染每个任务一行的复核概览：通过、未通过（当作返工请求并带说明）、未复核。
 * @param {Array<{ id: string, review?: Review | null }>} tasks
 * @returns {string} 无任务时返回 'No reviews yet.'。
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