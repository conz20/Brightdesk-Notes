'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

test('all active Notes workflows use GitHub-hosted runners', () => {
  const dir = path.join(root, '.github', 'workflows');
  const files = fs.readdirSync(dir).filter(file => /\.ya?ml$/i.test(file));
  assert.ok(files.length > 0);
  for (const file of files) {
    const source = fs.readFileSync(path.join(dir, file), 'utf8');
    assert.doesNotMatch(source, /^\s*runs-on:\s*(?:\[[^\]]*self-hosted|self-hosted)/m, file);
  }
});

test('Notes installer validation uses pinned GitHub-hosted actions and current Node runtime', () => {
  const installer = fs.readFileSync(path.join(root, '.github', 'workflows', 'product-installers.yml'), 'utf8');
  const readme = fs.readFileSync(path.join(root, '.github', 'workflows', 'readme-freshness.yml'), 'utf8');
  for (const source of [installer, readme]) {
    for (const line of source.split(/\r?\n/)) {
      const match = /^\s*uses:\s*([^\s#]+)/.exec(line);
      if (match) assert.match(match[1], /@[0-9a-f]{40}$/);
      assert.doesNotMatch(line, /self-hosted/);
    }
  }
  assert.match(installer, /runs-on: ubuntu-latest/);
  assert.match(readme, /runs-on: ubuntu-latest/);
  assert.match(installer, /node-version: 24\.22\.3/);
  assert.match(installer, /npm run lock:verify/);
  assert.match(installer, /npm run verify:licenses/);
  assert.match(installer, /npm test/);
  assert.match(installer, /npm run release:preflight/);
  assert.match(installer, /npm audit --audit-level=high/);
  assert.match(installer, /publish_release:[\s\S]*default: false/);
  assert.match(
    installer,
    /if: github\.event_name == 'workflow_dispatch' && github\.ref == 'refs\/heads\/main' && github\.actor == github\.repository_owner && inputs\.publish_release == true && inputs\.build_installers == true/
  );

});

test('future standalone product repository templates use pinned hosted workflow actions', () => {
  const seed = fs.readFileSync(path.join(root, 'scripts', 'create-app-repository-seeds.js'), 'utf8');
  assert.match(seed, /actions\/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1/);
  assert.match(seed, /actions\/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1/);
  assert.doesNotMatch(seed, /actions\/checkout@v4|actions\/setup-node@v4/);
});
