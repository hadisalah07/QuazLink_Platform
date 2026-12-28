/**
 * Safe, Electron- & Win7-compatible JS Obfuscation script for QuazLink POS.
 * Protects compiled backend JS inside `dist/` (electron, services, server, database, printer)
 * while leaving WASM engine files, SQL schemas, UI HTML/CSS, tests, and release outputs untouched.
 */
const fs = require('node:fs');
const path = require('node:path');
const JavaScriptObfuscator = require('javascript-obfuscator');

const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const TARGET_SUBDIRS = ['electron', 'services', 'server', 'database', 'printer'];

function collectJsFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      // Never obfuscate bundled sql.js WASM/ASM loader engine or tests
      if (entry.name === 'engine' || entry.name === 'tests' || entry.name.startsWith('release')) {
        continue;
      }
      results.push(...collectJsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.js') && !entry.name.endsWith('.min.js')) {
      results.push(full);
    }
  }
  return results;
}

const files = TARGET_SUBDIRS.flatMap((sub) => collectJsFiles(path.join(DIST_DIR, sub)));
if (files.length === 0) {
  console.log('⚠️ [Obfuscate] No JS files found in dist/ — run npm run build first.');
  process.exit(0);
}

const options = {
  target: 'node',
  compact: true,
  controlFlowFlattening: false, // keeps POS receipts & SQLite blazingly fast on Win 7 / HDD
  deadCodeInjection: false,     // keeps bundle lean
  debugProtection: false,
  disableConsoleOutput: false,
  identifierNamesGenerator: 'hexadecimal',
  log: false,
  numbersToExpressions: false,
  renameGlobals: false,         // critical: keeps CommonJS require/exports/module safe
  selfDefending: false,         // critical: avoids Electron V8 formatting traps
  simplify: true,
  splitStrings: true,
  splitStringsChunkLength: 10,
  stringArray: true,
  stringArrayCallsTransform: true,
  stringArrayEncoding: ['base64'],
  stringArrayIndexShift: true,
  stringArrayRotate: true,
  stringArrayShuffle: true,
  stringArrayThreshold: 0.75,
  transformObjectKeys: false,   // critical: preserves JSON/IPC/SQLite API contract keys
  unicodeEscapeSequence: false,
};

let okCount = 0;
for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  // Skip tiny empty re-export stubs
  if (src.trim().length < 20) continue;
  const result = JavaScriptObfuscator.obfuscate(src, options);
  fs.writeFileSync(file, result.getObfuscatedCode(), 'utf8');
  okCount++;
}

console.log(`🛡️ [Obfuscate] Hardened ${okCount}/${files.length} compiled JS files in dist/`);
