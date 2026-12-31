'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', name), 'utf8');
const files = ['font-checks.yml', 'offline-acceptance.yml', 'product-installers.yml', 'voice-conversion-validation.yml', 'onenote-helper-ci.yml'];

for (const name of files) {
  test(`${name} checks Mac once a day and in runs started by hand, not on every change`, () => {
    const workflow = read(name);
    assert.match(workflow, /^  schedule:\n    - cron: '\d+ \d+ \* \* \*'$/m, 'runs every day');
    assert.match(workflow, /^  workflow_dispatch:/m, 'can be started by hand, as every release is');
    const lists = [...workflow.matchAll(/fromJSON\(\((.*?)\)\s+&& '([^']+)'\s+\|\| '([^']+)'\)/gs)];
    assert.ok(lists.length > 0, 'the machine list depends on what started the run');
    for (const [, condition, daily, change] of lists) {
      if (name === 'product-installers.yml') assert.ok(condition.includes("github.head_ref == 'security/js-yaml-4.3.3-2026-12-31'"), 'the named repair PR gets macOS verification');
      const systems = JSON.parse(daily).map(item => item.runner || item);
      const everyChange = JSON.parse(change).map(item => item.runner || item);
      for (const system of ['ubuntu', 'windows', 'macos']) {
        assert.ok(systems.some(item => item.startsWith(system)), `${system} runs every day`);
      }
      assert.deepEqual(everyChange, systems.filter(item => !item.startsWith('macos')), 'only Mac is left out for a change');
    }
    const group = /^concurrency:\n(?:  #.*\n)*  group: (.*)$/m.exec(workflow);
    if (group) assert.match(group[1], /github\.event_name/, 'a new change does not cancel the daily run');
  });
}

test('the Intel Mac installer check runs whenever the Mac installer is built', () => {
  const workflow = read('product-installers.yml');
  assert.ok(workflow.includes("if: github.event_name != 'pull_request' || (github.event_name == 'pull_request' && github.head_ref == 'security/js-yaml-4.3.3-2026-12-31')"), 'Intel Mac runs for the named repair PR');
});
