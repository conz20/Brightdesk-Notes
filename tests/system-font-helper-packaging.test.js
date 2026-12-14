'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { verifySystemFontHelperPackaging } = require('../scripts/verify-system-font-helper-packaging');

function createResources(t, platform) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-notes-font-helper-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const app = platform === 'mac'
    ? path.join(root, 'mac-universal', 'Brightdesk Notes.app', 'Contents', 'Resources')
    : path.join(root, platform === 'win' ? 'win-unpacked' : 'linux-unpacked', 'resources');
  const name = platform === 'mac'
    ? 'brightdesk-font-discovery'
    : platform === 'win'
      ? 'brightdesk-directwrite-discovery.exe'
      : 'brightdesk-fontconfig-discovery';
  const helper = path.join(app, 'native', 'system-font-discovery', name);
  fs.mkdirSync(path.dirname(helper), { recursive: true });
  fs.writeFileSync(path.join(app, 'app.asar'), 'test archive');
  fs.writeFileSync(helper, 'test native helper');
  if (platform !== 'win') fs.chmodSync(helper, 0o755);
  return { root, helper, app };
}

test('verifies the native helper in a Windows standalone app resource directory', t => {
  const { root, helper, app } = createResources(t, 'win');
  const result = verifySystemFontHelperPackaging({ platform: 'win', releaseRoot: root, expectedBundles: 1 });
  assert.equal(result.verifiedHelpers[0].helperPath, helper);
  assert.equal(result.resourcesDirectories[0], app);
});

test('verifies an executable Linux Fontconfig helper in the standalone app', t => {
  const { root, helper } = createResources(t, 'linux');
  const result = verifySystemFontHelperPackaging({ platform: 'linux', releaseRoot: root, expectedBundles: 1 });
  assert.equal(result.verifiedHelpers[0].helperPath, helper);
});

test('verifies both universal architecture slices in the packaged macOS Notes app', t => {
  const { root, helper } = createResources(t, 'mac');
  const result = verifySystemFontHelperPackaging({
    platform: 'mac',
    releaseRoot: root,
    expectedBundles: 1,
    inspectArchitectures: file => {
      assert.equal(file, helper);
      return ['arm64', 'x86_64'];
    }
  });
  assert.deepEqual(result.verifiedHelpers[0].architectures, ['arm64', 'x86_64']);
});

test('rejects an installer bundle when its native helper is missing', t => {
  const { root, helper } = createResources(t, 'linux');
  fs.rmSync(helper);
  assert.throws(
    () => verifySystemFontHelperPackaging({ platform: 'linux', releaseRoot: root, expectedBundles: 1 }),
    /native system-font helper is missing/i
  );
});

test('rejects a macOS helper that lacks the universal Intel and Apple Silicon slices', t => {
  const { root } = createResources(t, 'mac');
  assert.throws(
    () => verifySystemFontHelperPackaging({
      platform: 'mac',
      releaseRoot: root,
      expectedBundles: 1,
      inspectArchitectures: () => ['arm64']
    }),
    /must contain both arm64 and x86_64/i
  );
});
