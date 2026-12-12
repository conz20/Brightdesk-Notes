'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseJoplinArchive, createImportSession } = require('../src/notes-joplin-import');

function tarHeader(name, size, type = '0') {
  const header = Buffer.alloc(512);
  header.write(name, 0, 100, 'utf8');
  header.write('0000644\0', 100, 8, 'ascii');
  header.write('0000000\0', 108, 8, 'ascii');
  header.write('0000000\0', 116, 8, 'ascii');
  header.write(size.toString(8).padStart(11, '0') + '\0', 124, 12, 'ascii');
  header.write('00000000000\0', 136, 12, 'ascii');
  header.fill(0x20, 148, 156);
  header.write(type, 156, 1, 'ascii');
  header.write('ustar\0', 257, 6, 'ascii');
  header.write('00', 263, 2, 'ascii');
  const checksum = header.reduce((sum, byte) => sum + byte, 0);
  header.write(checksum.toString(8).padStart(6, '0') + '\0 ', 148, 8, 'ascii');
  return header;
}

function makeTar(entries) {
  const chunks = [];
  for (const entry of entries) {
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data || '', 'utf8');
    chunks.push(tarHeader(entry.name, data.length, entry.type || '0'), data);
    const padding = (512 - (data.length % 512)) % 512;
    if (padding) chunks.push(Buffer.alloc(padding));
  }
  chunks.push(Buffer.alloc(1024));
  return Buffer.concat(chunks);
}

function item(id, type, title, body = '', metadata = {}) {
  const lines = [title, '', body, '', `id: ${id}`, `type_: ${type}`];
  for (const [key, value] of Object.entries(metadata)) lines.push(`${key}: ${value}`);
  return { name: `${id}.md`, data: lines.join('\n') + '\n' };
}

test('imports a Joplin archive into notebook, section and page groups', () => {
  const notebookId = 'a'.repeat(32);
  const workId = 'b'.repeat(32);
  const meetingId = 'c'.repeat(32);
  const noteId = 'd'.repeat(32);
  const archive = makeTar([
    item(notebookId, 2, 'Work'),
    item(workId, 2, 'Projects', '', { parent_id: notebookId }),
    item(meetingId, 2, 'Meetings', '', { parent_id: workId }),
    item(noteId, 1, 'Planning', '# Next steps\n\n- Draft the outline\n- Ask for review', { parent_id: meetingId, is_todo: '1' })
  ]);

  const result = parseJoplinArchive(archive, 'my-export.jex');
  assert.equal(result.counts.notebooks, 1);
  assert.equal(result.counts.sections, 1);
  assert.equal(result.counts.pages, 1);
  assert.equal(result.notebooks[0].title, 'Work');
  assert.equal(result.notebooks[0].sections[0].groupTitle, 'Projects');
  assert.equal(result.notebooks[0].sections[0].title, 'Meetings');
  assert.equal(result.notebooks[0].sections[0].pages[0].title, 'Planning');
  assert.match(result.notebooks[0].sections[0].pages[0].content, /Next steps/);
  assert.deepEqual(result.notebooks[0].sections[0].pages[0].tags, ['To Do']);
});

test('imports notes without folders into a notebook named after the archive', () => {
  const archive = makeTar([
    item('e'.repeat(32), 1, 'Loose note', 'Some text')
  ]);
  const result = parseJoplinArchive(archive, 'Research notes.jex');
  assert.equal(result.notebooks[0].title, 'Research notes');
  assert.equal(result.notebooks[0].sections[0].title, 'Notes');
  assert.equal(result.counts.pages, 1);
});

test('preserves Joplin tags and attaches only referenced resources', () => {
  const folderId = 'f'.repeat(32);
  const noteId = '1'.repeat(32);
  const tagId = '2'.repeat(32);
  const resourceId = '3'.repeat(32);
  const image = Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0x00]);
  const archive = makeTar([
    item(folderId, 2, 'Notebook'),
    item(noteId, 1, 'Diagram', `![Plan](:/${resourceId})`, { parent_id: folderId }),
    item(tagId, 5, 'Important'),
    item('4'.repeat(32), 6, '', '', { note_id: noteId, tag_id: tagId }),
    item(resourceId, 4, 'plan.png', '', { filename: 'plan.png', file_extension: 'png' }),
    { name: `resources/${resourceId}.png`, data: image }
  ]);
  const result = parseJoplinArchive(archive, 'Notebook.jex');
  const page = result.notebooks[0].sections[0].pages[0];
  assert.deepEqual(page.tags, ['Important']);
  assert.equal(page.resources.length, 1);
  assert.equal(page.resources[0].fileName, 'plan.png');
  assert.deepEqual(Buffer.from(page.resources[0].data), image);
});

