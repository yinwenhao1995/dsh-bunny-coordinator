import { makeId } from '../domain/contracts.js';
import { normalizeSpaceInput, parseBrief, renderBrief, revisionOf } from '../domain/space.js';

/**
 * Spaces and their briefs. One document keeps both so a create is atomic.
 *
 * @typedef {{ items: import('../domain/contracts.js').Space[], briefs: Record<string, { text: string }>, seq: number }} SpaceDocument
 */

const EMPTY = () => ({ items: [], briefs: {}, seq: 0 });

export class SpaceRepo {
  /** @param {import('./json-store.js').JsonStore} store */
  constructor(store) {
    this.store = store;
  }

  /** @returns {Promise<import('../domain/contracts.js').Space[]>} */
  async list() {
    const doc = await this.store.read('spaces', EMPTY());
    return doc.items;
  }

  /** @param {string} id */
  async get(id) {
    const doc = await this.store.read('spaces', EMPTY());
    const space = doc.items.find((item) => item.id === id);
    if (!space) throw new Error(`no such space: ${id}`);
    return space;
  }

  /**
   * @param {{ name: unknown, goal?: unknown, projects?: unknown }} input
   * @param {number} nowMs
   */
  create(input, nowMs) {
    const normalized = normalizeSpaceInput(input);
    return this.store.update('spaces', EMPTY(), (doc) => {
      const id = makeId('space', doc.seq + 1, nowMs);
      const space = {
        id,
        name: normalized.name,
        goal: normalized.goal,
        projects: normalized.projects,
        sessions: [],
        archived: false,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
      };
      doc.items.push(space);
      doc.briefs[id] = {
        text: renderBrief({ goal: space.goal, summary: '', updatedAtMs: nowMs }),
      };
      doc.seq += 1;
      return doc;
    }).then((doc) => doc.items[doc.items.length - 1]);
  }

  /**
   * @param {string} id
   * @param {{ name?: unknown, goal?: unknown, projects?: unknown }} input
   * @param {number} nowMs
   */
  update(id, input, nowMs) {
    return this.store.update('spaces', EMPTY(), (doc) => {
      const space = doc.items.find((item) => item.id === id);
      if (!space) throw new Error(`no such space: ${id}`);
      const normalized = normalizeSpaceInput({
        name: input.name ?? space.name,
        goal: input.goal ?? space.goal,
        projects: input.projects ?? space.projects,
      });
      Object.assign(space, normalized, { updatedAtMs: nowMs });
      const current = parseBrief(doc.briefs[id]?.text ?? '');
      doc.briefs[id] = {
        text: renderBrief({ goal: space.goal, summary: current.summary, updatedAtMs: nowMs }),
      };
      return doc;
    }).then((doc) => doc.items.find((item) => item.id === id));
  }

  /**
   * Records that a session belongs to this space. Linking twice is a no-op.
   * @param {string} id
   * @param {string} sessionId
   * @param {number} nowMs
   */
  linkSession(id, sessionId, nowMs) {
    if (!sessionId?.trim()) throw new Error('session id must not be empty');
    return this.store.update('spaces', EMPTY(), (doc) => {
      const space = doc.items.find((item) => item.id === id);
      if (!space) throw new Error(`no such space: ${id}`);
      space.sessions ??= [];
      if (!space.sessions.includes(sessionId)) {
        space.sessions.push(sessionId);
        space.updatedAtMs = nowMs;
        return doc;
      }
      return undefined;
    }).then((doc) => doc.items.find((item) => item.id === id));
  }

  /**
   * Hides a space from the default list without deleting its work.
   * @param {string} id
   * @param {boolean} archived
   * @param {number} nowMs
   */
  setArchived(id, archived, nowMs) {
    return this.store.update('spaces', EMPTY(), (doc) => {
      const space = doc.items.find((item) => item.id === id);
      if (!space) throw new Error(`no such space: ${id}`);
      if ((space.archived ?? false) === archived) return undefined;
      space.archived = archived;
      space.updatedAtMs = nowMs;
      return doc;
    }).then((doc) => doc.items.find((item) => item.id === id));
  }

  /** @param {string} id */
  async readBrief(id) {
    const doc = await this.store.read('spaces', EMPTY());
    if (!doc.items.some((item) => item.id === id)) throw new Error(`no such space: ${id}`);
    const text = doc.briefs[id]?.text ?? '';
    return { text, ...parseBrief(text) };
  }

  /**
   * Optimistic write: a stale revision is refused together with the current brief.
   * @param {string} id
   * @param {{ revision: string, summary: string }} input
   * @param {number} nowMs
   */
  writeBrief(id, input, nowMs) {
    return this.store.update('spaces', EMPTY(), (doc) => {
      const space = doc.items.find((item) => item.id === id);
      if (!space) throw new Error(`no such space: ${id}`);
      const current = parseBrief(doc.briefs[id]?.text ?? '');
      if (!input.revision) throw new Error('revision is required; read the brief first');
      if (input.revision !== current.revision) {
        const error = new Error('SPACE_CONTEXT_CONFLICT');
        Object.assign(error, { current: { ...current, text: doc.briefs[id]?.text ?? '' } });
        throw error;
      }
      const text = renderBrief({ goal: space.goal, summary: input.summary, updatedAtMs: nowMs });
      doc.briefs[id] = { text };
      space.updatedAtMs = nowMs;
      return doc;
    }).then((doc) => {
      const text = doc.briefs[id].text;
      const goal = doc.items.find((i) => i.id === id)?.goal ?? '';
      return { text, revision: revisionOf(goal, parseBrief(text).summary) };
    });
  }
}