'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { markdownToHtml, htmlToMarkdown, MAX_MARKDOWN_CHARACTERS } = require('../src/notes-markdown');

test('imports Markdown headings, paragraphs and inline formatting into safe HTML', () => {
  const html = markdownToHtml('# Meeting notes\n\nA **bold** and *useful* note with ~~old~~ text and `code`.');

  assert.match(html, /<h1>Meeting notes<\/h1>/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<em>useful<\/em>/);
  assert.match(html, /<del>old<\/del>/);
  assert.match(html, /<code>code<\/code>/);
});

test('treats raw HTML and unsafe links as literal text, never active markup', () => {
  const html = markdownToHtml('<script>alert(1)</script>\n\n[bad](javascript:alert(1))');

  assert.doesNotMatch(html, /<script|javascript:/i);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /\[bad\]/);
});

test('imports fenced code, blockquotes and horizontal rules', () => {
  const html = markdownToHtml('> A quoted thought\n> on two lines\n\n```js\nconst x = 1;\n```\n\n---');

  assert.match(html, /<blockquote>/);
  assert.match(html, /<pre><code[^>]*>const x = 1;/);
  assert.match(html, /<hr>/);
});

test('imports ordered, unordered and task lists without active form controls', () => {
  const html = markdownToHtml('- [ ] Draft\n- [x] Review\n\n1. First\n2. Second');

  assert.match(html, /<ul>/);
  assert.match(html, /☐ Draft/);
  assert.match(html, /☑ Review/);
  assert.match(html, /<ol>/);
  assert.match(html, /<li>First<\/li>/);
  assert.doesNotMatch(html, /<input|checkbox/i);
});

test('imports simple GitHub-flavoured tables with escaped cells', () => {
  const html = markdownToHtml('| Name | Detail |\n| --- | --- |\n| Notes | A & B |');

  assert.match(html, /<table><thead>/);
  assert.match(html, /<th>Name<\/th>/);
  assert.match(html, /A &amp; B/);
});

test('rejects Markdown input above the documented source limit', () => {
  assert.throws(() => markdownToHtml('x'.repeat(MAX_MARKDOWN_CHARACTERS + 1)), /size limit/i);
});

test('exports safe HTML structure to Markdown and preserves tables, lists and links', () => {
  const markdown = htmlToMarkdown(
    '<h1>Plan</h1><p>Use <strong>bold</strong>, <em>care</em> and <a href="https://example.com/path">the guide</a>.</p>' +
    '<ul><li>One</li><li>Two</li></ul><table><tbody><tr><th>Key</th><th>Value</th></tr><tr><td>A</td><td>B</td></tr></tbody></table>'
  );

  assert.match(markdown, /^# Plan/m);
  assert.match(markdown, /\*\*bold\*\*/);
  assert.match(markdown, /\*care\*/);
  assert.match(markdown, /\[the guide\]\(https:\/\/example\.com\/path\)/);
  assert.match(markdown, /- One/);
  assert.match(markdown, /- Two/);
  assert.match(markdown, /\| Key \| Value \|/);
  assert.match(markdown, /\| --- \| --- \|/);
  assert.match(markdown, /\| A \| B \|/);
});

test('exports diagram source as a fenced block without generated SVG previews', () => {
  const markdown = htmlToMarkdown(
    '<pre class="notes-diagram-source" data-notes-diagram="1">flowchart TD\nA[Start] --&gt; B[Done]</pre>'
  );

  assert.match(markdown, /```brightdesk-diagram/);
  assert.match(markdown, /A\[Start\] --> B\[Done\]/);
  assert.doesNotMatch(markdown, /<svg|data-notes-diagram-render/);
});

test('exports accessible equation source instead of flattened presentation symbols', () => {
  const markdown = htmlToMarkdown(
    '<p>Result: <span class="notes-equation" role="math" aria-label="Equation: x^2 + \\frac{a}{b}" contenteditable="false">x<sup>2</sup></span></p>',
    { equationLabelPrefix: 'Equation: ' }
  );

  assert.match(markdown, /x\^2 \+ \\frac\{a\}\{b\}/);
});

test('exports links only when the URL scheme is safe', () => {
  const markdown = htmlToMarkdown('<p><a href="javascript:alert(1)">unsafe</a> <a href="mailto:hello@example.com">email</a></p>');

  assert.doesNotMatch(markdown, /javascript:/i);
  assert.match(markdown, /email/);
});

test('creates a stable, bounded content fingerprint for imported Markdown edit detection', () => {
  const fingerprint = content => {
    const { contentFingerprint } = require('../src/notes-markdown');
    return contentFingerprint(content);
  };
  assert.equal(fingerprint('<p>same</p>'), fingerprint('<p>same</p>'));
  assert.notEqual(fingerprint('<p>same</p>'), fingerprint('<p>edited</p>'));
  assert.notEqual(fingerprint('<p>same</p>'), fingerprint('<p>same</p> '));
  assert.match(fingerprint('content'), /^7:[a-f0-9]{32}$/);
});

test('rejects HTML-to-Markdown input above the documented source limit', () => {
  assert.throws(() => htmlToMarkdown('<p>' + 'x'.repeat(MAX_MARKDOWN_CHARACTERS + 1) + '</p>'), /size limit/i);
});

test('preserves underscores inside identifiers instead of treating them as emphasis', () => {
  const html = markdownToHtml('Names such as foo_bar_baz and account_id stay intact.');
  assert.match(html, /foo_bar_baz/);
  assert.match(html, /account_id/);
  assert.doesNotMatch(html, /<em>/);
});

test('marks exported Brightdesk diagram fences for validated restoration on import', () => {
  const html = markdownToHtml([
    '```brightdesk-diagram',
    'flowchart TD',
    'A[Start] --> B[Done]',
    '```'
  ].join('\n'));
  assert.match(html, /class="language-brightdesk-diagram"/);
  assert.match(html, /flowchart TD/);
  assert.match(html, /A\[Start\] --&gt; B\[Done\]/);
});
