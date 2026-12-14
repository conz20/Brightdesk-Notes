import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { normalizeSystemFontCollection } from '../../../src/system-fonts.mjs';

const directory = dirname(fileURLToPath(import.meta.url));
const executableCandidates = [
  resolve(directory, '../build/bin/Release/brightdesk-directwrite-discovery.exe'),
  resolve(directory, '../build/bin/brightdesk-directwrite-discovery.exe')
];
const executable = executableCandidates.find(existsSync) ?? executableCandidates[0];

test('enumerates Windows system fonts through DirectWrite and emits the shared contract', () => {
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

  assert.equal(normalized.platform, 'windows');
  assert.equal(normalized.provider, 'windows-directwrite');
  assert.equal(normalized.source, 'system');
  assert.ok(normalized.families.length > 0);

  for (const family of normalized.families) {
    assert.ok(family.familyName.trim().length > 0);
    assert.ok(family.faces.length > 0);
    for (const face of family.faces) {
      assert.ok(face.faceName.trim().length > 0);
      assert.ok(Number.isInteger(face.weight));
      assert.ok(face.weight >= 1 && face.weight <= 1000);
      assert.ok(['normal', 'italic', 'oblique'].includes(face.style));
      assert.ok(Array.isArray(face.axes));
      assert.equal('path' in face, false);
      assert.equal('sha256' in face, false);
      assert.equal('url' in face, false);
      for (const axis of face.axes) {
        assert.equal(axis.tag.length, 4);
        assert.ok(axis.min <= axis.default);
        assert.ok(axis.default <= axis.max);
        if (axis.tag === 'wght') assert.equal(axis.default, face.weight);
      }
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

test('does not emit font paths, file hashes or remote URLs', () => {
  const payload = JSON.parse(execFileSync(executable, [], {
    encoding: 'utf8',
    timeout: 15_000,
    maxBuffer: 16 * 1024 * 1024
  }));
  const text = JSON.stringify(payload);
  assert.doesNotMatch(text, /"path"\s*:/);
  assert.doesNotMatch(text, /"sha256"\s*:/);
  assert.doesNotMatch(text, /"url"\s*:/);
});
