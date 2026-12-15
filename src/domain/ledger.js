/** Kinds of working-state entry Bunny keeps across spaces. */
export const LEDGER_KINDS = Object.freeze(['correction', 'constraint', 'open_question', 'context_gap']);

/** A closed entry keeps its history; nothing is deleted except by a reset. */
export const LEDGER_CLOSE_REASONS = Object.freeze(['done', 'answered', 'withdrawn', 'expired']);

/**
 * @param {{ kind: string, text: string, scope?: string }} input
 * @returns {{ kind: string, text: string, scope: string }}
 */
export function normalizeEntry(input) {
  if (!LEDGER_KINDS.includes(input.kind)) throw new Error(`kind must be one of ${LEDGER_KINDS.join(', ')}`);
  const text = typeof input.text === 'string' ? input.text.trim() : '';
  if (!text) throw new Error('text must not be empty');
  const scope = typeof input.scope === 'string' && input.scope.trim() ? input.scope.trim() : 'global';
  return { kind: input.kind, text, scope };
}

/**
 * Active entries, newest first. A superseded or closed entry is history, not a rule.
 * @template {{ status: string, updatedAtMs: number }} T
 * @param {T[]} entries
 */
export function activeEntries(entries) {
  return entries.filter((entry) => entry.status === 'active').sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}