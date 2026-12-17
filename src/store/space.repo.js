/**
 * 工作线及其简报的持久化。
 *
 * 所属模块：store。
 * 职责：spaces.json 同时保存工作线列表与各自的简报文本，使创建工作线是一次原子写入；
 * 简报写入采用乐观并发（revision 不匹配则拒绝并带出当前内容）。
 * 副作用：读写数据目录下的 spaces.json。
 */
import { makeId } from '../domain/contracts.js';
import { normalizeSpaceInput, parseBrief, renderBrief, revisionOf } from '../domain/space.js';

/**
 * Spaces and their briefs. One document keeps both so a create is atomic.
 *
 * @typedef {{ items: import('../domain/contracts.js').Space[], briefs: Record<string, { text: string }>, seq: number }} SpaceDocument
 */

/** 空文档工厂：每次返回新对象，避免默认值被就地修改后污染后续读取。 */
const EMPTY = () => ({ items: [], briefs: {}, seq: 0 });

/**
 * 工作线仓库：create/update 维护列表并把 goal 同步进简报；linkSession 幂等；
 * setArchived 只改可见性；readBrief/writeBrief 负责简报的读取与乐观写入。
 */
export class SpaceRepo {
  /** @param {import('./json-store.js').JsonStore} store */
  constructor(store) {
    this.store = store;
  }

  /** @returns {Promise<import('../domain/contracts.js').Space[]>} */
  /** 列出全部工作线（默认包含已归档的）。 @returns {Promise<import('../domain/contracts.js').Space[]>} */
  async list() {
    const doc = await this.store.read('spaces', EMPTY());
    return doc.items;
  }

  /** @param {string} id */
  /** 按 id 取工作线；不存在时抛错。 @param {string} id */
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
  /**
   * 新建工作线，并同时写入一份初始简报（goal 已镜像，summary 为空）。
   * @param {{ name: unknown, goal?: unknown, projects?: unknown }} input
   * @param {number} nowMs
   * @returns {Promise<import('../domain/contracts.js').Space>}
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
  /**
   * 更新工作线的名称、目标或项目；未提供的字段沿用旧值。简报保留原 summary，
   * 只把 goal 重新镜像进去。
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
  /**
   * 记录某个会话属于该工作线；重复链接是 no-op（不刷新 updatedAtMs）。
   * @param {string} id @param {string} sessionId @param {number} nowMs
   * @throws {Error} 会话 id 为空或工作线不存在时抛出。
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
  /**
   * 归档或恢复工作线：只改可见性，不删除任何工作。状态未变化时不写文档。
   * @param {string} id @param {boolean} archived @param {number} nowMs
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
  /**
   * 读工作线简报：返回原文以及解析出的 goal / summary / revision。
   * @param {string} id
   * @returns {Promise<{ text: string, goal: string, summary: string, revision: string }>}
   * @throws {Error} 工作线不存在时抛出。
   */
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
  /**
   * 乐观写入简报 summary：revision 必须与当前一致，否则抛出带 current 的
   * SPACE_CONTEXT_CONFLICT，让调用方把最新内容交还给用户。
   * @param {string} id @param {{ revision: string, summary: string }} input @param {number} nowMs
   * @returns {Promise<{ text: string, revision: string }>} 写入后的简报与新修订号。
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