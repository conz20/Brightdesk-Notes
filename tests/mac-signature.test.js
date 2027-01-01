'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const CONFIG = path.join(__dirname, '..', 'electron-builder.app.config.js');
const { builderInvocation } = require('../scripts/build-app.js');
const { signatureProblems } = require('../scripts/verify-mac-signature.js');

process.env.BRIGHTDESK_APP_ID ||= 'notes';

function macSettings(env) {
  const names = ['CSC_LINK', 'CSC_NAME'];
  const before = names.map(name => process.env[name]);
  try {
    for (const name of names) delete process.env[name];
    Object.assign(process.env, env);
    delete require.cache[CONFIG];
    return require(CONFIG).mac;
  } finally {
    names.forEach((name, i) => (before[i] === undefined ? delete process.env[name] : (process.env[name] = before[i])));
    delete require.cache[CONFIG];
  }
}

// Without a signature of its own, macOS cannot remember that the person allowed the microphone, and asks for ever.
test('the Mac build signs itself when there is no Apple certificate', () => {
  const mac = macSettings({});
  assert.equal(mac.identity, '-');
  assert.equal(mac.hardenedRuntime, false);
});

test('an Apple certificate is used as soon as there is one', () => {
  for (const env of [{ CSC_LINK: 'certificate.p12' }, { CSC_NAME: 'Example Name' }]) {
    const mac = macSettings(env);
    assert.equal('identity' in mac, false);
    assert.equal('hardenedRuntime' in mac, false);
    assert.equal('signIgnore' in mac, false);
  }
});

test('only the files in the Resources folder of the product keep the signatures they came with', () => {
  const skipped = file => macSettings({}).signIgnore.some(pattern => new RegExp(pattern).test(`/out/Brightdesk.app/Contents/${file}`));
  assert.equal(skipped('Resources/native-host/dictation/host'), true);
  assert.equal(skipped('MacOS/Brightdesk'), false);
  assert.equal(skipped('Frameworks/Brightdesk Helper (Renderer).app'), false);
  assert.equal(skipped('Frameworks/Electron Framework.framework/Versions/A/Resources/icudtl.dat'), false);
});

test('a Mac build for a pull request is signed the same way, but never with a certificate', () => {
  assert.equal(builderInvocation('notes', 'mac', { env: {} }).options.env.CSC_FOR_PULL_REQUEST, 'true');
  assert.equal(builderInvocation('notes', 'mac', { env: { CSC_LINK: 'certificate.p12' } }).options.env.CSC_FOR_PULL_REQUEST, undefined);
  assert.equal(builderInvocation('notes', 'win', { env: {} }).options.env.CSC_FOR_PULL_REQUEST, undefined);
});

test('the check tells a real signature from the one Electron came with', () => {
  const good = ['Identifier=org.brightdesk.notes', 'Signature=adhoc', 'Info.plist entries=38', 'Sealed Resources version=2 rules=13 files=90'].join('\n');
  const bad = ['Identifier=Electron', 'Signature=adhoc', 'Info.plist=not bound', 'Sealed Resources=none'].join('\n');
  assert.deepEqual(signatureProblems(good, 'org.brightdesk.notes'), []);
  assert.equal(signatureProblems(bad, 'org.brightdesk.notes').length, 3);
});
