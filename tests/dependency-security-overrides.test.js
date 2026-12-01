'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

const root = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));

test('patched direct dependency and version-scoped transitive overrides remain explicit', () => {
  assert.equal(manifest.dependencies['fast-xml-parser'], '5.12.1');
  assert.equal(manifest.overrides['cross-spawn'], '7.1.0');
  assert.equal(manifest.overrides.exceljs.uuid, '11.1.1');
  assert.equal(manifest.overrides['minimatch@^10.2.5'], '^11.0.1');
  assert.equal(manifest.overrides['minimatch@^9.0.3'], '^11.0.1');
  assert.equal(manifest.overrides['pptxgenjs']['image-size'], '2.0.4');
});

test('the dependency lock contains no versions affected by the selected security advisories', () => {
  const packages = Object.entries(lock.packages || {});
  const named = name => packages.filter(([location]) => location === `node_modules/${name}` || location.endsWith(`/node_modules/${name}`));
  assert.ok(named('fast-xml-parser').every(([, item]) => item.version === '5.12.1'));
  assert.ok(named('cross-spawn').every(([, item]) => item.version === '7.1.0'));
  assert.ok(named('uuid').every(([, item]) => item.version === '11.1.1'));
  const vulnerableMinimatch = named('minimatch').filter(([, item]) => {
    const [major, minor, patch] = item.version.split('.').map(Number);
    return major >= 7 && (major < 11 || (major === 11 && minor === 0 && patch < 1));
  });
  assert.deepEqual(vulnerableMinimatch, []);
  assert.ok(named('minimatch').some(([location, item]) => location === 'node_modules/minimatch' && item.version === '11.0.10'));
  assert.ok(named('minimatch').some(([, item]) => item.version === '3.1.5'));
  assert.ok(named('minimatch').some(([, item]) => item.version === '5.1.9'));
});

test('Electron Builder, Universal, ExcelJS, XML parser and cross-spawn load under the pinned Node runtime', () => {
  const builderMatcherPath = require.resolve('app-builder-lib/out/fileMatcher');
  const universalEntryPath = require.resolve('@electron/universal');
  const builderRequire = createRequire(builderMatcherPath);
  const universalRequire = createRequire(universalEntryPath);
  const builderMatcher = require(builderMatcherPath);
  const universal = require(universalEntryPath);
  const builderMinimatch = builderRequire('minimatch');
  const universalMinimatch = universalRequire('minimatch');

  assert.equal(typeof builderMatcher.FileMatcher, 'function');
  assert.equal(typeof universal.makeUniversalApp, 'function');
  assert.equal(builderMinimatch.minimatch('assets/icons/app.svg', '**/*.svg'), true);
  assert.equal(universalMinimatch.minimatch('assets/icons/app.svg', '**/*.svg'), true);
  assert.equal(builderMinimatch.minimatch('assets/icons/app.png', '**/*.svg'), false);
  assert.equal(universalMinimatch.minimatch('assets/icons/app.png', '**/*.svg'), false);

  const ExcelJS = require('exceljs');
  const workbook = new ExcelJS.Workbook();
  assert.equal(typeof workbook.xlsx.writeBuffer, 'function');

  const { XMLParser } = require('fast-xml-parser');
  assert.equal(typeof new XMLParser().parse, 'function');

  const crossSpawn = require('cross-spawn');
  assert.equal(typeof crossSpawn.sync, 'function');
});
