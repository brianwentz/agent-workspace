import { chmodSync, mkdirSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Vitest runs from the repo root; the script under test is plain CJS.
const requireFromRoot = createRequire(join(process.cwd(), 'package.json'));
const { ensureSpawnHelpersExecutable } = requireFromRoot('./scripts/pty-helper-mode.cjs') as {
  ensureSpawnHelpersExecutable: (nodePtyDir: string, opts?: { required?: boolean }) => string[];
};

// node-pty 1.1.0 ships prebuilds/darwin-*/spawn-helper as 0644 in its npm
// tarball; macOS then fails every pty spawn with `posix_spawnp failed`.
function fakeNodePty(helpers: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), 'node-pty-'));
  for (const rel of helpers) {
    const file = join(dir, rel);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, 'helper');
    chmodSync(file, 0o644);
  }
  return dir;
}

describe('ensureSpawnHelpersExecutable', () => {
  // Windows has no POSIX exec bit; the macOS CI job runs this case.
  it.skipIf(process.platform === 'win32')('marks every darwin spawn-helper executable', () => {
    const dir = fakeNodePty([
      'prebuilds/darwin-arm64/spawn-helper',
      'prebuilds/darwin-x64/spawn-helper',
      'build/Release/spawn-helper',
    ]);
    const fixed = ensureSpawnHelpersExecutable(dir);
    expect(fixed).toHaveLength(3);
    for (const file of fixed) expect(statSync(file).mode & 0o777).toBe(0o755);
  });

  it('throws when a helper is required but none exists', () => {
    const dir = fakeNodePty([]);
    expect(() => ensureSpawnHelpersExecutable(dir, { required: true })).toThrow(/spawn-helper/);
  });

  it('is a no-op without helpers when not required', () => {
    expect(ensureSpawnHelpersExecutable(fakeNodePty([]))).toEqual([]);
  });
});
