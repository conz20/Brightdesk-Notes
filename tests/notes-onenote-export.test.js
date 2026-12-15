'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  createOneNoteExportManifest,
  serialiseOneNoteExportManifest,
  OneNoteExportPlanningError
} = require('../src/notes-onenote-export');

const UUIDS = Array.from({ length: 80 }, (_, index) =>
  '10000000-0000-4000-8000-' + String(index + 1).padStart(12, '0')
);

function createIdFactory() {
  let index = 0;
  return () => UUIDS[index++];
}

function createPage(id, title, parentPageId = null, content = '<p>Example note.</p>') {
  return {
    id,
    title,
    content,
    format: 'html',
    parentPageId,
    order: 0,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-02T11:00:00.000Z',
    tags: [],
    reminderAt: null,
    backgroundColor: '#ffffff',
    backgroundPattern: 'none',
    inkStrokes: [],
    attachments: [],
    versions: [],
    permissions: []
  };
}

function createNotebook(overrides = {}) {
  return {
    id: 'brightdesk-notebook',
    title: 'Research notebook',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-02T11:00:00.000Z',
    color: '#287fa5',
    sectionGroups: [{
      id: 'brightdesk-group',
      title: 'Projects',
      order: 0,
      sourceMetadata: {
        sourceGroupPath: ['Work', 'Projects'],
        sourceGroups: [
          { id: 'source-work', title: 'Work', order: 0 },
          { id: 'source-projects', title: 'Projects', order: 1 }
        ]
      }
    }],
    sections: [{
      id: 'brightdesk-section',
      title: 'Planning',
      groupId: 'brightdesk-group',
      order: 0,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-02T11:00:00.000Z',
      pages: [
        createPage('page-root', 'Overview', null, '<p>Hello <strong>OneNote</strong>.</p>'),
        createPage('page-child', 'Design', 'page-root', '<p>Second level.</p>'),
        createPage('page-grandchild', 'Details', 'page-child', '<p>Third level.</p>')
      ]
    }],
    ...overrides
  };
}

function plannerOptions(overrides = {}) {
  return {
    createId: createIdFactory(),
    sanitizeHtml: html => String(html).replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, ''),
    ...overrides
  };
}


test('serialises the shared manifest fixture used by the native Rust contract tests', () => {
  const fixturePath = path.join(__dirname, 'fixtures', 'onenote-export-manifest-v1.json');
  const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
  const encoded = serialiseOneNoteExportManifest(fixture);
  const parsed = JSON.parse(encoded);

  assert.equal(parsed.schemaVersion, 1);
  assert.deepEqual(parsed.formatProfile, {
    id: 'microsoft-onenote-desktop',
    msOnestoreRevision: '13.3',
    msOneRevision: '3.4'
  });
  assert.equal(parsed.notebook.title, 'Research notebook');
  assert.equal(parsed.sectionGroups.length, 1);
  assert.equal(parsed.sections.length, 1);
  assert.deepEqual(parsed.sections[0].pages.map(page => page.pageLevel), [1, 2]);
  assert.equal(parsed.sections[0].pages[1].parentExportId, parsed.sections[0].pages[0].exportId);
  assert.deepEqual(parsed.sections[0].pages[0].blocks[0].runs[0], {
    start: 6,
    end: 13,
    bold: true,
    italic: false,
    underline: false,
    strikethrough: false,
    superscript: false,
    subscript: false,
    link: null
  });
});

test('maps the Brightdesk notebook, groups, sections and nested pages to the typed export manifest', () => {
  const manifest = createOneNoteExportManifest(createNotebook(), plannerOptions());

  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.notebook.title, 'Research notebook');
  assert.equal(manifest.sections.length, 1);
  assert.equal(manifest.sections[0].title, 'Planning');
  assert.equal(manifest.sectionGroups.length, 2);
  assert.deepEqual(manifest.sectionGroups.map(group => group.title), ['Work', 'Projects']);
  assert.equal(manifest.sections[0].groupId, manifest.sectionGroups[1].exportId);
  assert.deepEqual(manifest.sections[0].pages.map(page => page.pageLevel), [1, 2, 3]);
  assert.equal(manifest.sections[0].pages[2].parentExportId, manifest.sections[0].pages[1].exportId);
  assert.deepEqual(manifest.sections[0].pages[0].blocks[0], {
    kind: 'paragraph',
    text: 'Hello OneNote.',
    alignment: 'left',
    runs: [{
      start: 6,
      end: 13,
      bold: true,
      italic: false,
      underline: false,
      strikethrough: false,
      superscript: false,
      subscript: false,
      link: null
    }]
  });
});

