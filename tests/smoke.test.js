'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { execFileSync } = require('child_process');

const rootDir = path.join(__dirname, '..');
const srcDir = path.join(rootDir, 'src');
const outFile = path.join(rootDir, 't.js');

execFileSync(process.execPath, [path.join(rootDir, 'build.js')], { stdio: 'inherit' });
execFileSync(process.execPath, ['--check', outFile], { stdio: 'inherit' });

const code = fs.readFileSync(outFile, 'utf8');
const srcFiles = fs.readdirSync(srcDir).filter((f) => f.endsWith('.js')).sort();
assert.strictEqual(srcFiles.length, 13, 'Expected 13 source modules in src/');

assert.ok(fs.existsSync(path.join(rootDir, 'docs', 'help.html')), 'docs/help.html must exist in lowercase');
assert.ok(!code.includes('ENCRYPTED_SERVER_VAULT'), 'Hardcoded ENCRYPTED_SERVER_VAULT must not exist');
assert.ok(!code.includes('vaultPbkdf2Sha256'), 'PBKDF2 vault crypto must not exist');
assert.ok(!/\binset\s*:\s*0/.test(code), 'CSS inset: 0 is forbidden');
assert.ok(!/:visible\b/.test(code), 'jQuery :visible is forbidden');
assert.ok(!/\.replaceAll\(/.test(code), 'String.prototype.replaceAll is forbidden');
assert.ok(code.includes('function pullFreshTimelineBeforePlayThen('), 'Pre-play timeline sync must exist');
assert.ok(code.includes('function openSyncServerInput('), 'Direct server URL input must exist');
assert.ok(code.includes('TorsherCore'), 'Embedded TorsherCore must exist');

console.log('OK: All smoke tests passed for TorShare t.js (' + srcFiles.length + ' modules, ' + (Buffer.byteLength(code, 'utf8') / 1024).toFixed(1) + ' KB)');
