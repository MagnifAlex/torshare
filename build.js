#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const rootDir = __dirname;
const srcDir = path.join(rootDir, 'src');
const outFile = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(rootDir, 't.js');

const allFiles = fs.readdirSync(srcDir)
  .filter((f) => f.endsWith('.js'))
  .sort();

if (!allFiles.length) {
  console.error('No .js modules found in src/');
  process.exit(1);
}

const fullBundle = allFiles.map((f) => fs.readFileSync(path.join(srcDir, f), 'utf8')).join('');
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, fullBundle, 'utf8');
execFileSync(process.execPath, ['--check', outFile], { stdio: 'inherit' });
console.log(`[build] TorShare t.js: ${allFiles.length} modules -> ${outFile} (${(Buffer.byteLength(fullBundle, 'utf8') / 1024).toFixed(1)} KB, syntax OK)`);
