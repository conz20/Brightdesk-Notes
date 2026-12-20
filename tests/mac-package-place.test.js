'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const APP_ID = 'notes';

test('the macOS package always installs into Applications', t => {
  const file = require.resolve('../electron-builder.app.config.js');
  const before = process.env.BRIGHTDESK_APP_ID;
  t.after(() => {
    if (before === undefined) delete process.env.BRIGHTDESK_APP_ID;
    else process.env.BRIGHTDESK_APP_ID = before;
    delete require.cache[file];
  });
  process.env.BRIGHTDESK_APP_ID = APP_ID;
  delete require.cache[file];
  const { pkg } = require(file);
  assert.equal(pkg.installLocation, '/Applications');
  assert.equal(pkg.isRelocatable, false);
});
