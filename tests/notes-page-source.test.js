'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MAX_PAGE_SOURCE_CONTENT_CHARS,
  createNotesPageSourceSnapshot,
  formatNotesPageSource
} = require('../src/notes-page-source');

function samplePage(overrides = {}) {
  return {
    id: 'page-1',
    title: 'Meeting notes',
    format: 'html',
    content: '<h1>Meeting notes</h1><p>Keep this as text.</p>',
    parentPageId: null,
    order: 2,
    createdAt: '2026-12-13T10:00:00.000Z',
    updatedAt: '2026-12-13T10:30:00.000Z',
    tags: ['Work', 'Planning'],
    reminderAt: null,
    backgroundColor: '#ffffff',
    backgroundPattern: 'dots-small',
    permissions: [{ principalId: 'private-person@example.test', role: 'viewer' }],
    inkStrokes: [{ points: [[0, 0], [1, 1]] }],
    attachments: [{
      id: 'attachment-1',
      fileName: 'agenda.png',
      mimeType: 'image/png',
      sizeBytes: 128,
      sha256: 'a'.repeat(64),
      dataBase64: 'private-attachment-bytes',
      localPath: '/private/local/path/agenda.png'
    }],
    versions: [{
      id: 'version-1',
      title: 'Earlier title',
      createdAt: '2026-12-12T09:00:00.000Z',
      format: 'html',
      content: 'private-older-page-content'
    }],
    ...overrides
  };
}

test('creates a useful page source snapshot without exposing local secrets or attachment bytes', () => {
  const page = samplePage();
  const snapshot = createNotesPageSourceSnapshot({
    notebook: { title: 'Work', permissions: [{ principalId: 'private-owner@example.test' }] },
    section: { title: 'Meetings', permissions: [] },
    page
  });

  assert.equal(snapshot.format, 'brightdesk-notes-page-source');
  assert.equal(snapshot.location.notebookTitle, 'Work');
  assert.equal(snapshot.location.sectionTitle, 'Meetings');
  assert.equal(snapshot.page.title, 'Meeting notes');
  assert.deepEqual(snapshot.page.tags, ['Work', 'Planning']);
  assert.equal(snapshot.accessRuleCounts.notebook, 1);
  assert.equal(snapshot.drawing.strokeCount, 1);
  assert.deepEqual(snapshot.attachments[0], {
    id: 'attachment-1',
    fileName: 'agenda.png',
    mimeType: 'image/png',
    sizeBytes: 128,
    sha256: 'a'.repeat(64)
  });
  assert.equal(snapshot.versions.count, 1);
  assert.equal(snapshot.versions.entries[0].title, 'Earlier title');

  const output = formatNotesPageSource(snapshot);
  assert.match(output, /Meeting notes/);
  assert.match(output, /agenda\.png/);
  assert.doesNotMatch(output, /private-person@example\.test|private-owner@example\.test|private-attachment-bytes|private\/local\/path|private-older-page-content/);
});

test('limits displayed content without modifying the saved page', () => {
  const content = 'x'.repeat(MAX_PAGE_SOURCE_CONTENT_CHARS) + 'DO-NOT-DISPLAY';
  const page = samplePage({ content });
  const snapshot = createNotesPageSourceSnapshot({ page });

  assert.equal(snapshot.content.characterCount, content.length);
  assert.equal(snapshot.content.value.length, MAX_PAGE_SOURCE_CONTENT_CHARS);
  assert.equal(snapshot.content.truncated, true);
  assert.equal(page.content, content);
  assert.equal(snapshot.content.value.includes('DO-NOT-DISPLAY'), false);
});

test('does not report normal page content as truncated', () => {
  const page = samplePage({ content: 'A short saved note.' });
  const snapshot = createNotesPageSourceSnapshot({ page });
  assert.equal(snapshot.content.truncated, false);
  assert.equal(snapshot.content.value, page.content);
});

test('rejects a missing or invalid page instead of generating an empty source view', () => {
  assert.throws(() => createNotesPageSourceSnapshot(), /A Notes page is required/);
  assert.throws(() => createNotesPageSourceSnapshot({ page: [] }), /A Notes page is required/);
});

test('formats only a recognised versioned Brightdesk page source snapshot', () => {
  assert.throws(() => formatNotesPageSource({}), /snapshot is invalid/);
  const snapshot = createNotesPageSourceSnapshot({ page: samplePage() });
  const formatted = formatNotesPageSource(snapshot);
  assert.equal(JSON.parse(formatted).format, 'brightdesk-notes-page-source');
});
