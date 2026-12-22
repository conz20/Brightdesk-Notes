// The Print page itself is tested in Brightdesk-Printing. Here: this product has that page, unchanged, and only that one.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('the preview tool is the checked copy that its notes describe', () => {
  const folder = path.join(__dirname, '..', 'src', 'frame', 'pdfjs');
  const notes = JSON.parse(fs.readFileSync(path.join(folder, 'UPSTREAM.json'), 'utf8'));
  assert.equal(notes.licence, 'Apache-2.0');
  const { createHash } = require('node:crypto');
  for (const [file, digest] of Object.entries(notes.files)) {
    assert.equal(
      createHash('sha512')
        .update(fs.readFileSync(path.join(folder, file)))
        .digest('base64')
        .slice(0, 40),
      digest,
      file
    );
  }
  assert.ok(fs.existsSync(path.join(folder, 'LICENSE')));
});

test('every picture the File area names exists', () => {
  const folder = path.join(__dirname, '..', 'src');
  const area = fs.readFileSync(path.join(folder, 'frame', 'file-area.js'), 'utf8');
  const known = new Set([...area.slice(area.indexOf('const PATHS'), area.indexOf('const STYLES')).matchAll(/^ {4}(\w+): '/gm)].map(match => match[1]));
  assert.ok(known.size > 20);
  const files = [
    area,
    ...fs
      .readdirSync(folder)
      .filter(name => /(-window|-print-layouts|-file)\.js$/.test(name))
      .map(name => fs.readFileSync(path.join(folder, name), 'utf8'))
  ];
  const asked = files.flatMap(text => [...text.matchAll(/drawing: '(\w+)'/g)].map(match => match[1]));
  assert.deepEqual(
    asked.filter(name => !known.has(name)),
    []
  );
});

test('the shared Print page is the unchanged copy from Brightdesk-Printing', () => {
  const { createHash } = require('node:crypto');
  const src = path.join(__dirname, '..', 'src');
  const { source, files } = JSON.parse(fs.readFileSync(path.join(src, 'vendor', 'printing-vendored.json'), 'utf8'));
  assert.match(source, /^[0-9a-f]{40}$/);
  assert.ok(Object.keys(files).length >= 9);
  for (const [file, digest] of Object.entries(files))
    assert.equal(createHash('sha256').update(fs.readFileSync(path.join(src, 'vendor', file))).digest('hex'), digest, file);
  // One Print page only: the product keeps no copy of its own.
  for (const old of ['print-service.js', 'print-settings.js']) assert.equal(fs.existsSync(path.join(src, 'frame', old)), false, old);
  const page = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
  const order = ['desktop/print-settings.js', 'desktop/print-page.js', 'frame/file-area.js'].map(file => page.indexOf(file));
  assert.ok(order[0] > 0 && order[0] < order[1] && order[1] < order[2], 'the shared Print page loads before the File area');
});

test('the hint of an empty note is never printed', () => {
  const styles = fs.readFileSync(path.join(__dirname, '..', 'src', 'styles.css'), 'utf8');
  assert.match(styles, /@media print\{\.notes-rich-editor:empty::?before\{content:none!important\}\}/);
});
