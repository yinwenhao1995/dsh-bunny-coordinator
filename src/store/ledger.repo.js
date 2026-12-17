/**
 * 工作状态账本及其事件的持久化。
 *
 * 所属模块：store。
 * 职责：在 ledger.json 中维护条目与只追加的事件表。条目从不删除：关闭或替换只是改
 * status，因此记录一直可追溯；operationId 让重放的写入变成 no-op。
 * 副作用：读写数据目录下的 ledger.json。
 */
import { makeId } from '../domain/contracts.js';
import { LEDGER_CLOSE_REASONS, normalizeEntry } from '../domain/ledger.js';

/**
 * The working-state ledger and its append-only event history. Rows are never
 * deleted: closing or superseding changes a status, so the record survives.
 * An operation id makes a replayed write a no-op.
 *
 * @typedef {{ items: any[], events: Array<{ seq: number, entryId: string, action: string, actor: string, operationId: string | null, createdAtMs: number }>, seq: number, eventSeq: number }} LedgerDocument
 */

/** 空文档工厂：每次返回新对象，避免默认值被就地修改后污染后续读取。 */
const EMPTY = () => ({ items: [], events: [], seq: 0, eventSeq: 0 });

/**
 * 账本仓库：add 追加、supersede 用新条目替换旧条目、close 关闭条目，
 * 三者都在 JsonStore.update 的锁内完成，避免并发写入丢失。
 */
export class LedgerRepo {
  /** @param {import('./json-store.js').JsonStore} store */
  constructor(store) {
    this.store = store;
  }

  /** 列出全部条目（含已关闭与已替换的历史）。 @returns {Promise<any[]>} */
  async list() {
    return (await this.store.read('ledger', EMPTY())).items;
  }

  /**
   * @param {{ kind: string, text: string, scope?: string, sourceSessionId?: string }} input
   * @param {number} nowMs
   * @param {string} [operationId]
   */
  /**
   * 追加一条账本条目。operationId 已出现过时不重复写入，并返回当初写入的那条。
   * @param {{ kind: string, text: string, scope?: string, sourceSessionId?: string }} input
   * @param {number} nowMs
   * @param {string} [operationId]
   * @returns {Promise<object | undefined>}
   */
  add(input, nowMs, operationId) {
    const normalized = normalizeEntry(input);
    return this.store
      .update('ledger', EMPTY(), (doc) => {
        if (operationId && doc.events.some((event) => event.operationId === operationId)) return undefined;
        const entry = {
          id: makeId('entry', doc.seq + 1, nowMs),
          ...normalized,
          status: 'active',
          replaces: null,
          closeReason: null,
          sourceSessionId: input.sourceSessionId ?? null,
          createdAtMs: nowMs,
          updatedAtMs: nowMs,
          closedAtMs: null,
        };
        doc.items.push(entry);
        doc.seq += 1;
        doc.eventSeq += 1;
        doc.events.push({ seq: doc.eventSeq, entryId: entry.id, action: 'add', actor: 'front', operationId: operationId ?? null, createdAtMs: nowMs });
        return doc;
      })
      .then((doc) => {
        // A replayed operation returns the entry it originally wrote, not the newest row.
        const event = operationId
          ? doc.events.find((candidate) => candidate.operationId === operationId)
          : doc.events.at(-1);
        return doc.items.find((item) => item.id === event?.entryId);
      });
  }

  /**
   * Replaces an entry with a newer one: the old row becomes superseded, never gone.
   * @param {string} id
   * @param {{ kind: string, text: string, scope?: string }} input
   * @param {number} nowMs
   */
  /**
   * 用新条目替换旧条目：旧行标记为 superseded 并保留，新行的 replaces 指向它。
   * @param {string} id @param {{ kind: string, text: string, scope?: string }} input @param {number} nowMs
   * @throws {Error} 条目不存在或已不活跃时抛出。
   */
  supersede(id, input, nowMs) {
    const normalized = normalizeEntry(input);
    return this.store.update('ledger', EMPTY(), (doc) => {
      const old = doc.items.find((item) => item.id === id);
      if (!old) throw new Error(`no such entry: ${id}`);
      if (old.status !== 'active') throw new Error(`entry ${id} is ${old.status}`);
      old.status = 'superseded';
      old.updatedAtMs = nowMs;
      doc.seq += 1;
      const entry = {
        id: makeId('entry', doc.seq, nowMs),
        ...normalized,
        status: 'active',
        replaces: id,
        closeReason: null,
        sourceSessionId: old.sourceSessionId,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        closedAtMs: null,
      };
      doc.items.push(entry);
      doc.eventSeq += 1;
      doc.events.push({ seq: doc.eventSeq, entryId: id, action: 'supersede', actor: 'front', operationId: null, createdAtMs: nowMs });
      return doc;
    });
  }

  /**
   * @param {string} id
   * @param {{ reason: string, note?: string }} input
   * @param {number} nowMs
   */
  /**
   * 关闭一条活跃条目，记录原因、备注与时间；行仍保留在文档中。
   * @param {string} id @param {{ reason: string, note?: string }} input @param {number} nowMs
   * @throws {Error} reason 非法、条目不存在或已不活跃时抛出。
   */
  close(id, input, nowMs) {
    return this.store.update('ledger', EMPTY(), (doc) => {
      if (!LEDGER_CLOSE_REASONS.includes(input.reason)) {
        throw new Error(`reason must be one of ${LEDGER_CLOSE_REASONS.join(', ')}`);
      }
      const entry = doc.items.find((item) => item.id === id);
      if (!entry) throw new Error(`no such entry: ${id}`);
      if (entry.status !== 'active') throw new Error(`entry ${id} is ${entry.status}`);
      entry.status = 'done';
      entry.closeReason = input.reason;
      entry.closeNote = input.note ?? null;
      entry.closedAtMs = nowMs;
      entry.updatedAtMs = nowMs;
      doc.eventSeq += 1;
      doc.events.push({ seq: doc.eventSeq, entryId: id, action: 'close', actor: 'front', operationId: null, createdAtMs: nowMs });
      return doc;
    });
  }
}