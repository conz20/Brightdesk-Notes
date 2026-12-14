'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const registry = require('../src/vendor/brightdesk-fonts/publisher-source-registry.json');
const { resolveOfficialFontPublisherUrl } = require('../src/font-publisher-source');

const MICROSOFT_APTOS_PAGE = 'https://www.microsoft.com/en-us/download/details.aspx?id=106087';

test('resolves only the approved Microsoft Aptos source ID to the fixed official page', () => {
  assert.equal(resolveOfficialFontPublisherUrl('microsoft-aptos'), MICROSOFT_APTOS_PAGE);
});

test('rejects arbitrary URLs, names and unknown publisher source IDs', () => {
  for (const value of [
    'aptos',
    'microsoft',
    'https://www.microsoft.com/en-us/download/details.aspx?id=106087',
    'https://example.invalid/font.ttf',
    '',
    null,
    undefined,
    123,
    { id: 'microsoft-aptos' }
  ]) {
    assert.equal(resolveOfficialFontPublisherUrl(value), null);
  }
});

test('the Microsoft Aptos publisher registry forbids Brightdesk font delivery', () => {
  assert.equal(registry.schemaVersion, 1);
  assert.equal(registry.sources.length, 1);
  const record = registry.sources[0];
  assert.equal(record.id, 'microsoft-aptos');
  assert.equal(record.publisherName, 'Microsoft');
  assert.deepEqual(record.fontFamilies, [
    'Aptos',
    'Aptos Display',
    'Aptos Mono',
    'Aptos Narrow',
    'Aptos Serif'
  ]);
  assert.equal(record.redistributionAllowed, false);
  assert.equal(record.brightdeskFetchAllowed, false);
  assert.equal(record.brightdeskCacheAllowed, false);
  assert.equal(record.brightdeskPackageAllowed, false);
  assert.equal(record.automaticDownloadAllowed, false);
  assert.equal(record.userInitiatedExternalOpenOnly, true);
  assert.equal(record.installationOwner, 'user-outside-brightdesk');
});

test('the trusted resolver validates the fixed Microsoft HTTPS host, path and query', () => {
  const record = registry.sources.find(item => item.id === 'microsoft-aptos');
  const page = new URL(record.pageUrl);
  const reference = new URL(record.referenceUrl);
  assert.equal(page.protocol, 'https:');
  assert.equal(page.hostname, 'www.microsoft.com');
  assert.equal(page.pathname, '/en-us/download/details.aspx');
  assert.equal(page.search, '?id=106087');
  assert.equal(reference.protocol, 'https:');
  assert.equal(reference.hostname, 'learn.microsoft.com');
  assert.equal(reference.pathname, '/en-us/typography/font-list/aptos');
});
