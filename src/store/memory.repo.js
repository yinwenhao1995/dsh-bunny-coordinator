import { makeId } from '../domain/contracts.js';
import { normalizeMemory } from '../domain/memory.js';

/**
 * Durable memory entries. Adding the same text to the same section twice keeps
 * one row: memory is a statement of the user, not a transcript.
 */
export class MemoryRepo {
  /** @param {import('./json-store.js').JsonStore} store */
  constructor(store) {
    this.store = store;
  }

  async list() {
    return (await this.store.read('memory', { items: [], seq: 0 })).items;
  }

  /**
   * @param {{ section?: unknown, text?: unknown, sourceSessionId?: string }} input
   * @param {number} nowMs
   */
  add(input, nowMs) {
    const normalized = normalizeMemory(input);
    return this.store.update('memory', { items: [], seq: 0 }, (doc) => {
      const existing = doc.items.find(
        (item) => item.section === normalized.section && item.text === normalized.text,
      );
      if (existing) return undefined;
      doc.seq += 1;
      doc.items.push({
        id: makeId('mem', doc.seq, nowMs),
        ...normalized,
        sourceSessionId: input.sourceSessionId ?? null,
        createdAtMs: nowMs,
      });
      return doc;
    }).then((doc) =>
      doc.items.find((item) => item.section === normalized.section && item.text === normalized.text),
    );
  }

  /** Goes through the same lock as `add`, so a concurrent add is never lost. */
  clear() {
    return this.store.update('memory', { items: [], seq: 0 }, (doc) => {
      doc.items = [];
      doc.seq = 0;
      return doc;
    });
  }
}