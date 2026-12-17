'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('the installers on all three systems carry the Brightdesk icon of this product', () => {
  const root = path.join(__dirname, '..');
  process.env.BRIGHTDESK_APP_ID = require('../package.json').build?.extraMetadata?.brightdeskAppId || 'notes';
  const config = require('../electron-builder.app.config.js');
  for (const system of ['win', 'mac', 'linux']) {
    assert.equal(config[system].icon, 'src/branding/icons/notes.svg', system);
    assert.match(fs.readFileSync(path.join(root, config[system].icon), 'utf8'), /<svg\b/);
  }
});
