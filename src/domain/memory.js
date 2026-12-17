/**
 * 记忆（memory）的领域层。
 *
 * 所属模块：domain（纯逻辑）。
 * 职责：定义记忆分区、规范化输入、把条目渲染成 Markdown。
 * 记忆保存的是跨空间、跨任务的长期事实；持久化与去重见 store/memory.repo.js。
 */
/** Long-term understanding of the user, kept across spaces and tasks. */
/** 记忆分区：关于用户本人（user）、其工作（work）、其习惯（habits）。 */
export const MEMORY_SECTIONS = Object.freeze(['user', 'work', 'habits']);

/**
 * @param {{ section?: unknown, text?: unknown }} input
 * @returns {{ section: string, text: string }}
 */
/**
 * 规范化一条记忆输入：分区不在白名单内时退回 'user'，文本去空白且不能为空。
 *
 * @param {{ section?: unknown, text?: unknown }} input
 * @returns {{ section: string, text: string }}
 * @throws {Error} 文本为空时抛出。
 */
export function normalizeMemory(input) {
  const section = MEMORY_SECTIONS.includes(input.section) ? input.section : 'user';
  const text = typeof input.text === 'string' ? input.text.trim() : '';
  if (!text) throw new Error('memory text must not be empty');
  return { section, text };
}

/**
 * Markdown for the user to read and for a prompt to include. Empty sections are
 * omitted; entries keep their insertion order.
 *
 * @param {Array<{ section: string, text: string }>} entries
 */
/**
 * 把记忆渲染成 Markdown：按分区分组，空分区不输出，条目保持插入顺序。
 * 同一段文本既供用户阅读，也可直接放进提示词。
 *
 * @param {Array<{ section: string, text: string }>} entries
 * @returns {string} 无条目时返回 'No memory yet.'。
 */
export function renderMemory(entries) {
  if (entries.length === 0) return 'No memory yet.';
  const grouped = new Map();
  for (const entry of entries) {
    if (!grouped.has(entry.section)) grouped.set(entry.section, []);
    grouped.get(entry.section).push(entry.text);
  }
  return [...grouped.entries()]
    .map(([section, texts]) => [`## ${section}`, ...texts.map((text) => `- ${text}`)].join('\n'))
    .join('\n\n');
}