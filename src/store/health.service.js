import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Reads every JSON document in the data directory and reports what it can parse.
 * A corrupt file is named with its error; nothing is repaired or deleted here.
 *
 * @param {string} dir
 */
export async function inspectDataDir(dir) {
  const names = (await readdir(dir).catch(() => [])).filter((name) => name.endsWith('.json'));
  const documents = [];
  for (const name of names.sort()) {
    try {
      const value = JSON.parse(await readFile(join(dir, name), 'utf8'));
      documents.push({
        name,
        ok: true,
        entries: Array.isArray(value?.items) ? value.items.length : Object.keys(value ?? {}).length,
      });
    } catch (error) {
      documents.push({ name, ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return { dir, documents, ok: documents.every((document) => document.ok) };
}

/** One readable block for a tool result. */
export function renderHealth(report) {
  if (report.documents.length === 0) return `No data yet in ${report.dir}.`;
  const lines = [`data: ${report.dir}`, `healthy: ${report.ok ? 'yes' : 'no'}`];
  for (const document of report.documents) {
    lines.push(
      document.ok
        ? `- ${document.name}: ok (${document.entries} entries)`
        : `- ${document.name}: CORRUPT (${document.error})`,
    );
  }
  return lines.join('\n');
}