/**
 * 工作状态账本的领域层。
 *
 * 所属模块：domain（纯逻辑，不依赖 DSH API，也不做持久化）。
 * 职责：定义条目种类与关闭原因，写入前校验并规范化输入，读取时过滤出仍然有效的条目。
 * 副作用：无；所有函数只做计算或抛错。真正的追加/关闭/替换见 store/ledger.repo.js。
 */
/** Kinds of working-state entry Bunny keeps across spaces. */
/** 条目种类：纠正（correction）、约束（constraint）、开放问题（open_question）、上下文缺口（context_gap）。 */
export const LEDGER_KINDS = Object.freeze(['correction', 'constraint', 'open_question', 'context_gap']);

/** A closed entry keeps its history; nothing is deleted except by a reset. */
/** 关闭条目的原因：完成、已答复、撤回、过期。关闭不删除，条目仍留在历史里。 */
export const LEDGER_CLOSE_REASONS = Object.freeze(['done', 'answered', 'withdrawn', 'expired']);

/**
 * @param {{ kind: string, text: string, scope?: string }} input
 * @returns {{ kind: string, text: string, scope: string }}
 */
/**
 * 校验并规范化一条账本输入。
 *
 * - kind 必须是 LEDGER_KINDS 之一；
 * - text 去掉首尾空白后不能为空；
 * - scope 缺省或只有空白时记为 'global'。
 *
 * @param {{ kind: string, text: string, scope?: string }} input
 * @returns {{ kind: string, text: string, scope: string }}
 * @throws {Error} kind 非法或 text 为空时抛出。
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
/**
 * 只保留 status 为 active 的条目，并按 updatedAtMs 倒序（最新的在前）。
 * 被替换或关闭的条目属于历史，不再作为当前规则。
 *
 * @template {{ status: string, updatedAtMs: number }} T
 * @param {T[]} entries
 * @returns {T[]} 新数组，不修改入参。
 */
export function activeEntries(entries) {
  return entries.filter((entry) => entry.status === 'active').sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}