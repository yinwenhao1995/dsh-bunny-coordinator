import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

/**
 * Small durable store for plugin-owned data: one JSON document per name.
 * Writes go through a temp file and a rename so a crash never leaves half a
 * document; updates are serialized so concurrent tool calls cannot lose one.
 */
export class JsonStore {
  /** @param {string} dir */
  constructor(dir) {
    this.dir = dir;
    /** @type {Promise<unknown>} */
    this.tail = Promise.resolve();
  }

  /** @param {string} name */
  path(name) {
    return join(this.dir, `${name}.json`);
  }

  /**
   * @template T
   * @param {string} name
   * @param {T} fallback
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