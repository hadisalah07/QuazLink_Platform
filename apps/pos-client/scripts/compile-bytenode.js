/**
 * Compiles QuazLink POS backend JS files inside `dist/` into V8 Bytecode (`.jsc`)
 * using the EXACT bundled Electron V8 runtime (`ELECTRON_RUN_AS_NODE=1`).
 *
 * Each `foo.js` is replaced by a tiny 2-line stub:
 *   require('bytenode');
 *   module.exports = require('./foo.jsc');
 *
 * So zero source code ships inside `app.asar` while every `require()` keeps working seamlessly.
 * NOTE: Used for Modern Win 10/11 (Electron 31 x64). Win 7 Legacy uses Obfuscation + ASAR + Ed25519.
 */
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const TARGET_SUBDIRS = ['electron', 'services', 'server', 'database', 'printer'];

function collectJsFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'engine' || entry.name === 'tests' || entry.name.startsWith('release')) {
        continue;
      }
      results.push(...collectJsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.js') && !entry.name.endsWith('.min.js')) {
      // Keep preload.js readable/obfuscated (sandboxed renderer preload cannot always require native/bytenode)
      if (entry.name === 'preload.js') continue;
      results.push(full);
    }
  }
  return results;
}

// Inner worker mode (executed by electron.exe with ELECTRON_RUN_AS_NODE=1)
if (process.argv.includes('--electron-worker')) {
  const bytenode = require('bytenode');
  const files = TARGET_SUBDIRS.flatMap((sub) => collectJsFiles(path.join(DIST_DIR, sub)));
  if (files.length === 0) {
    console.log('⚠️ [Bytenode] No JS files found in dist/.');
    process.exit(0);
  }

  let compiled = 0;
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    // Skip files already converted to a bytenode stub
    if (src.includes("require('bytenode')") && src.length < 180) {
      compiled++;
      continue;
    }
    const baseName = path.basename(file, '.js');
    const jscPath = path.join(path.dirname(file), `${baseName}.jsc`);
    bytenode.compileFile({ filename: file, output: jscPath });
    fs.writeFileSync(
      file,
      `require('bytenode');\nmodule.exports = require('./${baseName}.jsc');\n`,
      'utf8'
    );
    compiled++;
  }

  console.log(`🔒 [Bytenode] Compiled ${compiled}/${files.length} files to V8 Bytecode (.jsc) on Electron Node ${process.versions.node} / V8 ${process.versions.v8}`);
  process.exit(0);
}

// Parent launcher mode: invoke Electron binary with ELECTRON_RUN_AS_NODE=1
const electronBinary = require('electron');
const res = cp.spawnSync(electronBinary, [__filename, '--electron-worker'], {
  cwd: ROOT_DIR,
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
  stdio: 'inherit',
});
process.exit(res.status ?? 1);
