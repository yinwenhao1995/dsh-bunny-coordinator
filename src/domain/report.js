/**
 * What the coordinator reads: one board line per task and one report per
 * finished round. Pure text so the shape is reviewable and testable.
 */

/**
 * Compact board for the coordinator's context: counts first, then one line
 * per task. Waiting tasks are called out because they ask something of the user.
 *
 * @param {Array<{ id: string, title: string, state: string }>} tasks
 */
export function renderBoard(tasks) {
  if (tasks.length === 0) return 'Task board: empty.';
  const count = (state) => tasks.filter((task) => task.state === state).length;
  const waiting = tasks.filter((task) => task.state === 'waiting_approval' || task.state === 'waiting_answer');
  const header =
    `Task board: ${tasks.length} total · running ${count('running')} · queued ${count('queued')} · completed ${count('completed')}` +
    (waiting.length ? ` · waiting for the user ${waiting.length}` : '');
  const lines = tasks
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((task) => `- ${task.id} [${task.state}] ${task.title}`);
  return [header, ...lines].join('\n');
}

/**
 * A task's report as the coordinator should read it. A completed task without
 * a conclusion is called out rather than presented as finished.
 *
 * @param {{ id: string, title: string, state: string, summary?: string | null, doneWhen?: string[] }} task
 */
export function renderTaskReport(task) {
  const lines = [
    `# Task report: ${task.title}`,
    `id: ${task.id}`,
    `state: ${task.state}`,
    `conclusion: ${task.summary ?? '(none yet)'}`,
  ];
  if (task.doneWhen?.length) {
    lines.push('done when:', ...task.doneWhen.map((item) => `- ${item}`));
  }
  if (task.state === 'completed' && !task.summary) {
    lines.push('warning: completed without a conclusion; verify before reporting it as finished.');
  }
  if (task.state === 'waiting_approval' || task.state === 'waiting_answer') {
    lines.push('note: this task waits for the user; do not answer on their behalf.');
  }
  return lines.join('\n');
}

/**
 * The one-line handoff a finished round leaves in the board.
 *
 * @param {{ id: string, state: string, summary?: string | null }} task
 */
export function renderHandoff(task) {
  const tail = task.summary ? `: ${task.summary}` : '';
  return `${task.id} ${task.state}${tail}`;
}