test('blocks an export that contains a fourth-level page and reports its full parent path', () => {
  const notebook = createNotebook();
  notebook.sections[0].pages.push(createPage('page-four', 'More details', 'page-grandchild'));

  assert.throws(
    () => createOneNoteExportManifest(notebook, plannerOptions()),
    error => error instanceof OneNoteExportPlanningError &&
      error.code === 'page_depth_exceeded' &&
      error.affectedPaths.includes('Overview / Design / Details / More details')
  );
});

test('rejects page parents that are missing or create a cycle', () => {
  const missing = createNotebook();
  missing.sections[0].pages[1].parentPageId = 'not-present';
  assert.throws(
    () => createOneNoteExportManifest(missing, plannerOptions()),
    error => error.code === 'invalid_page_hierarchy'
  );

  const cyclic = createNotebook();
  cyclic.sections[0].pages[0].parentPageId = 'page-child';
  assert.throws(
    () => createOneNoteExportManifest(cyclic, plannerOptions()),
    error => error.code === 'invalid_page_hierarchy'
  );
});

test('includes attachment identity and integrity metadata without embedding its bytes', () => {
  const notebook = createNotebook();
  notebook.sections[0].pages[0].attachments = [{
    id: '11111111-1111-4111-8111-111111111111',
    fileName: 'diagram.png',
    mimeType: 'image/png',
    sizeBytes: 4,
    sha256: 'a'.repeat(64)
  }];

  const manifest = createOneNoteExportManifest(notebook, plannerOptions());
  const attachment = manifest.attachments[0];

  assert.equal(attachment.fileName, 'diagram.png');
  assert.equal(attachment.sizeBytes, 4);
  assert.equal(attachment.sha256, 'a'.repeat(64));
  assert.equal(attachment.relativePath, 'assets/' + attachment.exportId + '.png');
  assert.deepEqual(manifest.sections[0].pages[0].attachmentIds, [attachment.exportId]);
  assert.equal(JSON.stringify(manifest).includes('base64'), false);
});

test('reports unsupported Brightdesk page metadata instead of silently claiming preservation', () => {
  const notebook = createNotebook();
  notebook.sections[0].pages[0].tags = ['Important'];
  notebook.sections[0].pages[0].reminderAt = '2026-12-05T10:00:00.000Z';
  notebook.sections[0].pages[0].inkStrokes = [{ points: [[0, 0], [1, 1]] }];
  notebook.sections[0].pages[0].versions = [{ id: 'version-1' }];

  const manifest = createOneNoteExportManifest(notebook, plannerOptions());
  const codes = new Set(manifest.warnings.map(warning => warning.code));

  assert.ok(codes.has('page_tags_not_exported'));
  assert.ok(codes.has('page_reminder_not_exported'));
  assert.ok(codes.has('page_ink_not_exported'));
  assert.ok(codes.has('page_versions_not_exported'));
});

test('rejects unsafe HTML even if the sanitizer returns it unchanged', () => {
  const notebook = createNotebook();
  notebook.sections[0].pages[0].content = '<script>alert(1)</script>';

  assert.throws(
    () => createOneNoteExportManifest(notebook, plannerOptions({ sanitizeHtml: html => html })),
    /unsafe active content/i
  );
});

test('rejects malformed attachment metadata and aggregate attachment overages', () => {
  const invalid = createNotebook();
  invalid.sections[0].pages[0].attachments = [{
    id: 'not-a-uuid',
    fileName: '../bad.png',
    mimeType: 'image/png',
    sizeBytes: 1,
    sha256: 'a'.repeat(64)
  }];
  assert.throws(
    () => createOneNoteExportManifest(invalid, plannerOptions()),
    /attachment has invalid identity, name/i
  );

  const excessive = createNotebook();
  excessive.sections[0].pages[0].attachments = Array.from({ length: 101 }, (_, index) => ({
    id: '20000000-0000-4000-8000-' + String(index + 1).padStart(12, '0'),
    fileName: 'file-' + index + '.bin',
    mimeType: 'application/octet-stream',
    sizeBytes: 1,
    sha256: 'b'.repeat(64)
  }));
  assert.throws(
    () => createOneNoteExportManifest(excessive, plannerOptions()),
    /exceeds the 20 attachment export limit/i
  );
});


