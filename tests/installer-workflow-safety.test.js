'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');
const workflowDir = path.join(root, '.github', 'workflows');
const installer = fs.readFileSync(path.join(workflowDir, 'product-installers.yml'), 'utf8');
const readmeWorkflow = fs.readFileSync(path.join(workflowDir, 'readme-freshness.yml'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');

test('Notes validation workflows use hosted runners and immutable action pins', () => {
  for (const [name, source] of [['product installers', installer], ['README freshness', readmeWorkflow]]) {
    assert.doesNotMatch(source, /self-hosted/i, name);
    for (const line of source.split(/\r?\n/)) {
      const match = /^\s*-?\s*uses:\s*([^\s#]+)/.exec(line);
      if (match) assert.match(match[1], /@[0-9a-f]{40}$/i, `${name}: ${line}`);
    }
  }
  assert.match(installer, /runs-on: ubuntu-latest/);
  assert.match(readmeWorkflow, /runs-on: ubuntu-latest/);
  assert.match(readmeWorkflow, /actions\/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1/);
  assert.equal((installer.match(/actions\/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1/g) || []).length, 2);
  assert.equal((installer.match(/actions\/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1/g) || []).length, 2);
  assert.match(installer, /actions\/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9/);
  assert.match(installer, /actions\/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333/);
  assert.match(installer, /softprops\/action-gh-release@8a0cd651e5b2365bd640854a3fa5dfc70e4875f3/);
  assert.doesNotMatch(installer, /actions\/(?:checkout|setup-node|upload-artifact|download-artifact)@v?4/);

});

test('Notes test and opt-in installer jobs both use the required Node.js 24.22.3 runtime', () => {
  assert.equal((installer.match(/node-version: 24\\.22\\.3/g) || []).length, 2);
  assert.doesNotMatch(installer, /node-version: 24\\.22\\.2/);
});;

test('installer builds are opt-in and disabled by default', () => {
  assert.match(installer, /build_installers:[\s\S]*?default: false/);
  assert.match(installer, /if: github\.event_name == 'workflow_dispatch' && inputs\.build_installers == true/);
});

test('release publication is opt-in and restricted to the owner on main', () => {
  assert.match(installer, /publish_release:[\s\S]*?default: false/);
  assert.match(
    installer,
    /if: github\.event_name == 'workflow_dispatch' && github\.ref == 'refs\/heads\/main' && github\.actor == github\.repository_owner && inputs\.publish_release == true && inputs\.build_installers == true/
  );
});

test('README describes the same installer and release safeguards', () => {
  assert.match(readme, /build_installers: true[\s\S]*?defaults to `false`/);
  assert.match(readme, /publish_release: true[\s\S]*?only on `main` when dispatched by the repository owner/);
});
