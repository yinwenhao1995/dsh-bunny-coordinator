/**
 * JSON 文档存储。
 *
 * 所属模块：store。
 * 职责：每个 name 对应数据目录下一个 <name>.json；读取缺失文件时返回调用方给的默认值；
 * 写入先落临时文件再 rename，崩溃不会留下半份文档；update 串行化读-改-写，
 * 避免并发工具调用互相覆盖。
 * 副作用：读写数据目录下的文件。
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

/**
 * Small durable store for plugin-owned data: one JSON document per name.
 * Writes go through a temp file and a rename so a crash never leaves half a
 * document; updates are serialized so concurrent tool calls cannot lose one.
 */
/**
 * 插件自有数据的小型持久化仓库：一个文档一个 JSON 文件，所有写入串行。
 */
export class JsonStore {
  /** @param {string} dir */
  /** @param {string} dir 数据目录；文档按 name 存为 <dir>/<name>.json。 */
  constructor(dir) {
    this.dir = dir;
    /** @type {Promise<unknown>} */
    this.tail = Promise.resolve();
  }

  /** @param {string} name */
  /**
   * 某个文档的完整路径。
   * @param {string} name 文档名（不含扩展名）
   * @returns {string} <dir>/<name>.json
   */
  path(name) {
    return join(this.dir, `${name}.json`);
  }

  /**
   * @template T
   * @param {string} name
   * @param {T} fallback
   * @returns {Promise<T>}
   */
  /**
   * 读取并解析一个文档。文件不存在时返回 fallback；解析失败或其它 I/O 错误照常抛出，
   * 这样损坏的数据不会被悄悄当成空数据。
   * @template T
   * @param {string} name @param {T} fallback
   * @returns {Promise<T>}
   */
  async read(name, fallback) {
    try {
      return JSON.parse(await readFile(this.path(name), 'utf8'));
    } catch (error) {
      if (/** @type {NodeJS.ErrnoException} */ (error).code === 'ENOENT') return fallback;
      throw error;
    }
  }

  /**
   * @param {string} name
   * @param {unknown} value
   */
  /**
   * 原子写入：先写唯一临时文件，再 rename 覆盖目标，并发写入不会共用临时文件。
   * @param {string} name @param {unknown} value
   * @returns {Promise<void>}
   */
  async write(name, value) {
    const target = this.path(name);
    await mkdir(dirname(target), { recursive: true });
    // Unique per write: two concurrent writers must not share a temp file.
    const tmp = `${target}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    await writeFile(tmp, JSON.stringify(value, null, 2), 'utf8');
    await rename(tmp, target);
  }

  /**
   * Read-modify-write under a lock. `mutate` returns the next value, or
   * undefined to leave the document unchanged.
   *
   * @template T
   * @param {string} name
   * @param {T} fallback
   * @param {(current: T) => Promise<T | undefined> | T | undefined} mutate
   * @returns {Promise<T>}
   */
  /**
   * 在锁内做读-改-写：mutate 返回下一个值，返回 undefined 表示保持原文档不变。
   * 所有 update 串行执行；一次失败不会卡住后面的调用（tail 始终被吃掉）。
   * @template T
   * @param {string} name @param {T} fallback
   * @param {(current: T) => Promise<T | undefined> | T | undefined} mutate
   * @returns {Promise<T>} 写入后的值，或未变更时的当前值。
   */
  update(name, fallback, mutate) {
    const run = this.tail.then(async () => {
      const current = await this.read(name, fallback);
      const next = await mutate(current);
      if (next !== undefined) await this.write(name, next);
      return next ?? current;
    });
    this.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}