/**
 * A readable export of everything the coordinator keeps. It is a report, not a
 * backup: backups copy the JSON, this renders it for a person.
 */

/**
 * @param {{
 *   spaces: Array<{ id: string, name: string, goal: string, projects: string[], sessions?: string[] }>,
 *   tasks: Array<{ id: string, spaceId: string, title: string, state: string, summary?: string | null, deliverables?: string[] }>,
 *   ledger: Array<{ kind: string, text: string, status: string }>,
 *   memory: Array<{ section: string, text: string }>,
 *   nowMs: number
 * }} input
 */
export function renderWorkspace(input) {
  const lines = ['# Bunny coordinator export', '', `generated: ${new Date(input.nowMs).toISOString()}`, ''];

  lines.push(`## Spaces (${input.spaces.length})`, '');
  if (input.spaces.length === 0) lines.push('_none_', '');
  for (const space of input.spaces) {
    lines.push(`### ${space.name}`, '', `- id: \`${space.id}\``);
    if (space.goal) lines.push(`- goal: ${space.goal}`);
    if (space.projects?.length) lines.push(`- projects: ${space.projects.join(', ')}`);
    if (space.sessions?.length) lines.push(`- sessions: ${space.sessions.length}`);
    lines.push('');
  }

  lines.push(`## Tasks (${input.tasks.length})`, '');
  if (input.tasks.length === 0) lines.push('_none_', '');
  for (const task of input.tasks) {
    lines.push(`- \`${task.id}\` [${task.state}] ${task.title}${task.summary ? ` — ${task.summary}` : ''}`);
    if (task.deliverables?.length) lines.push(...task.deliverables.map((file) => `  - deliverable: ${file}`));
  }
  if (input.tasks.length) lines.push('');

  const activeLedger = input.ledger.filter((entry) => entry.status === 'active');
  lines.push(`## Working state (${activeLedger.length} active)`, '');
  if (activeLedger.length === 0) lines.push('_none_', '');
  for (const entry of activeLedger) lines.push(`- [${entry.kind}] ${entry.text}`);
  if (activeLedger.length) lines.push('');

  lines.push(`## Memory (${input.memory.length})`, '');
  if (input.memory.length === 0) lines.push('_none_', '');
  for (const entry of input.memory) lines.push(`- [${entry.section}] ${entry.text}`);

  return lines.join('\n');
}