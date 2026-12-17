/**
 * 文件日志。
 *
 * 所属模块：根（被 index.js 用来记录插件生命周期与任务变化）。
 * 职责：按级别过滤、按大小滚动、串行写入；格式化失败时退化为可读文本。
 * 副作用：写 <dir>/coordinator.log（必要时创建目录，超限时把旧文件改名为 .1）。
 */
import { appendFile, mkdir, rename, stat } from 'node:fs/promises';
import { join } from 'node:path';

/** Least to most severe; a logger at `level` writes that level and above. */
const LEVELS = Object.freeze(['debug', 'info', 'warn', 'error']);

/**
 * File logger for the plugin: one line per entry with timestamp, level and
 * module, rolled over by size. Logging never breaks the caller: every
 * filesystem failure is swallowed after the first attempt.
 *
 * Never pass secrets, tokens or identity numbers as context; callers own that.
 *
 * @param {{ dir: string, level?: string, maxBytes?: number, now?: () => Date }} options
 */
/**
 * 创建文件日志器。
 *
 * 每条日志一行：时间戳、级别、模块名、消息与可选上下文。写入串行，滚动时先把旧文件
 * 改名为 .1；任何文件系统错误都被吞掉，日志绝不能把正常的工具调用变成失败。
 * 不要把密钥、令牌或身份号码放进上下文，这由调用方负责。
 *
 * @param {{ dir: string, level?: string, maxBytes?: number, now?: () => Date }} options
 *   level 默认 info，maxBytes 默认 1 MiB。
 * @returns {{ file: string, child: (module: string) => { debug: Function, info: Function, warn: Function, error: Function }, settled: () => Promise<void> }}
 */
export function createLogger(options) {
  const file = join(options.dir, 'coordinator.log');
  const threshold = Math.max(0, LEVELS.indexOf(options.level ?? 'info'));
  const maxBytes = options.maxBytes ?? 1024 * 1024;
  const now = options.now ?? (() => new Date());
  /** Serializes writes so a rollover never races an append. */
  let tail = Promise.resolve();

  /** @param {string} level @param {string} module @param {string} message @param {unknown} context */
  function write(level, module, message, context) {
    if (LEVELS.indexOf(level) < threshold) return tail;
    const line =
      `${now().toISOString()} ${level.toUpperCase()} [${module}] ${message}` +
      (context === undefined ? '' : ` ${renderContext(context)}`) +
      '\n';
    tail = tail.then(async () => {
      try {
        await mkdir(options.dir, { recursive: true });
        const size = await stat(file).then((s) => s.size).catch(() => 0);
        // Never roll an empty file: one oversized entry must still be written.
        if (size > 0 && size + line.length > maxBytes) await rename(file, `${file}.1`);
        await appendFile(file, line, 'utf8');
      } catch {
        // A logger that throws would turn a working tool call into a failure.
      }
    });
    return tail;
  }

  /** @param {string} module */
  /**
   * 生成绑定到某个模块名的子记录器：debug/info/warn/error 都转给 write。
   * @param {string} module
   * @returns {{ debug: Function, info: Function, warn: Function, error: Function }}
   */
  const child = (module) => ({
    debug: (message, context) => write('debug', module, message, context),
    info: (message, context) => write('info', module, message, context),
    warn: (message, context) => write('warn', module, message, context),
    error: (message, context) => write('error', module, message, context),
  });

  return { file, child, settled: () => tail };
}

/** JSON when possible, a readable fallback otherwise (cycles, functions). */
/**
 * 把上下文渲染成 JSON；循环引用、函数等无法序列化时退回 String()。
 * @param {unknown} context
 * @returns {string}
 */
function renderContext(context) {
  try {
    return JSON.stringify(context);
  } catch {
    return String(context);
  }
}