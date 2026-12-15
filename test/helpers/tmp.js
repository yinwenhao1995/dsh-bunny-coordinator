import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Base for test temp dirs. Defaults to the workspace tmp directory so a test
 * run never scatters files in the system temp folder; BUNNY_TEST_DIR overrides.
 */
export function testTmpBase() {
  const base = process.env.BUNNY_TEST_DIR ?? join(process.cwd(), '..', '..', 'tmp', 'bunny-coordinator-tests');
  mkdirSync(base, { recursive: true });
  return base;
}