#!/usr/bin/env node
'use strict';

const { spawnSync } = require('node:child_process');
const path = require('node:path');

const platform = process.argv[2];
const apps = ['pages', 'sheets', 'slides', 'notes', 'database', 'forms', 'lists', 'planner', 'todo', 'loop'];

if (!['win', 'mac', 'linux'].includes(platform)) {
  console.error('Usage: node scripts/build-apps.js <win|mac|linux>');
  process.exit(2);
}

const expectedHost = { win: 'win32', mac: 'darwin', linux: 'linux' }[platform];
if (process.platform !== expectedHost) {
  console.error(`Build the ${platform} native system-font helper on its matching ${expectedHost} host.`);
  process.exit(2);
}

const helperBuild = spawnSync(process.execPath, [path.join(__dirname, 'build-system-font-discovery.js')], {
  cwd: path.resolve(__dirname, '..'),
  stdio: 'inherit',
  env: process.env
});
if (helperBuild.error) throw helperBuild.error;
if (helperBuild.status !== 0) process.exit(helperBuild.status ?? 1);

for (const appId of apps) {
  console.log(`\n=== Building Brightdesk ${appId} (${platform}) ===`);
  const result = spawnSync(process.execPath, [path.join(__dirname, 'build-app.js'), appId, platform, '--helper-prebuilt'], {
    cwd: path.resolve(__dirname, '..'),
    stdio: 'inherit',
    env: process.env
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
