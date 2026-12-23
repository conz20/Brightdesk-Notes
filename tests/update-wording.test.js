'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { updateWording } = require('../scripts/update-wording');

const leftovers = () =>
  fs
    .readdirSync(os.tmpdir())
    .filter(name => name.startsWith('brightdesk-wording-'))
    .sort();

// A small stand-in for Brightdesk-Localization, so this test needs no internet.
function withSource(script, run) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-source-'));
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
  const git = (...args) => execFileSync('git', ['-C', folder, ...args], { env, stdio: 'pipe' });
  try {
    fs.mkdirSync(path.join(folder, 'scripts'));
    fs.writeFileSync(path.join(folder, 'scripts', 'interface-words.js'), script);
    git('init', '--quiet');
    git('add', '.');
    git(
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.invalid',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '--quiet',
      '-m',
      'test'
    );
    run(folder);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

test('the wording update asks Localization to correct Notes, and cleans up', () => {
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-app-'));
  const before = leftovers();
  try {
    withSource(
      `require('node:fs').writeFileSync(require('node:path').join(process.argv[6], 'asked.json'), JSON.stringify(process.argv.slice(2)));`,
      source => updateWording(source, app)
    );
    const asked = JSON.parse(fs.readFileSync(path.join(app, 'asked.json'), 'utf8'));
    assert.deepEqual(asked, ['apply', '--product', 'notes', '--app', app]);
    assert.deepEqual(leftovers(), before);
  } finally {
    fs.rmSync(app, { recursive: true, force: true });
  }
});

test('a failed wording update is reported, and cleans up', () => {
  const before = leftovers();
  withSource('process.exit(1);', source => assert.throws(() => updateWording(source)));
  assert.deepEqual(leftovers(), before);
});

test('the wording update is not part of the installed product', () => {
  const { build } = require('../package.json');
  assert.ok(build.files.length > 0);
  assert.equal(
    build.files.some(pattern => pattern.startsWith('scripts')),
    false
  );
});
