'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { builderInvocation, electronBuilderCli } = require('../scripts/build-app.js');

test('build-app runs electron-builder with Node directly, never through a shell', () => {
  const run = builderInvocation('pages', 'win');
  assert.equal(run.command, process.execPath);
  assert.equal(run.args[0], electronBuilderCli());
  assert.ok(fs.existsSync(run.args[0]), 'electron-builder CLI entry exists');
  assert.ok(!run.options.shell, 'no shell option');
  assert.deepEqual(run.args.slice(1, 4), ['--win', 'nsis', '--x64']);
  assert.equal(run.options.env.BRIGHTDESK_APP_ID, 'pages');
});

test('project paths with spaces and shell characters reach electron-builder as one exact argument', () => {
  const root = path.join(path.sep, 'Users', 'Conz M', 'Brightdesk & "Suite" (dev)');
  const run = builderInvocation('sheets', 'linux', { root, env: {} });
  const configIndex = run.args.indexOf('--config');
  assert.equal(run.args[configIndex + 1], path.join(root, 'electron-builder.app.config.js'));
  assert.equal(run.args.length, configIndex + 2);
  assert.equal(run.options.cwd, root);
});

test('builds stay local and unknown apps or platforms are rejected', () => {
  for (const platform of ['win', 'mac', 'linux']) {
    const args = builderInvocation('todo', platform).args;
    const i = args.indexOf('--publish');
    assert.equal(args[i + 1], 'never');
  }
  assert.equal(builderInvocation('outlook', 'win'), null);
  assert.equal(builderInvocation('pages', 'android'), null);
  assert.equal(builderInvocation(undefined, undefined), null);
});
