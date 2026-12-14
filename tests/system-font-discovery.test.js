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
