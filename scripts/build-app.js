#!/usr/bin/env node
'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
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

if (process.argv[4] !== '--helper-prebuilt') {
  const helperBuild = spawnSync(process.execPath, [path.join(__dirname, 'build-system-font-discovery.js')], {
    cwd: root,
    stdio: 'inherit',
    shell: false,
    env: process.env
  });
  if (helperBuild.error) throw helperBuild.error;
  if (helperBuild.status !== 0) process.exit(helperBuild.status ?? 1);
} else {
  const helperNames = {
    win: 'brightdesk-directwrite-discovery.exe',
    mac: 'brightdesk-font-discovery',
    linux: 'brightdesk-fontconfig-discovery'
  };
  const helperPath = path.join(root, 'native', 'system-font-discovery', helperNames[platform]);
  let helperInfo;
  try {
    helperInfo = fs.statSync(helperPath);
  } catch {
    throw new Error('The prebuilt system-font helper is missing. Build the platform helper before batching standalone installers.');
  }
  if (!helperInfo.isFile() || helperInfo.size === 0) {
    throw new Error('The prebuilt system-font helper is not a non-empty regular file.');
  }
  if (platform !== 'win') fs.accessSync(helperPath, fs.constants.X_OK);
}

const npmExec = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const result = spawnSync(npmExec, ['electron-builder', ...targets[platform], '--publish', 'never', '--config', path.resolve(__dirname, '..', 'electron-builder.app.config.js')], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, BRIGHTDESK_APP_ID: appId }
});

if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

const verifyPlatform = { win: 'win', mac: 'mac', linux: 'linux' }[platform];
const verify = spawnSync(process.execPath, [
  path.join(__dirname, 'verify-system-font-helper-packaging.js'),
  verifyPlatform,
  path.join(root, 'release', 'apps', appId),
  '1'
], {
  cwd: root,
  stdio: 'inherit',
  shell: false,
  env: process.env
});
if (verify.error) throw verify.error;
process.exit(verify.status ?? 1);
