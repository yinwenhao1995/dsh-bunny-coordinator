/**
 * 测试集：文件日志（src/logger.js）。
 *
 * 覆盖行格式（时间、级别、模块、上下文）、级别过滤、按大小滚动，以及循环上下文不抛错。
 */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { testTmpBase } from '../helpers/tmp.js';
import { createLogger } from '../../src/logger.js';

const read = (file) => readFile(file, 'utf8').catch(() => '');

test('an entry carries timestamp, level, module and context', async () => {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-log-'));
  try {
    const logger = createLogger({ dir, level: 'debug', now: () => new Date('2026-01-01T00:00:00Z') });
    logger.child('test').info('hello', { a: 1 });
    await logger.settled();
    assert.match(await read(logger.file), /^2026-01-01T00:00:00.000Z INFO \[test\] hello \{"a":1\}$/m);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('the level filters quieter entries', async () => {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-log-'));
  try {
    const logger = createLogger({ dir, level: 'warn' });
    logger.child('m').info('not written');
    await logger.settled();
    assert.equal(await read(logger.file), '');
    logger.child('m').error('written');
    await logger.settled();
    assert.match(await read(logger.file), /ERROR \[m\] written/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('the file rolls over by size', async () => {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-log-'));
  try {
    const logger = createLogger({ dir, maxBytes: 40 });
    logger.child('m').info('first-entry-0123456789');
    await logger.settled();
    logger.child('m').info('second-entry');
    await logger.settled();
    assert.match(await read(logger.file + '.1'), /first-entry/);
    assert.match(await read(logger.file), /second-entry/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a circular context never throws', async () => {
  const dir = await mkdtemp(join(testTmpBase(), 'bunny-log-'));
  try {
    const logger = createLogger({ dir });
    const circular = {};
    circular.self = circular;
    logger.child('m').warn('circular', circular);
    await logger.settled();
    assert.match(await read(logger.file), /WARN \[m\] circular/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});