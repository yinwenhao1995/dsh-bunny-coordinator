/**
 * Incremental delivery: the coordinator should see what changed since it
 * last looked, not the whole board every turn. A baseline is the snapshot
 * delivered last time; the next digest is its diff against now.
 */
/**
 * 增量投递（模块级说明）。
 *
 * 协调者每轮只需要看到"上次看过之后变了什么"：先把任务板快照成 id -> 状态与结论，
 * 再做前后两份快照的差集，最后渲染成可读摘要。基线本身按会话保存在
 * store/baseline.repo.js 中。
 */

/** 快照中每个任务保留的事实：状态与结论摘要（没有结论时为 null）。 */
/** @typedef {{ state: string, summary: string | null }} TaskFacts */

/**
 * @param {Array<{ id: string, state: string, summary?: string | null }>} tasks
 * @returns {Record<string, TaskFacts>}
 */
/**
 * 把任务列表压缩成快照：以 id 为键，值只保留 state 与 summary。
 * @param {Array<{ id: string, state: string, summary?: string | null }>} tasks
 * @returns {Record<string, TaskFacts>}
 */
export function snapshotOf(tasks) {
  return Object.fromEntries(tasks.map((task) => [task.id, { state: task.state, summary: task.summary ?? null }]));
}

/**
 * @param {Record<string, TaskFacts>} previous
 * @param {Record<string, TaskFacts>} current
 */
/**
 * 比较前后两份快照，得到三类变化：新增（added）、字段变化（changed）、消失（removed）。
 * 只有 state 或 summary 变化才算 changed；removed 只保留 id。
 * @param {Record<string, TaskFacts>} previous @param {Record<string, TaskFacts>} current
 * @returns {{ added: Array<{ id: string } & TaskFacts>, changed: Array<{ id: string, from: TaskFacts, to: TaskFacts }>, removed: string[] }}
 */
export function diffSnapshots(previous, current) {
  const added = [];
  const changed = [];
  const removed = [];
  for (const [id, facts] of Object.entries(current)) {
    const before = previous[id];
    if (!before) added.push({ id, ...facts });
    else if (before.state !== facts.state || before.summary !== facts.summary) {
      changed.push({ id, from: before, to: facts });
    }
  }
  for (const id of Object.keys(previous)) if (!(id in current)) removed.push(id);
  return { added, changed, removed };
}

/**
 * One readable digest. Empty sections are omitted so an unchanged board
 * renders as one line instead of a wall of headers.
 *
 * @param {{ added: any[], changed: any[], removed: string[] }} diff
 */
/**
 * 渲染成一段可读摘要：空的分段不输出，因此"什么都没变"只有一行，而不是一排标题。
 * @param {{ added: any[], changed: any[], removed: string[] }} diff
 * @returns {string}
 */
export function renderDigest(diff) {
  const lines = [];
  if (diff.added.length) lines.push('New: ' + diff.added.map((t) => `${t.id} [${t.state}]`).join(', '));
  if (diff.changed.length) lines.push('Changed: ' + diff.changed.map((t) => `${t.id} ${t.from.state} -> ${t.to.state}`).join(', '));
  if (diff.removed.length) lines.push('Removed: ' + diff.removed.join(', '));
  return lines.length ? lines.join('\n') : 'Nothing changed since the last digest.';
}