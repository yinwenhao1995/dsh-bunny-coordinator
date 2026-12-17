/**
 * What the coordinator reads: one board line per task and one report per
 * finished round. Pure text so the shape is reviewable and testable.
 */
/**
 * 报告渲染（模块级说明）：协调者读到的文本都在这里生成，包括任务板、单个任务
 * 的报告和一轮结束时留下的一行交接。全部是纯文本纯函数，便于审阅和测试。
 */

/**
 * Compact board for the coordinator's context: counts first, then one line
 * per task. Waiting tasks are called out because they ask something of the user.
 *
 * @param {Array<{ id: string, title: string, state: string }>} tasks
 */
/**
 * 渲染紧凑的任务板：先给计数（总数、执行、排队、完成，有等待用户的任务时单独点名），
 * 再按 id 排序逐行列出。等待任务被点名，是因为它们在等用户做什么。
 * @param {Array<{ id: string, title: string, state: string }>} tasks
 * @returns {string} 无任务时返回 'Task board: empty.'。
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
/**
 * 渲染单个任务的报告。已完成但没有结论、或正在等待用户时会显式给出警示行，
 * 而不是把任务当成已完成来呈现。
 * @param {{ id: string, title: string, state: string, summary?: string | null, doneWhen?: string[] }} task
 * @returns {string}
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
/**
 * 渲染一轮结束时留在任务板上的一行交接：id、状态，以及可选的结论。
 * @param {{ id: string, state: string, summary?: string | null }} task
 * @returns {string}
 */
export function renderHandoff(task) {
  const tail = task.summary ? `: ${task.summary}` : '';
  return `${task.id} ${task.state}${tail}`;
}