const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = path.join(__dirname, '../src');

test('the styles of Brightdesk Notes use only colours that change with light and dark', () => {
  // These three stay the same in dark, so words written with them cannot be read there.
  for (const file of ['notes-more.css', 'notes-window.css', 'note-page.css']) {
    const wrong = fs.readFileSync(path.join(src, file), 'utf8').match(/var\(--bd-(?:ink|line|page)[,)]/g);
    assert.equal(wrong, null, `${file} uses ${wrong}; use --bd-ink2, --bd-rule or --bd-field`);
  }
});
