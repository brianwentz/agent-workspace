// node-pty spawns every macOS/Linux pty through its bundled `spawn-helper`
// binary, but node-pty 1.1.0's npm tarball ships prebuilds/darwin-*/spawn-helper
// as 0644 and none of its install scripts set the exec bit — every pty spawn on
// macOS then fails with `posix_spawnp failed` (terminal dock, Claude terminal,
// Tab Review). Used by after-pack.cjs (the packaged app, before signing) and as
// the root postinstall (dev `npm start` on macOS). No-op on Windows (ConPTY).
const { chmodSync, existsSync, readdirSync, statSync } = require('node:fs');
const { join } = require('node:path');

function helperCandidates(nodePtyDir) {
  const found = [];
  const prebuilds = join(nodePtyDir, 'prebuilds');
  if (existsSync(prebuilds)) {
    for (const dir of readdirSync(prebuilds)) {
      if (!dir.startsWith('darwin-') && !dir.startsWith('linux-')) continue;
      const file = join(prebuilds, dir, 'spawn-helper');
      if (existsSync(file)) found.push(file);
    }
  }
  const built = join(nodePtyDir, 'build', 'Release', 'spawn-helper');
  if (existsSync(built)) found.push(built);
  return found;
}

// Sets 0755 on every spawn-helper under nodePtyDir and returns their paths.
// `required`: throw when none exists (a packaged mac app without one is broken).
function ensureSpawnHelpersExecutable(nodePtyDir, { required = false } = {}) {
  const helpers = helperCandidates(nodePtyDir);
  if (required && helpers.length === 0) {
    throw new Error(`node-pty spawn-helper not found under ${nodePtyDir}`);
  }
  for (const file of helpers) {
    chmodSync(file, 0o755);
    if (process.platform !== 'win32' && (statSync(file).mode & 0o111) === 0) {
      throw new Error(`node-pty spawn-helper is not executable: ${file}`);
    }
  }
  return helpers;
}

module.exports = { ensureSpawnHelpersExecutable };

if (require.main === module && process.platform !== 'win32') {
  const dir = join(__dirname, '..', 'node_modules', 'node-pty');
  if (existsSync(dir)) {
    const fixed = ensureSpawnHelpersExecutable(dir);
    console.log(`pty-helper-mode: ${fixed.length} spawn-helper(s) set to 0755`);
  }
}
