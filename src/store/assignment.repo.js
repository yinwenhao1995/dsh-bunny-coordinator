/**
 * 委派任务及其事件的持久化。
 *
 * 所属模块：store。
 * 职责：在 assignments.json 中维护任务列表与只追加的事件表；计数器是事件表的投影，
 * 因此重启后依然一致；dedupeKey 让重放的写入变成 no-op。
 * 副作用：读写数据目录下的 assignments.json。
 */
import { makeId } from '../domain/contracts.js';

/**
 * Assignments and their append-only event history. The event table is the audit
 * trail; counters are projections of it, so they survive a restart by construction.
 * A dedupe key makes a replayed write a no-op.
 *
 * @typedef {{ items: import('../domain/contracts.js').Assignment[], events: Array<{ seq: number, taskId: string, type: string, payload: Record<string, unknown>, dedupeKey: string | null, createdAtMs: number }>, seq: number, eventSeq: number }} AssignmentDocument
 */

/** 空文档工厂：每次返回新对象，避免默认值被就地修改后污染后续读取。 */
const EMPTY = () => ({ items: [], events: [], seq: 0, eventSeq: 0 });

/**
 * 任务仓库：写操作都经由 JsonStore.update 串行执行，读操作直接读文档。
 * 事件表只追加，任务行通过 update 打补丁并递增 revision。
 */
export class AssignmentRepo {
  /** @param {import('./json-store.js').JsonStore} store */
  constructor(store) {
    this.store = store;
  }

  /** 列出全部任务（原始顺序）。 @returns {Promise<import('../domain/contracts.js').Assignment[]>} */
  async list() {
    return (await this.store.read('assignments', EMPTY())).items;
  }

  /** @param {string} id */
  /** 按 id 取一个任务；不存在时抛错。 @param {string} id @returns {Promise<import('../domain/contracts.js').Assignment>} */
  async get(id) {
    const item = (await this.store.read('assignments', EMPTY())).items.find((row) => row.id === id);
    if (!item) throw new Error(`no such assignment: ${id}`);
    return item;
  }

  /**
   * @param {{ spaceId: string, title: string, content: string, doneWhen: string[], userWords: string, assignerSessionId: string, depth?: number, reportBack?: boolean, priority?: number, dependsOn?: string[] }} input
   * @param {number} nowMs
   */
  /**
   * 新建一个排队中的任务并追加 created 事件；id 由序号与时间戳生成。
   * @param {{ spaceId: string, title: string, content: string, doneWhen: string[], userWords: string, assignerSessionId: string, depth?: number, reportBack?: boolean, priority?: number, dependsOn?: string[] }} input
   * @param {number} nowMs
   * @returns {Promise<import('../domain/contracts.js').Assignment>}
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
  /**
   * 给任务打补丁并递增 revision，同时追加一条含补丁内容的 updated 事件。
   * @param {string} id
   * @param {Partial<import('../domain/contracts.js').Assignment>} patch
   * @param {number} nowMs
   * @returns {Promise<import('../domain/contracts.js').Assignment>}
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
  /**
   * 追加一条事件；若 dedupeKey 已存在则什么都不写（重放安全）。
   * @param {string} taskId @param {string} type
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
  /** 某个任务的全部事件，按写入顺序。 @param {string} taskId */
  async events(taskId) {
    return (await this.store.read('assignments', EMPTY())).events.filter((event) => event.taskId === taskId);
  }
}