'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const importer = require('../src/notes-import');

test('converts Markdown headings, paragraphs, emphasis and safe links', () => {
  const html = importer.markdownToHtml('# Notes\n\nA **bold** and *useful* note with [a link](https://example.com).');
  assert.match(html, /<h1>Notes<\/h1>/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<em>useful<\/em>/);
  assert.match(html, /href="https:\/\/example\.com"/);
});

test('converts Markdown lists, quotations, code fences and images to safe placeholders', () => {
  const html = importer.markdownToHtml('- First\n- Second\n\n> Quoted\n\n```js\nalert(1)\n```\n\n![diagram](diagram.png)');
  assert.match(html, /<ul><li>First<\/li><li>Second<\/li><\/ul>/);
  assert.match(html, /<blockquote>/);
  assert.match(html, /<pre><code>alert\(1\)<\/code><\/pre>/);
  assert.match(html, /\[Image: diagram\]/);
  assert.doesNotMatch(html, /<img|src=/);
});

test('escapes raw HTML and script-like input rather than importing it as markup', () => {
  const html = importer.markdownToHtml('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>');
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /&lt;img/);
  assert.doesNotMatch(html, /<script>|<img/i);
});

test('converts plain text into paragraphs and enforces the import size limit', () => {
  assert.equal(importer.textToHtml('First\n\nSecond'), '<p>First</p><p>Second</p>');
  assert.throws(() => importer.markdownToHtml('x'.repeat(importer.MAX_IMPORT_CHARS + 1)), /2 MB or smaller/);
});
