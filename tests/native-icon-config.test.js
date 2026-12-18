'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const packageConfig = require('../package.json');

test('normal Windows, macOS and Linux builds use the original Brightdesk product icon', () => {
  const iconPath = 'src/branding/icons/notes.svg';
  const icon = fs.readFileSync(path.join(__dirname, '..', iconPath), 'utf8');

  assert.match(icon, /<svg\\b/);
  assert.match(icon, /<title\\b/);
  for (const platform of ['win', 'mac', 'linux']) {
    assert.equal(packageConfig.build[platform].icon, iconPath, platform);
  }
});
