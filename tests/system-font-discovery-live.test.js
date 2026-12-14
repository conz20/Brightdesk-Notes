'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {
  PLATFORM_HELPERS,
  createSystemFontDiscovery
} = require('../src/system-font-discovery');

test('the staged system-font helper runs through the real trusted Type Preview adapter', async t => {
  if (process.env.BRIGHTDESK_REQUIRE_SYSTEM_FONT_HELPER !== '1') {
    t.skip('Set BRIGHTDESK_REQUIRE_SYSTEM_FONT_HELPER=1 after building the platform helper.');
    return;
  }

  const platform = process.platform;
  const expected = PLATFORM_HELPERS[platform];
  assert.ok(expected, 'The current host must be one of the three supported platforms.');

  const errors = [];
  const discovery = createSystemFontDiscovery({
    platform,
    resourcesRoot: path.resolve(__dirname, '..'),
    onError(error) { errors.push(error); }
  });

  const result = await discovery.discover();
  assert.deepEqual(errors, [], 'The trusted native helper must complete without an adapter or execution error.');
  assert.equal(result.available, true);
  assert.equal(result.status, 'available');
  assert.equal(result.source, 'system');
  assert.equal(result.platform, expected.platform);
  assert.equal(result.provider, expected.provider);
  assert.ok(Array.isArray(result.families));
  assert.ok(result.families.length > 0, 'The operating-system collector must return installed system fonts.');

  for (const family of result.families) {
    assert.equal(typeof family.familyName, 'string');
    assert.ok(family.familyName.trim().length > 0);
    assert.ok(Array.isArray(family.faces) && family.faces.length > 0);
    for (const face of family.faces) {
      assert.equal(typeof face.faceName, 'string');
      assert.ok(face.faceName.trim().length > 0);
      assert.ok(Number.isInteger(face.weight) && face.weight >= 1 && face.weight <= 1000);
      assert.ok(['normal', 'italic', 'oblique'].includes(face.style));
      assert.ok(Array.isArray(face.axes));
    }
  }

  const serialized = JSON.stringify(result);
  assert.doesNotMatch(serialized, /"path"\s*:/i);
  assert.doesNotMatch(serialized, /"sha256"\s*:/i);
  assert.doesNotMatch(serialized, /"url"\s*:/i);
  assert.doesNotMatch(serialized, /native\/system-font-discovery/i);
});
