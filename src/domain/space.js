import { nonEmpty } from './contracts.js';

/**
 * A space's brief is the durable, user-facing statement of what the work is.
 * It is stored as Markdown so the user can read and edit it outside DSH.
 */

/**
 * @param {{ name?: unknown, goal?: unknown, projects?: unknown }} input
 * @returns {{ name: string, goal: string, projects: string[] }}
 */
export function normalizeSpaceInput(input) {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!nonEmpty(name)) throw new Error('space name must not be empty');
  const goal = typeof input.goal === 'string' ? input.goal.trim() : '';
  const projects = Array.isArray(input.projects)
    ? input.projects.filter((item) => nonEmpty(item)).map((item) => item.trim())
    : [];
  return { name, goal, projects };
}

/**
 * Renders context.md: the goal is a machine-mirrored block, the summary is the
 * coordinator's own evolving brief. The revision is what optimistic writes check.
 *
 * @param {{ goal: string, summary: string, updatedAtMs: number }} input
 */
export function renderBrief(input) {
  const revision = revisionOf(input.goal, input.summary);
  return [
    '# 事项简报',
    '',
    '<!-- 由 bunny-coordinator 维护;summary 可手改,goal 以事项记录为准 -->',
    '',
    '<goal>',
    input.goal,
    '</goal>',
    '',
    '<summary>',
    input.summary,
    '</summary>',
    '',
    `revision: ${revision}`,
    `updatedAt: ${new Date(input.updatedAtMs).toISOString()}`,
    ''
  ].join('\n');
}

/**
 * Parses a brief written by renderBrief. Unknown or missing sections degrade to
 * empty strings instead of throwing: a hand-edited brief stays readable.
 *
 * @param {string} text
 */
export function parseBrief(text) {
  const goal = section(text, 'goal');
  const summary = section(text, 'summary');
  const revision = /^revision:\s*(\S+)\s*$/m.exec(text)?.[1] ?? '';
  return { goal, summary, revision };
}

/** @param {string} text @param {string} tag */
function section(text, tag) {
  const match = new RegExp(`<${tag}>\\n?([\\s\\S]*?)</${tag}>`).exec(text);
  return match ? match[1].trim() : '';
}

/** Deterministic, short revision token for optimistic concurrency. */
export function revisionOf(goal, summary) {
  const source = `${goal}\u0000${summary}`;
  let hash = 2166136261;
  for (let i = 0; i < source.length; i += 1) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}