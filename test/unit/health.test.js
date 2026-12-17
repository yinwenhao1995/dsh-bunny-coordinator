/**
 * 测试集：数据目录健康检查（src/store/health.service.js）。
 *
 * 覆盖损坏 JSON 被点名、可解析文档的条目计数，以及空目录被视为健康。
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { testTmpBase } from '../helpers/tmp.js';
import { inspectDataDir, renderHealth } from '../../src/store/health.service.js';

test('health names corrupt documents instead of hiding them', async () => {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-health-'));
  try {
    await writeFile(join(dir, 'spaces.json'), JSON.stringify({ items: [{ id: 'a' }, { id: 'b' }] }));
    await writeFile(join(dir, 'broken.json'), '{ not json');
    await writeFile(join(dir, 'notes.txt'), 'ignored');
    const report = await inspectDataDir(dir);
    assert.equal(report.ok, false);
    assert.equal(report.documents.length, 2);
    const broken = report.documents.find((d) => d.name === 'broken.json');
    assert.equal(broken.ok, false);
    const spaces = report.documents.find((d) => d.name === 'spaces.json');
    assert.equal(spaces.entries, 2);
    const text = renderHealth(report);
    assert.match(text, /healthy: no/);
    assert.match(text, /broken.json: CORRUPT/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('an empty directory is healthy and says so', async () => {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-health-'));
  try {
    const report = await inspectDataDir(dir);
    assert.equal(report.ok, true);
    assert.match(renderHealth(report), /No data yet/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});