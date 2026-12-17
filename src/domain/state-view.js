/**
 * The compact state block the coordinator reads each turn: what spaces exist,
 * how the task board looks, and which tasks wait for the user. Kept short on
 * purpose: it is re-sent whenever anything in it changes.
 */

/**
 * 状态块（模块级说明）：协调者每轮读到的紧凑状态，包含有哪些工作线、任务板概况、
 * 哪些任务在等用户。故意保持简短，因为它一有变化就会整体重发。
 */
import { TERMINAL_STATES } from './contracts.js';

/**
 * @param {{ spaces: Array<{ id: string, name: string }>, tasks: Array<{ id: string, spaceId: string, state: string, title: string }> }} input
 */
/**
 * 渲染 <coordinator-state> 块：工作线列表（含每条工作线的未终结任务数）与任务计数，
 * 然后每个任务一行。终态任务不计入 open。
 * @param {{ spaces: Array<{ id: string, name: string }>, tasks: Array<{ id: string, spaceId: string, state: string, title: string }> }} input
 * @returns {string}
 */
export function renderStateView(input) {
  const { spaces, tasks } = input;
  const count = (state) => tasks.filter((task) => task.state === state).length;
  const openIn = (spaceId) =>
    tasks.filter((task) => task.spaceId === spaceId && !TERMINAL_STATES.has(task.state)).length;

  const lines = ['<coordinator-state>'];
  lines.push(`spaces: ${spaces.length}`);
  for (const space of spaces) lines.push(`- ${space.id} ${space.name} (${openIn(space.id)} open)`);
  lines.push(
    `tasks: ${tasks.length} total · running ${count('running')} · queued ${count('queued')} · waiting ${count('waiting_approval') + count('waiting_answer')} · completed ${count('completed')}`,
  );
  for (const task of tasks) lines.push(`- ${task.id} [${task.state}] ${task.title}`);
  lines.push('</coordinator-state>');
  return lines.join('\n');
}