/**
 * What each conversation was last told about the task board, so the next
 * digest can send only the difference. Cleared per session when a full
 * snapshot is delivered again.
 */
export class BaselineRepo {
  /** @param {import('./json-store.js').JsonStore} store */
  constructor(store) {
    this.store = store;
  }

  /** @param {string} sessionId */
  async get(sessionId) {
    const doc = await this.store.read('delivery-baseline', {});
    return doc[sessionId] ?? {};
  }

  /**
   * @param {string} sessionId
   * @param {Record<string, unknown>} snapshot
   */
  set(sessionId, snapshot) {
    return this.store.update('delivery-baseline', {}, (doc) => {
      doc[sessionId] = snapshot;
      return doc;
    });
  }

  /** @param {string} sessionId */
  clear(sessionId) {
    return this.store.update('delivery-baseline', {}, (doc) => {
      delete doc[sessionId];
      return doc;
    });
  }
}