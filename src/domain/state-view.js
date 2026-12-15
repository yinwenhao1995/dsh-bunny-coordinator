/**
 * The compact state block the coordinator reads each turn: what spaces exist,
 * how the task board looks, and which tasks wait for the user. Kept short on
 * purpose: it is re-sent whenever anything in it changes.
 */

import { TERMINAL_STATES } from './contracts.js';

/**
 * @param {{ spaces: Array<{ id: string, name: string }>, tasks: Array<{ id: string, spaceId: string, state: string, title: string }> }} input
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