test('rejects malformed tar checksums and truncated archives', () => {
  const valid = makeTar([item('5'.repeat(32), 1, 'Note', 'Body')]);
  const bad = Buffer.from(valid);
  bad[0] ^= 0xff;
  assert.throws(() => parseJoplinArchive(bad, 'bad.jex'), /checksum/i);
  assert.throws(() => parseJoplinArchive(valid.subarray(0, 700), 'truncated.jex'), /truncated|incomplete|archive size/i);
});

test('rejects unsafe archive paths and unsupported archive signatures', () => {
  const unsafePaths = [
    '../escape.md',
    '/absolute.md',
    'C:/escape.md',
    'folder/../escape.md',
    'folder\\..\\escape.md',
    '\\\\server\\share\\escape.md'
  ];
  for (const name of unsafePaths) {
    assert.throws(
      () => parseJoplinArchive(makeTar([{ name, data: 'x' }]), 'unsafe.jex'),
      /unsafe archive path/i,
      name
    );
  }
  assert.throws(() => parseJoplinArchive(Buffer.from('PK\u0003\u0004'), 'zip.jex'), /tar archive|archive size/i);
});

test('does not import archives without valid notes or with invalid item identifiers', () => {
  assert.throws(() => parseJoplinArchive(makeTar([item('6'.repeat(32), 2, 'Empty')]), 'empty.jex'), /no valid notes/i);
  const malformed = makeTar([{ name: 'bad.md', data: 'Bad note\n\nBody\n\nid: ../bad\ntype_: 1\n' }]);
  assert.throws(() => parseJoplinArchive(malformed, 'malformed.jex'), /valid item identifier|no valid notes/i);
});

test('rejects excessive archives and resource sizes before import planning', () => {
  const large = Buffer.alloc(60 * 1024 * 1024);
  assert.throws(() => parseJoplinArchive(large, 'large.jex'), /50 MB archive limit|archive size/i);
});

test('reports missing and unsupported resources in the import summary', () => {
  const notebookId = '7'.repeat(32);
  const noteId = '8'.repeat(32);
  const unsupportedId = '9'.repeat(32);
  const missingId = 'a'.repeat(32);
  const archive = makeTar([
    item(notebookId, 2, 'Notebook'),
    item(noteId, 1, 'Page', `![Missing](:/${missingId}) ![Unsupported](:/${unsupportedId})`, { parent_id: notebookId }),
    item(unsupportedId, 4, 'blocked.exe', '', { filename: 'blocked.exe', file_extension: 'exe' }),
    { name: `resources/${unsupportedId}.exe`, data: Buffer.from('not executable content') }
  ]);
  const result = parseJoplinArchive(archive, 'warnings.jex');
  assert.equal(result.counts.attachments, 0);
  assert.equal(result.counts.warnings.missingResources, 1);
  assert.equal(result.counts.warnings.unsupportedResources, 1);
  assert.deepEqual(result.counts.warnings.details.missingResources, [{ id: missingId, fileName: null }]);
  assert.deepEqual(result.counts.warnings.details.unsupportedResources, [{ id: unsupportedId, fileName: 'blocked.exe' }]);
});


test('reports malformed note records and unsupported item types without hiding the partial import', () => {
  const notebookId = 'd'.repeat(32);
  const goodNoteId = 'e'.repeat(32);
  const unsupportedId = 'f'.repeat(32);
  const archive = makeTar([
    item(notebookId, 2, 'Notebook'),
    item(goodNoteId, 1, 'Readable page', 'This page is intact.', { parent_id: notebookId }),
    { name: 'broken-note.md', data: 'Damaged page\n\nBody\n\nid: ../invalid\ntype_: 1\n' },
    item(unsupportedId, 77, 'Future item type')
  ]);

  const result = parseJoplinArchive(archive, 'partially-damaged.jex');
  assert.equal(result.counts.pages, 1);
  assert.equal(result.counts.warnings.skippedItems, 2);
  assert.deepEqual(result.counts.warnings.details.skippedItems, [
    { path: 'broken-note.md', reason: 'The item metadata or ID could not be parsed.' },
    { path: unsupportedId + '.md', reason: 'Unsupported Joplin item type 77.' }
  ]);
});



