'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', name), 'utf8');
const installers = read('product-installers.yml');
const CHANGE = "github.event_name == 'pull_request'";

// The part of a job before its steps, on one line.
function jobHead(workflow, name) {
  const [, block] = new RegExp(`^  ${name}:\\n((?:    .*\\n|\\s*\\n)+)`, 'm').exec(workflow) || [];
  assert.ok(block, `${name} is a job`);
  return block.split('    steps:')[0].replace(/\s+/g, ' ');
}
const conditionOf = head => / if: (?:>-? )?(.*?)(?= [a-z-]+: |$)/.exec(head)?.[1] ?? '';

for (const name of ['build']) {
  test(`${name} runs on every change, as well as once a day`, () => {
    const condition = conditionOf(jobHead(installers, name));
    assert.ok(condition.includes("github.event_name == 'schedule'"), 'it runs every day');
    // The owner asked for nothing to be skipped: every change starts it, not only named branches.
    assert.ok(condition.includes(CHANGE), 'every change starts it');
    assert.ok(!/pull_request' && \(github\.head_ref/.test(condition), 'no change is left out');
  });
}

test('a release still builds its own installers, and the tests still run on every change', () => {
  assert.ok(conditionOf(jobHead(installers, 'build')).includes('inputs.build_installers == true'));
  const build = installers.split('\n  build:\n')[1].split(/\n  [a-z-]+:\n/)[0];
  assert.match(build, /verify-native-voice-runtime\.js .*native-host" --dictation/, 'with the voice parts of the finished app');
  assert.match(jobHead(installers, 'publish'), /needs: (?:build|\[build, intel-mac\]|- build - intel-mac)/);
  assert.match(installers, /^  pull_request:$/m);
  const tests = conditionOf(jobHead(installers, 'test'));
  assert.ok(!tests || tests.includes(CHANGE));
});

test('the voice parts are built on every change, once a day and by hand', () => {
  const triggers = read('voice-conversion-validation.yml').split(/^permissions:|^jobs:/m)[0];
  assert.match(triggers, /^  schedule:\n    - cron: '\d+ \d+ \* \* \*'$/m);
  assert.match(triggers, /^  workflow_dispatch:/m);
  assert.match(triggers, /^  pull_request:/m);
});
