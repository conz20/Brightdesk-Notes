'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('manual installer builds require explicit confirmation of included Actions compute', () => {
  const workflow = fs.readFileSync(
    path.resolve(__dirname, '..', '.github', 'workflows', 'product-installers.yml'),
    'utf8'
  );

  assert.match(workflow, /confirm_included_compute_available:/);
  assert.match(workflow, /confirm_included_compute_available:[\s\S]*?type: boolean[\s\S]*?default: false/);
  assert.match(workflow, /build:[\s\S]*?if:[\s\S]*?inputs\.confirm_included_compute_available == true/);
  assert.match(workflow, /publish:[\s\S]*?if:[\s\S]*?inputs\.confirm_included_compute_available == true/);
  assert.match(workflow, /build_installers:[\s\S]*?default: false/);
  assert.match(workflow, /publish_release:[\s\S]*?default: false/);
  assert.match(workflow, /github\.actor == github\.repository_owner/);
  assert.match(workflow, /github\.ref == 'refs\/heads\/main'/);
  assert.doesNotMatch(workflow, /self-hosted/);
});
