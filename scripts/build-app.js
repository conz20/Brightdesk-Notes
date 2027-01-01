#!/usr/bin/env node
'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const apps = new Set(['pages', 'sheets', 'slides', 'notes', 'database', 'forms', 'lists', 'planner', 'todo', 'loop']);
const targets = {
  win: ['--win', 'nsis', '--x64'],
  mac: ['--mac', 'dmg', 'pkg', 'zip', '--universal'],
  linux: ['--linux', 'AppImage', 'deb', '--x64']
};
const usage = 'Usage: node scripts/build-app.js <pages|sheets|slides|notes|database|forms|lists|planner|todo|loop> <win|mac|linux>';

// Path to electron-builder's own CLI entry, run with the current Node binary.
// Running it directly (instead of `npx`, which needs a shell on Windows) means
// arguments are passed verbatim: project paths containing spaces or shell
// characters can neither break the build nor be interpreted by a shell.
function electronBuilderCli() {
  const manifestPath = require.resolve('electron-builder/package.json');
  const { bin } = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const entry = typeof bin === 'string' ? bin : bin['electron-builder'];
  return path.join(path.dirname(manifestPath), entry);
}

function builderInvocation(appId, platform, { root = path.resolve(__dirname, '..'), env = process.env } = {}) {
  if (!apps.has(appId) || !targets[platform]) return null;
  // electron-builder signs nothing for a pull request unless it is told to. Without a certificate there is nothing to protect.
  const signing = platform === 'mac' && !env.CSC_LINK && !env.CSC_NAME ? { CSC_FOR_PULL_REQUEST: 'true' } : {};
  return {
    command: process.execPath,
    args: [electronBuilderCli(), ...targets[platform], '--publish', 'never', '--config', path.join(root, 'electron-builder.app.config.js')],
    options: { cwd: root, stdio: 'inherit', env: { ...env, BRIGHTDESK_APP_ID: appId, ...signing } }
  };
}

module.exports = { builderInvocation, electronBuilderCli };

if (require.main === module) {
  const invocation = builderInvocation(process.argv[2], process.argv[3]);
  if (!invocation) {
    console.error(usage);
    process.exit(2);
  }
  const result = spawnSync(invocation.command, invocation.args, invocation.options);
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}
