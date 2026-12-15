/** Long-term understanding of the user, kept across spaces and tasks. */
export const MEMORY_SECTIONS = Object.freeze(['user', 'work', 'habits']);

/**
 * @param {{ section?: unknown, text?: unknown }} input
 * @returns {{ section: string, text: string }}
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