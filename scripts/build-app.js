#!/usr/bin/env node
'use strict';

const { spawnSync } = require('node:child_process');
const path = require('node:path');

const appId = process.argv[2];
const platform = process.argv[3];
const apps = new Set(['pages', 'sheets', 'slides', 'notes', 'database', 'forms', 'lists', 'planner', 'todo', 'loop']);
const targets = {
  win: ['--win', 'nsis', '--x64'],
  mac: ['--mac', 'dmg', 'pkg', 'zip', '--universal'],
  linux: ['--linux', 'AppImage', 'deb', '--x64']
};

if (!apps.has(appId) || !targets[platform]) {
  console.error('Usage: node scripts/build-app.js <pages|sheets|slides|notes|database|forms|lists|planner|todo|loop> <win|mac|linux>');
  process.exit(2);
}

const root = path.resolve(__dirname, '..');
const expectedHost = { win: 'win32', mac: 'darwin', linux: 'linux' }[platform];
if (process.platform !== expectedHost) {
  console.error(`Build the ${platform} native system-font helper on its matching ${expectedHost} host.`);
  process.exit(2);
}

const helperBuild = spawnSync(process.execPath, [path.join(__dirname, 'build-system-font-discovery.js')], {
  cwd: root,
  stdio: 'inherit',
  shell: false,
  env: process.env
});
if (helperBuild.error) throw helperBuild.error;
if (helperBuild.status !== 0) process.exit(helperBuild.status ?? 1);

const npmExec = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const result = spawnSync(npmExec, ['electron-builder', ...targets[platform], '--publish', 'never', '--config', path.resolve(__dirname, '..', 'electron-builder.app.config.js')], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, BRIGHTDESK_APP_ID: appId }
});

if (result.error) throw result.error;
process.exit(result.status ?? 1);