test('keeps distinct same-named Brightdesk section groups separate', () => {
  const notebook = createNotebook();
  notebook.sectionGroups.push({
    id: 'brightdesk-group-duplicate-name',
    title: 'Projects',
    order: 1
  });
  notebook.sections[0].groupId = 'brightdesk-group-duplicate-name';

  const manifest = createOneNoteExportManifest(notebook, plannerOptions());
  assert.equal(manifest.sectionGroups.length, 3);
  assert.notEqual(manifest.sections[0].groupId, manifest.sectionGroups[1].exportId);
});

test('rejects duplicate source IDs across notebook, section, page and group records', () => {
  const notebook = createNotebook();
  notebook.sections[0].id = notebook.id;

  assert.throws(
    () => createOneNoteExportManifest(notebook, plannerOptions()),
    error => error instanceof OneNoteExportPlanningError &&
      error.code === 'invalid_export_manifest' &&
      /duplicate source ID/i.test(error.message)
  );
});

test('rejects invalid source timestamps before the native helper receives them', () => {
  const notebook = createNotebook();
  notebook.sections[0].pages[0].createdAt = 'tomorrow';

  assert.throws(
    () => createOneNoteExportManifest(notebook, plannerOptions()),
    error => error.code === 'invalid_export_timestamp'
  );
});


test('rejects a section-group hierarchy deeper than the OneNote writer supports', () => {
  const notebook = createNotebook({
    sectionGroups: [{
      id: 'deep-group-source',
      title: 'Level 17',
      order: 0,
      sourceMetadata: {
        sourceGroupPath: Array.from({ length: 17 }, (_, index) => 'Group ' + (index + 1)),
        sourceGroups: Array.from({ length: 17 }, (_, index) => ({
          id: 'deep-source-' + index,
          title: 'Group ' + (index + 1),
          order: index
        }))
      }
    }]
  });
  notebook.sections[0].groupId = 'deep-group-source';

  assert.throws(
    () => createOneNoteExportManifest(notebook, plannerOptions()),
    error => error.code === 'invalid_export_manifest' &&
      /hierarchy path/i.test(error.message)
  );
});


test('reconstructs distinct same-named OneNote group paths from positional identity keys', () => {
  const notebook = createNotebook();
  notebook.sectionGroups = [{
    id: 'brightdesk-research-a',
    title: 'Research',
    order: 10,
    sourceMetadata: {
      sourceGroupPath: ['Research'],
      sourceGroups: [{ id: null, title: 'Research', order: 10, identityKey: 'path:0' }]
    }
  }, {
    id: 'brightdesk-research-b',
    title: 'Research (2)',
    order: 20,
    sourceMetadata: {
      sourceGroupPath: ['Research'],
      sourceGroups: [{ id: null, title: 'Research', order: 20, identityKey: 'path:1' }]
    }
  }];
  notebook.sections = [{
    ...notebook.sections[0],
    id: 'brightdesk-section-a',
    groupId: 'brightdesk-research-a',
    pages: [createPage('page-a', 'Draft A')]
  }, {
    ...notebook.sections[0],
    id: 'brightdesk-section-b',
    title: 'Analysis',
    groupId: 'brightdesk-research-b',
    pages: [createPage('page-b', 'Draft B')]
  }];

  const manifest = createOneNoteExportManifest(notebook, plannerOptions());

  assert.equal(manifest.sectionGroups.length, 2);
  assert.deepEqual(manifest.sectionGroups.map(group => group.title), ['Research', 'Research']);
  assert.notEqual(manifest.sectionGroups[0].exportId, manifest.sectionGroups[1].exportId);
  assert.notEqual(manifest.sections[0].groupId, manifest.sections[1].groupId);
});
