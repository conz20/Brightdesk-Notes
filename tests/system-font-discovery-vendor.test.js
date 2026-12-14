'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const vendor = path.join(root, 'vendor', 'brightdesk-type-preview');
process.env.BRIGHTDESK_APP_ID ||= 'notes';
const builder = require('../electron-builder.app.config.js');
const packageConfig = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

test('uses the reviewed bounded Windows DirectWrite timeout without relaxing helper safety', () => {
  const adapterPath = path.join(vendor, 'src', 'native-system-fonts.mjs');
  const source = fs.readFileSync(adapterPath);
  const text = source.toString('utf8');
  const blobSha = crypto.createHash('sha1')
    .update('blob ' + source.length + '\\0')
    .update(source)
    .digest('hex');
  assert.equal(blobSha, 'b6dcfb57ac5da022164cdd4eb1619320f678f30f');
  assert.match(text, /const HELPER_TIMEOUT_MS = process\\.platform === 'win32' \\? 45_000 : 15_000;/);
  assert.match(text, /maxBuffer: MAX_OUTPUT_BYTES/);
  assert.match(text, /shell: false/);
  assert.match(text, /env: minimalHelperEnvironment\\(\\)/);
  assert.match(text, /assertContainedPath/);
  assert.match(fs.readFileSync(path.join(vendor, 'VENDOR.md'), 'utf8'), /45 seconds on Windows/);
});

test('all three reviewed native collector source trees are present', () => {
  const required = [
    'native/linux-font-discovery/Makefile',
    'native/linux-font-discovery/src/main.c',
    'native/linux-font-discovery/test/collector.test.mjs',
    'native/macos-font-discovery/Package.swift',
    'native/macos-font-discovery/Sources/BrightdeskFontDiscovery/main.swift',
    'native/macos-font-discovery/Sources/BrightdeskFontDiscoveryCore/FontDiscovery.swift',
    'native/macos-font-discovery/test/collector.test.mjs',
    'native/windows-font-discovery/CMakeLists.txt',
    'native/windows-font-discovery/src/main.cpp',
    'native/windows-font-discovery/test/collector.test.mjs'
  ];
  for (const file of required) {
    assert.equal(fs.statSync(path.join(vendor, file)).isFile(), true, file);
  }
});

test('the vendored Type Preview source has explicit upstream provenance and no bundled font binaries', () => {
  const provenance = fs.readFileSync(path.join(vendor, 'VENDOR.md'), 'utf8');
  assert.match(provenance, /911557657bdfc10f034877851a0f90c1bab1c6e2/);
  assert.match(provenance, /82cdccb37a01a6be6eb066b74aafd912aa346432/);
  const files = fs.readdirSync(vendor, { recursive: true }).map(String);
  assert.equal(files.some(file => /\.(ttf|otf|ttc|woff2?|eot)$/i.test(file)), false);
});

test('root installer packages the JS contract and platform helper as an external resource', () => {
  assert.ok(packageConfig.build.files.includes('vendor/brightdesk-type-preview/src/**/*'));
  assert.ok(packageConfig.build.extraResources.some(item =>
    item.from === 'native/system-font-discovery' &&
    item.to === 'native/system-font-discovery'
  ));
  assert.deepEqual(packageConfig.build.linux.deb.depends, ['default', 'libfontconfig1']);
});

test('standalone installer packages the JS contract and platform helper as an external resource', () => {
  assert.ok(builder.files.includes('vendor/brightdesk-type-preview/src/**/*'));
  assert.ok(builder.extraResources.some(item =>
    item.from === 'native/system-font-discovery' &&
    item.to === 'native/system-font-discovery'
  ));
  assert.deepEqual(builder.linux.deb.depends, ['default', 'libfontconfig1']);
});

test('standalone build compiles the native collector before invoking Electron Builder', () => {
  const script = fs.readFileSync(path.join(root, 'scripts', 'build-app.js'), 'utf8');
  const helperBuild = script.indexOf('build-system-font-discovery.js');
  const electronBuilder = script.indexOf("'electron-builder'");
  assert.ok(helperBuild >= 0);
  assert.ok(electronBuilder > helperBuild);
  assert.ok(script.includes('verify-system-font-helper-packaging.js'));
  assert.match(script, /Build the \$\{platform\} native system-font helper on its matching/);
});

test('the ten-app build compiles one native helper and reuses it for every installer', () => {
  const batch = fs.readFileSync(path.join(root, 'scripts', 'build-apps.js'), 'utf8');
  const helperBuild = batch.indexOf('build-system-font-discovery.js');
  const appLoop = batch.indexOf('for (const appId of apps)');
  assert.ok(helperBuild >= 0 && helperBuild < appLoop);
  assert.ok(batch.includes('Build the ${platform} native system-font helper on its matching'));
  assert.ok(batch.includes("'--helper-prebuilt'"));
  const single = fs.readFileSync(path.join(root, 'scripts', 'build-app.js'), 'utf8');
  assert.ok(single.includes("process.argv[4] !== '--helper-prebuilt'"));
  assert.ok(single.includes('The prebuilt system-font helper is missing'));
  assert.ok(single.includes('verify-system-font-helper-packaging.js'));
});

test('every direct installer entry point builds the local helper before packaging', () => {
  for (const script of ['dist', 'dist:win', 'dist:mac', 'dist:linux', 'release']) {
    assert.match(packageConfig.scripts[script], /build-system-font-discovery\.js/);
  }
  assert.equal(packageConfig.scripts['build:native-fonts'], 'node scripts/build-system-font-discovery.js');
});

test('native collector workflow builds, launches and tests the matching OS helper on all three runners', () => {
  const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'native-system-font-discovery.yml'), 'utf8');
  for (const runner of ['ubuntu-latest', 'macos-latest', 'windows-latest']) assert.ok(workflow.includes(runner));
  assert.ok(workflow.includes('node scripts/build-system-font-discovery.js'));
  assert.ok(workflow.includes('BRIGHTDESK_REQUIRE_SYSTEM_FONT_HELPER: "1"'));
  assert.ok(workflow.includes('node --test tests/system-font-discovery-live.test.js'));
  assert.ok(workflow.includes('contents: read'));
  assert.doesNotMatch(workflow, /npm publish|gh release create|git push/);
});
