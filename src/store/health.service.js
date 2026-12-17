/**
 * 数据目录健康检查。
 *
 * 所属模块：store（只读诊断）。
 * 职责：逐个解析数据目录下的 JSON 文档，报告哪些能解析、各有多少条目，并把损坏的
 * 文件连同错误信息一起点名；这里不修复也不删除任何东西。
 * 副作用：只读文件系统。
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Reads every JSON document in the data directory and reports what it can parse.
 * A corrupt file is named with its error; nothing is repaired or deleted here.
 *
 * @param {string} dir
 */
/**
 * 扫描目录下的 *.json：能解析的报告条目数（items 数组长度，否则对象键数），
 * 不能解析的报告错误。目录不存在时当作空目录，不抛错。
 * @param {string} dir
 * @returns {Promise<{ dir: string, documents: Array<{ name: string, ok: boolean, entries?: number, error?: string }>, ok: boolean }>}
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
/**
 * 把健康报告渲染成一段可读文本，供工具结果直接返回。
 * @param {{ dir: string, documents: Array<{ name: string, ok: boolean, entries?: number, error?: string }>, ok: boolean }} report
 * @returns {string}
 */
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