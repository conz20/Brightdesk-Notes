'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// The owner asked for every Mac check to run on every change, not only once a day.
const read = name => fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', name), 'utf8');
const files = ["font-checks.yml", "offline-acceptance.yml", "product-installers.yml", "voice-conversion-validation.yml", "onenote-helper-ci.yml"];
const INSTALLERS = "product-installers.yml";
const runnersOf = list => JSON.parse(list).map(item => item.runner || item);

for (const name of files) {
  test(`${name} checks the Mac on every change, as well as once a day and by hand`, () => {
    const workflow = read(name);
    assert.ok(workflow.includes('  pull_request:'), 'changes are checked');
    assert.ok(workflow.includes('  schedule:'), 'the daily check is kept');
    assert.ok(workflow.includes('  workflow_dispatch:'), 'runs started by hand are kept');
    assert.ok(!/&&\s*'\[[^']+\]'\s*\|\|\s*'\[[^']+\]'/.test(workflow), 'no list leaves the Mac out of ordinary changes');
    const lists = [...workflow.matchAll(/fromJSON\('(\[[^']+\])'\)/g)].map(match => runnersOf(match[1]));
    assert.ok(lists.length > 0, 'the workflow has a platform list');
    for (const runners of lists) {
      for (const system of ['ubuntu', 'windows', 'macos']) {
        assert.ok(runners.some(item => item.startsWith(system)), `${system} is in every list`);
      }
    }
  });
}

test('the Intel Mac installer check runs on pull requests too', () => {
  const workflow = read(INSTALLERS);
  const job = workflow.split(/\n(?=  [A-Za-z0-9_-]+:\s*\n)/).find(part => part.includes('name: Check the mac desktop installer on an Intel Mac'));
  assert.ok(job, 'the Intel Mac job exists');
  assert.ok(job.includes('runs-on: macos-15-intel'), 'it runs on an Intel Mac');
  assert.ok(!/if: github\.event_name != 'pull_request'/.test(job), 'pull requests are not left out');
});

test('publishing still happens only when the owner starts it by hand', () => {
  const workflow = read(INSTALLERS);
  const job = workflow.split(/\n(?=  [A-Za-z0-9_-]+:\s*\n)/).find(part => /name: Publish approved/.test(part));
  assert.ok(job, 'the publish job exists');
  assert.match(job, /if: [\s\S]*github\.event_name == 'workflow_dispatch'/, 'only a run started by hand can publish');
});