test('rejects partially numeric and decimal Joplin item type metadata', () => {
  const notebookId = 'a'.repeat(32);
  const validNoteId = 'b'.repeat(32);
  const partialTypeId = 'c'.repeat(32);
  const decimalTypeId = 'd'.repeat(32);
  const partialType = item(partialTypeId, 1, 'Misclassified prefix', 'Must be skipped.');
  const decimalType = item(decimalTypeId, 1, 'Misclassified decimal', 'Must also be skipped.');
  partialType.data = partialType.data.replace('type_: 1', 'type_: 1junk');
  decimalType.data = decimalType.data.replace('type_: 1', 'type_: 1.5');

  const archive = makeTar([
    item(notebookId, 2, 'Notebook'),
    item(validNoteId, 1, 'Valid page', 'Keep this page.', { parent_id: notebookId }),
    partialType,
    decimalType
  ]);
  const result = parseJoplinArchive(archive, 'strict-types.jex');

  assert.equal(result.counts.pages, 1);
  assert.equal(result.counts.warnings.skippedItems, 2);
  assert.deepEqual(result.counts.warnings.details.skippedItems, [
    { path: partialTypeId + '.md', reason: 'The item metadata or ID could not be parsed.' },
    { path: decimalTypeId + '.md', reason: 'The item metadata or ID could not be parsed.' }
  ]);
});


test('rejects duplicate Joplin metadata keys and duplicate item/resource identifiers', () => {
  const notebookId = '1'.repeat(32);
  const validNoteId = '2'.repeat(32);
  const duplicateTypeId = '3'.repeat(32);
  const duplicateType = item(duplicateTypeId, 1, 'Ambiguous item', 'Must be skipped.');
  duplicateType.data = duplicateType.data.replace('type_: 1', 'type_: 1\ntype_: 2');
  const archive = makeTar([
    item(notebookId, 2, 'Notebook'),
    item(validNoteId, 1, 'Valid page', 'Keep this page.', { parent_id: notebookId }),
    duplicateType
  ]);
  const result = parseJoplinArchive(archive, 'duplicate-metadata.jex');
  assert.equal(result.counts.pages, 1);
  assert.equal(result.counts.warnings.skippedItems, 1);
  assert.deepEqual(result.counts.warnings.details.skippedItems, [
    { path: duplicateTypeId + '.md', reason: 'The item metadata or ID could not be parsed.' }
  ]);

  const duplicateItemId = '4'.repeat(32);
  assert.throws(() => parseJoplinArchive(makeTar([
    item(duplicateItemId, 2, 'Notebook'),
    item(duplicateItemId, 1, 'Conflicting note', 'Duplicate ID')
  ]), 'duplicate-items.jex'), /Duplicate Joplin item ID/i);

  const resourceId = '5'.repeat(32);
  const noteId = '6'.repeat(32);
  const imageBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.throws(() => parseJoplinArchive(makeTar([
    item(notebookId, 2, 'Notebook'),
    item(noteId, 1, 'Page', '![Image](:/' + resourceId + ')', { parent_id: notebookId }),
    item(resourceId, 4, 'image.png', '', { filename: 'image.png', file_extension: 'png' }),
    { name: 'resources/' + resourceId + '.png', data: imageBytes },
    { name: 'resources/' + resourceId + '.jpg', data: imageBytes }
  ]), 'duplicate-resources.jex'), /Duplicate Joplin resource ID/i);
});

test('converts Joplin Markdown tables into Brightdesk table markup', () => {
  const notebookId = 'b'.repeat(32);
  const noteId = 'c'.repeat(32);
  const archive = makeTar([
    item(notebookId, 2, 'Research'),
    item(noteId, 1, 'Comparison', '| Topic | Status |\n| --- | :---: |\n| Draft | Ready |', { parent_id: notebookId })
  ]);
  const page = parseJoplinArchive(archive, 'research.jex').notebooks[0].sections[0].pages[0];
  assert.match(page.content, /<table><thead>/);
  assert.match(page.content, /<th>Topic<\/th>/);
  assert.match(page.content, /<td>Draft<\/td>/);
  assert.match(page.content, /<td>Ready<\/td>/);
});


test('reports raster resources whose bytes do not match their filename extension', () => {
  const notebookId = 'a'.repeat(32);
  const noteId = 'b'.repeat(32);
  const resourceId = 'c'.repeat(32);
  const archive = makeTar([
    item(notebookId, 2, 'Notebook'),
    item(noteId, 1, 'Picture', `![Not a PNG](:/${resourceId})`, { parent_id: notebookId }),
    item(resourceId, 4, 'not-a-png.png', '', { filename: 'not-a-png.png', file_extension: 'png' }),
    { name: `resources/${resourceId}.png`, data: Buffer.from('this is not a PNG image') }
  ]);
  const result = parseJoplinArchive(archive, 'invalid-image.jex');
  assert.equal(result.counts.attachments, 0);
  assert.equal(result.counts.warnings.unsupportedResources, 1);
});


test('supports cancelling an in-progress Joplin import session', () => {
  const session = createImportSession();
  assert.equal(session.cancelled, false);
  assert.doesNotThrow(() => session.throwIfCancelled());

  session.cancel();
  assert.equal(session.cancelled, true);
  assert.throws(() => session.throwIfCancelled(), error =>
    error.name === 'AbortError' && /cancelled/i.test(error.message)
  );
});
