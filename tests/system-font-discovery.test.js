'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createSystemFontDiscovery } = require('../src/system-font-discovery');

test('reports a missing standalone native helper as unavailable', async t => {
  const resourcesRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-fonts-'));
  t.after(() => fs.rm(resourcesRoot, { recursive: true, force: true }));
  let loaded = false;
  const discovery = createSystemFontDiscovery({
    platform: 'darwin',
    resourcesRoot,
    async loadTypePreview() { loaded = true; throw new Error('must not load without helper'); }
  });
  assert.deepEqual(await discovery.discover(), {
    available: false, status: 'unavailable', reason: 'native-helper-not-packaged',
    platform: 'macos', provider: 'macos-coretext', families: []
  });
  assert.equal(loaded, false);
});

test('reports unsupported platforms without loading the native contract', async () => {
  let loaded = false;
  const discovery = createSystemFontDiscovery({
    platform: 'freebsd', resourcesRoot: '/',
    async loadTypePreview() { loaded = true; throw new Error('unexpected'); }
  });
  assert.deepEqual(await discovery.discover(), {
    available: false, status: 'unsupported', reason: 'unsupported-platform',
    platform: null, provider: null, families: []
  });
  assert.equal(loaded, false);
});

test('uses the packaged local adapter when a helper is present', async t => {
  const resourcesRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-fonts-present-'));
  t.after(() => fs.rm(resourcesRoot, { recursive: true, force: true }));
  const helperDirectory = path.join(resourcesRoot, 'native', 'system-font-discovery');
  await fs.mkdir(helperDirectory, { recursive: true });
  await fs.writeFile(path.join(helperDirectory, 'brightdesk-font-discovery'), 'test helper');

  let receivedAdapter;
  const discovery = createSystemFontDiscovery({
    platform: 'darwin',
    resourcesRoot,
    async loadTypePreview() {
      return {
        createMacOSCoreTextAdapter(options) {
          assert.equal(options.trustedResourceRoot, helperDirectory);
          assert.equal(options.executablePath, path.join(helperDirectory, 'brightdesk-font-discovery'));
          return { platform: 'macos', provider: 'macos-coretext' };
        },
        async discoverSystemFonts(adapter) {
          receivedAdapter = adapter;
          return {
            source: 'system',
            platform: 'macos',
            provider: 'macos-coretext',
            families: [{ familyName: 'Locally Installed Family', faces: [] }]
          };
        }
      };
    }
  });

  const result = await discovery.discover();
  assert.equal(receivedAdapter.platform, 'macos');
  assert.equal(result.available, true);
  assert.equal(result.status, 'available');
  assert.equal(result.families[0].familyName, 'Locally Installed Family');
});

test('does not treat a helper directory as a native executable', async t => {
  const resourcesRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-fonts-directory-'));
  t.after(() => fs.rm(resourcesRoot, { recursive: true, force: true }));
  await fs.mkdir(path.join(resourcesRoot, 'native', 'system-font-discovery', 'brightdesk-font-discovery'), { recursive: true });
  let loaded = false;
  const discovery = createSystemFontDiscovery({
    platform: 'darwin',
    resourcesRoot,
    async loadTypePreview() { loaded = true; return {}; }
  });
  const result = await discovery.discover();
  assert.equal(result.available, false);
  assert.equal(result.reason, 'native-helper-not-regular-file');
  assert.equal(loaded, false);
});

test('contains adapter failures and keeps diagnostics isolated', async t => {
  const resourcesRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notes-fonts-error-'));
  t.after(() => fs.rm(resourcesRoot, { recursive: true, force: true }));
  const helperDirectory = path.join(resourcesRoot, 'native', 'system-font-discovery');
  await fs.mkdir(helperDirectory, { recursive: true });
  await fs.writeFile(path.join(helperDirectory, 'brightdesk-font-discovery'), 'test helper');

  let reported = 0;
  const discovery = createSystemFontDiscovery({
    platform: 'darwin',
    resourcesRoot,
    onError() { reported += 1; throw new Error('diagnostics must not escape'); },
    async loadTypePreview() {
      return {
        createMacOSCoreTextAdapter() { throw new Error('adapter construction failed'); },
        async discoverSystemFonts() { throw new Error('must not run'); }
      };
    }
  });
  const result = await discovery.discover();
  assert.equal(result.available, false);
  assert.equal(result.reason, 'native-helper-failed');
  assert.equal(reported, 1);
});

test('reports an invalid resources root without attempting discovery', async () => {
  let loaded = false;
  const discovery = createSystemFontDiscovery({
    platform: 'darwin',
    resourcesRoot: 'relative/path',
    async loadTypePreview() { loaded = true; return {}; }
  });
  const result = await discovery.discover();
  assert.equal(result.available, false);
  assert.equal(result.reason, 'resources-root-unavailable');
  assert.equal(loaded, false);
});
