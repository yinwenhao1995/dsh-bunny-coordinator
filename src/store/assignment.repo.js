import { makeId } from '../domain/contracts.js';

/**
 * Assignments and their append-only event history. The event table is the audit
 * trail; counters are projections of it, so they survive a restart by construction.
 * A dedupe key makes a replayed write a no-op.
 *
 * @typedef {{ items: import('../domain/contracts.js').Assignment[], events: Array<{ seq: number, taskId: string, type: string, payload: Record<string, unknown>, dedupeKey: string | null, createdAtMs: number }>, seq: number, eventSeq: number }} AssignmentDocument
 */

const EMPTY = () => ({ items: [], events: [], seq: 0, eventSeq: 0 });

export class AssignmentRepo {
  /** @param {import('./json-store.js').JsonStore} store */
  constructor(store) {
    this.store = store;
  }

  async list() {
    return (await this.store.read('assignments', EMPTY())).items;
  }

  /** @param {string} id */
  async get(id) {
    const item = (await this.store.read('assignments', EMPTY())).items.find((row) => row.id === id);
    if (!item) throw new Error(`no such assignment: ${id}`);
    return item;
  }

  /**
   * @param {{ spaceId: string, title: string, content: string, doneWhen: string[], userWords: string, assignerSessionId: string, depth?: number, reportBack?: boolean, priority?: number, dependsOn?: string[] }} input
   * @param {number} nowMs
   */
  create(input, nowMs) {
    return this.store.update('assignments', EMPTY(), (doc) => {
      const id = makeId('task', doc.seq + 1, nowMs);
      /** @type {import('../domain/contracts.js').Assignment} */
      const assignment = {
        id,
        spaceId: input.spaceId,
        title: input.title,
        content: input.content,
        doneWhen: input.doneWhen,
        userWords: input.userWords,
        assignerSessionId: input.assignerSessionId,
        depth: input.depth ?? 1,
        reportBack: input.reportBack ?? true,
        state: 'queued',
        priority: input.priority ?? 0,
        dependsOn: input.dependsOn ?? [],
        deliverables: [],
        queuedAtMs: nowMs,
        startedAtMs: null,
        endedAtMs: null,
        summary: null,
        sessionId: null,
        revision: 0,
      };
      doc.items.push(assignment);
      doc.seq += 1;
      doc.eventSeq += 1;
      doc.events.push({
        seq: doc.eventSeq,
        taskId: id,
        type: 'created',
        payload: { spaceId: input.spaceId, title: input.title },
        dedupeKey: null,
        createdAtMs: nowMs,
      });
      return doc;
    }).then((doc) => doc.items[doc.items.length - 1]);
  }

  /**
   * @param {string} id
   * @param {Partial<import('../domain/contracts.js').Assignment>} patch
   * @param {number} nowMs
   */
  update(id, patch, nowMs) {
    return this.store.update('assignments', EMPTY(), (doc) => {
      const item = doc.items.find((row) => row.id === id);
      if (!item) throw new Error(`no such assignment: ${id}`);
      Object.assign(item, patch, { revision: item.revision + 1 });
      doc.eventSeq += 1;
      doc.events.push({
        seq: doc.eventSeq,
        taskId: id,
        type: 'updated',
        payload: { ...patch, at: nowMs },
        dedupeKey: null,
        createdAtMs: nowMs,
      });
      return doc;
    }).then((doc) => doc.items.find((row) => row.id === id));
  }

  /**
   * Appends one event unless its dedupe key was already written.
   * @param {string} taskId
   * @param {string} type
   * @param {Record<string, unknown>} payload
   * @param {string | null} dedupeKey
   * @param {number} nowMs
   */
  appendEvent(taskId, type, payload, dedupeKey, nowMs) {
    return this.store.update('assignments', EMPTY(), (doc) => {
      if (dedupeKey && doc.events.some((event) => event.dedupeKey === dedupeKey)) return undefined;
      doc.eventSeq += 1;
      doc.events.push({ seq: doc.eventSeq, taskId, type, payload, dedupeKey, createdAtMs: nowMs });
      return doc;
    });
  }

  /** @param {string} taskId */
  async events(taskId) {
    return (await this.store.read('assignments', EMPTY())).events.filter((event) => event.taskId === taskId);
  }
}