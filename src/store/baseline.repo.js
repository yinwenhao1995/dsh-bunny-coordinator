/**
 * What each conversation was last told about the task board, so the next
 * digest can send only the difference. Cleared per session when a full
 * snapshot is delivered again.
 */
/**
 * 投递基线的持久化（模块级说明）：按会话 id 保存"上次投递过的任务板快照"，
 * 下一次摘要只发差异；重新投递完整快照时清掉该会话的基线。
 * 数据落在数据目录的 delivery-baseline.json。
 */
export class BaselineRepo {
  /** @param {import('./json-store.js').JsonStore} store */
  constructor(store) {
    this.store = store;
  }

  /** @param {string} sessionId */
  /**
   * 读某个会话的基线快照；没有记录时返回空对象（等价于从未投递过）。
   * @param {string} sessionId
   * @returns {Promise<Record<string, unknown>>}
   */
  async get(sessionId) {
    const doc = await this.store.read('delivery-baseline', {});
    return doc[sessionId] ?? {};
  }

  /**
   * @param {string} sessionId
   * @param {Record<string, unknown>} snapshot
   */
  /**
   * 覆盖某会话的基线。走 update 锁，避免与并发的摘要调用互相覆盖。
   * @param {string} sessionId @param {Record<string, unknown>} snapshot
   */
  set(sessionId, snapshot) {
    return this.store.update('delivery-baseline', {}, (doc) => {
      doc[sessionId] = snapshot;
      return doc;
    });
  }

  /** @param {string} sessionId */
  /**
   * 删除某会话的基线，下次会重新投递完整快照。
   * @param {string} sessionId
   */
  clear(sessionId) {
    return this.store.update('delivery-baseline', {}, (doc) => {
      delete doc[sessionId];
      return doc;
    });
  }
}