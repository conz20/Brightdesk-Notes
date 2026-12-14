import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { normalizeSystemFontCollection } from '../../../src/system-fonts.mjs';

const directory = dirname(fileURLToPath(import.meta.url));
const executable = resolve(directory, '../build/brightdesk-fontconfig-discovery');

test('enumerates installed Linux fonts through Fontconfig and emits the shared contract', () => {
  const stdout = execFileSync(executable, [], {
    encoding: 'utf8',
    timeout: 15_000,
    maxBuffer: 16 * 1024 * 1024
  });
  const payload = JSON.parse(stdout);
  assert.deepEqual(Object.keys(payload).sort(), ['families', 'platform', 'provider', 'source']);
  assert.equal(payload.source, 'system');
  const normalized = normalizeSystemFontCollection({
    platform: payload.platform,
    provider: payload.provider,
    families: payload.families
  });

  assert.equal(normalized.platform, 'linux');
  assert.equal(normalized.provider, 'linux-fontconfig');
  assert.equal(normalized.source, 'system');
  assert.ok(normalized.families.length > 0);
  assert.ok(normalized.families.some(family => family.faces.length > 0));

  for (const family of normalized.families) {
    assert.equal(typeof family.familyName, 'string');
    assert.ok(family.familyName.trim().length > 0);
    for (const face of family.faces) {
      assert.equal(typeof face.faceName, 'string');
      assert.ok(face.faceName.trim().length > 0);
      assert.ok(Number.isInteger(face.weight));
      assert.ok(face.weight >= 1 && face.weight <= 1000);
      assert.ok(['normal', 'italic', 'oblique'].includes(face.style));
      assert.ok(Array.isArray(face.axes));
      assert.equal('path' in face, false);
      assert.equal('sha256' in face, false);
      assert.equal('url' in face, false);
    }
  }
});

test('does not accept arbitrary command-line arguments', () => {
  const result = spawnSync(executable, ['--list-files'], {
    encoding: 'utf8',
    timeout: 5_000
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Usage:/);
});

test('does not emit font file paths, cache details or Fontconfig-private properties', () => {
  const stdout = execFileSync(executable, [], {
    encoding: 'utf8',
    timeout: 15_000,
    maxBuffer: 16 * 1024 * 1024
  });
  const payload = JSON.parse(stdout);
  const text = JSON.stringify(payload);

  assert.doesNotMatch(text, /"file"\s*:/);
  assert.doesNotMatch(text, /"hash"\s*:/);
  assert.doesNotMatch(text, /"path"\s*:/);
  assert.doesNotMatch(text, /"url"\s*:/);
});
