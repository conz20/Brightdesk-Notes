'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

test('all active Notes workflows use GitHub-hosted runners', () => {
  const dir = path.join(root, '.github', 'workflows');
  const files = fs.readdirSync(dir).filter(file => /\.ya?ml$/i.test(file));
  assert.ok(files.length > 0);
  for (const file of files) {
    const source = fs.readFileSync(path.join(dir, file), 'utf8');
    assert.doesNotMatch(source, /^\s*runs-on:\s*(?:\[[^\]]*self-hosted|self-hosted)/m, file);
  }
});

test('future standalone product workflow templates use immutable hosted action pins', () => {
  const seed = fs.readFileSync(path.join(root, 'scripts', 'create-app-repository-seeds.js'), 'utf8');
  assert.equal((seed.match(/actions\/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1/g) || []).length, 2);
  assert.equal((seed.match(/actions\/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1/g) || []).length, 2);
  assert.doesNotMatch(seed, /actions\/checkout@v4|actions\/setup-node@v4/);
});
