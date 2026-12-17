/**
 * 记忆条目的持久化。
 *
 * 所属模块：store。
 * 职责：在 JSON 文档中追加、列出与清空长期记忆；同一分区内相同文本只保留一条，
 * 因为记忆是用户的陈述，不是流水账。
 * 副作用：读写数据目录下的 memory.json。
 */
import { makeId } from '../domain/contracts.js';
import { normalizeMemory } from '../domain/memory.js';

/**
 * Durable memory entries. Adding the same text to the same section twice keeps
 * one row: memory is a statement of the user, not a transcript.
 */
/**
 * 记忆仓库：add 在锁内去重后追加，list 保持写入顺序，clear 在同一把锁里清空。
 */
export class MemoryRepo {
  /** @param {import('./json-store.js').JsonStore} store */
  constructor(store) {
    this.store = store;
  }

  /** 列出全部记忆条目，保持写入顺序（不做去重与排序）。 @returns {Promise<Array<{ id: string, section: string, text: string }>>} */
  async list() {
    return (await this.store.read('memory', { items: [], seq: 0 })).items;
  }

  /**
   * @param {{ section?: unknown, text?: unknown, sourceSessionId?: string }} input
   * @param {number} nowMs
   */
  /**
   * 追加一条记忆：先规范化，再在锁内查重（同分区同文本视为同一条），
   * 已存在时不写入而是返回已有条目。
   * @param {{ section?: unknown, text?: unknown, sourceSessionId?: string }} input
   * @param {number} nowMs
   * @returns {Promise<{ id: string, section: string, text: string }>}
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
  /** 清空全部记忆并重置序号；与 add 共用同一把锁，因此并发的 add 不会被吞掉。 */
  clear() {
    return this.store.update('memory', { items: [], seq: 0 }, (doc) => {
      doc.items = [];
      doc.seq = 0;
      return doc;
    });
  }
}