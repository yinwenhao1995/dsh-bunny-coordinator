/**
 * 测试辅助：共享的临时目录基址。
 *
 * 被测代码把临时数据写在这里，各测试结束时只清理自己创建的子目录。
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Base for test temp dirs. Defaults to the workspace tmp directory so a test
 * run never scatters files in the system temp folder; BUNNY_TEST_DIR overrides.
 */
/**
 * 返回临时目录基址：默认是工作区下的 tmp/bunny-coordinator-tests（避免污染系统临时目录），
 * 可用环境变量 BUNNY_TEST_DIR 覆盖；目录不存在时递归创建。
 *
 * @returns {string} 已存在的目录路径
 */
export function testTmpBase() {
  const base = process.env.BUNNY_TEST_DIR ?? join(process.cwd(), '..', '..', 'tmp', 'bunny-coordinator-tests');
  mkdirSync(base, { recursive: true });
  return base;
}