/**
 * Incremental delivery: the coordinator should see what changed since it
 * last looked, not the whole board every turn. A baseline is the snapshot
 * delivered last time; the next digest is its diff against now.
 */

/** @typedef {{ state: string, summary: string | null }} TaskFacts */

/**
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
export function renderDigest(diff) {
  const lines = [];
  if (diff.added.length) lines.push('New: ' + diff.added.map((t) => `${t.id} [${t.state}]`).join(', '));
  if (diff.changed.length) lines.push('Changed: ' + diff.changed.map((t) => `${t.id} ${t.from.state} -> ${t.to.state}`).join(', '));
  if (diff.removed.length) lines.push('Removed: ' + diff.removed.join(', '));
  return lines.length ? lines.join('\n') : 'Nothing changed since the last digest.';
}