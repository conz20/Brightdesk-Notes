'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { validateExternalLink } = require('../src/link-security');

test('accepts safe HTTPS, HTTP and mailto links', () => {
  assert.equal(validateExternalLink('https://example.com/notes'), 'https://example.com/notes');
  assert.equal(validateExternalLink('http://example.com'), 'http://example.com/');
  assert.equal(validateExternalLink('mailto:help@example.com'), 'mailto:help@example.com');
});

test('rejects executable, local-file and unsupported link schemes', () => {
  for (const value of ['javascript:alert(1)', 'data:text/html,hello', 'file:///etc/passwd', 'ftp://example.com/file']) {
    assert.throws(() => validateExternalLink(value), /only web addresses and email links/i);
  }
});

test('rejects missing, malformed, credential-bearing and oversized links', () => {
  for (const value of ['', '  ', 'not a URL', 'https://user:password@example.com', 'https://example.com/' + 'x'.repeat(2050)]) {
    assert.throws(() => validateExternalLink(value), /valid link|credentials|2048/i);
  }
});
