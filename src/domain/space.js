/**
 * 工作线简报的领域层：输入规范化、context.md 的渲染与解析，以及修订号计算。
 *
 * 所属模块：domain（纯逻辑，无副作用）。
 * 简报以 Markdown 保存，goal 段由事项记录镜像，summary 段可手改；revision 是内容哈希，
 * 供乐观并发写入校验（见 store/space.repo.js 的 writeBrief）。
 */
import { nonEmpty } from './contracts.js';

/**
 * A space's brief is the durable, user-facing statement of what the work is.
 * It is stored as Markdown so the user can read and edit it outside DSH.
 */

/**
 * @param {{ name?: unknown, goal?: unknown, projects?: unknown }} input
 * @returns {{ name: string, goal: string, projects: string[] }}
 */
/**
 * 规范化创建工作线的输入：name 去空白且不能为空，goal 去空白，projects 去掉空项并逐个去空白。
 * @param {{ name?: unknown, goal?: unknown, projects?: unknown }} input
 * @returns {{ name: string, goal: string, projects: string[] }}
 * @throws {Error} name 为空时抛出。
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
/**
 * 渲染 context.md：goal 是机器镜像的块，summary 是协调者自己的简报。
 * 末尾写入 revision 与 updatedAt，前者是乐观写入校验的依据。
 * @param {{ goal: string, summary: string, updatedAtMs: number }} input
 * @returns {string}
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
/**
 * 解析 renderBrief 生成的简报。缺失或未知的段落退化为空字符串而不抛错，
 * 因此手改过的简报仍然可读。
 * @param {string} text
 * @returns {{ goal: string, summary: string, revision: string }}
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
/**
 * 确定性的短修订号：对 goal 与 summary 做 FNV-1a 哈希并输出 8 位十六进制。
 * 内容相同则修订号相同，用于发现"读后被改"的并发写入。
 * @param {string} goal @param {string} summary
 * @returns {string}
 */
export function revisionOf(goal, summary) {
  const source = `${goal}\u0000${summary}`;
  let hash = 2166136261;
  for (let i = 0; i < source.length; i += 1) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}