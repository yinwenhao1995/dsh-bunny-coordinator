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
  const child = (module) => ({
    debug: (message, context) => write('debug', module, message, context),
    info: (message, context) => write('info', module, message, context),
    warn: (message, context) => write('warn', module, message, context),
    error: (message, context) => write('error', module, message, context),
  });

  return { file, child, settled: () => tail };
}

/** JSON when possible, a readable fallback otherwise (cycles, functions). */
function renderContext(context) {
  try {
    return JSON.stringify(context);
  } catch {
    return String(context);
  }
}