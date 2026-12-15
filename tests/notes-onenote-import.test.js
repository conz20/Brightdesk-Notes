'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { createOneNoteImportPlan } = require('../src/notes-onenote-import');
const { createOneNoteExportManifest } = require('../src/notes-onenote-export');

function helperResponse(entries, warnings = [], title = 'Research notebook') {
  return {
    protocolVersion: 1,
    status: 'ok',
    result: { kind: 'notebook', title, entries, attachments: [] },
    warnings
  };
}

function section(id, title, pages, extra = {}) {
  return { kind: 'section', id, title, pages, ...extra };
}

function page(id, title, level, blocks = [], extra = {}) {
  return {
    id, title, level, createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-02T11:00:00Z', author: null, blocks, ...extra
  };
}

function paragraph(text, runs = [], tags = []) {
  return { kind: 'paragraph', text, alignment: 'left', runs, tags };
}

function deterministicOptions() {
  let id = 0;
  return {
    ownerId: 'local-owner',
    now: () => '2026-12-14T00:00:00.000Z',
    createId: () => 'generated-' + (++id)
  };
}

test('creates a new local notebook with nested section groups and section order preserved', () => {
  const response = helperResponse([
    {
      kind: 'sectionGroup', id: 'group-1', title: 'Work',
      entries: [
        section('section-1', 'Planning', [page('page-1', 'Roadmap', 0, [paragraph('First')])]),
        {
          kind: 'sectionGroup', id: 'group-2', title: '2026',
          entries: [section('section-2', 'Delivery', [page('page-2', 'Release plan', 0, [paragraph('Second')])])]
        }
      ]
    },
    section('section-3', 'Personal', [page('page-3', 'Notes', 0, [paragraph('Third')])])
  ]);
  const sourceBefore = JSON.stringify(response);

  const result = createOneNoteImportPlan(response, deterministicOptions());
  const notebook = result.workspace.notebooks[0];

  assert.equal(notebook.title, 'Research notebook');
  assert.equal(notebook.sourceMetadata.provider, 'onenote');
  assert.equal(notebook.sourceMetadata.sourceFormat, 'one');
  assert.equal(notebook.sections.length, 3);
  assert.deepEqual(notebook.sections.map(item => item.title), ['Planning', 'Delivery', 'Personal']);
  assert.deepEqual(notebook.sectionGroups.map(item => item.title), ['Work', 'Work / 2026']);
  assert.equal(notebook.sectionGroups[0].sourceMetadata.sourceGroups[0].id, 'group-1');
  assert.deepEqual(notebook.sectionGroups[1].sourceMetadata.sourceGroups.map(item => item.id), ['group-1', 'group-2']);
  assert.equal(notebook.sections[0].sourceMetadata.sourceId, 'section-1');
  assert.deepEqual(notebook.sections[1].sourceMetadata.sourceGroups.map(item => item.id), ['group-1', 'group-2']);
  assert.equal(notebook.sections[0].pages[0].sourceMetadata.sourceId, 'page-1');
  assert.equal(notebook.sections[0].pages[0].sourceMetadata.sourceLevel, 0);
  assert.equal(notebook.sections[0].groupId, notebook.sectionGroups[0].id);
  assert.equal(notebook.sections[1].groupId, notebook.sectionGroups[1].id);
  assert.equal(notebook.sections[2].groupId, null);
  assert.equal(result.workspace.activeSectionId, notebook.sections[0].id);
  assert.equal(result.workspace.activePageId, notebook.sections[0].pages[0].id);
  assert.equal(JSON.stringify(response), sourceBefore);
});

test('keeps literal path separators in group names distinct from nested group paths', () => {
  const response = helperResponse([
    {
      kind: 'sectionGroup', id: 'literal', title: 'Work / 2026',
      entries: [section('section-literal', 'Literal path label', [page('page-literal', 'Literal', 0)])]
    },
    {
      kind: 'sectionGroup', id: 'nested-parent', title: 'Work',
      entries: [{
        kind: 'sectionGroup', id: 'nested-child', title: '2026',
        entries: [section('section-nested', 'Nested path label', [page('page-nested', 'Nested', 0)])]
      }]
    }
  ]);

  const result = createOneNoteImportPlan(response, deterministicOptions());
  const notebook = result.workspace.notebooks[0];
  const literalSection = notebook.sections.find(item => item.title === 'Literal path label');
  const nestedSection = notebook.sections.find(item => item.title === 'Nested path label');

  assert.equal(notebook.sectionGroups.length, 2);
  assert.notEqual(literalSection.groupId, nestedSection.groupId);
  const literalGroup = notebook.sectionGroups.find(group => group.id === literalSection.groupId);
  const nestedGroup = notebook.sectionGroups.find(group => group.id === nestedSection.groupId);
  assert.notEqual(literalGroup.title, nestedGroup.title);
  assert.ok(notebook.sectionGroups.some(group => group.id === literalSection.groupId));
  assert.ok(notebook.sectionGroups.some(group => group.id === nestedSection.groupId));
});

test('preserves page nesting levels by linking descendants only to earlier pages in the same section', () => {
  const response = helperResponse([
    section('section-1', 'General', [
      page('p1', 'Parent', 0, [paragraph('Parent')]),
      page('p2', 'Child', 1, [paragraph('Child')]),
      page('p3', 'Grandchild', 2, [paragraph('Grandchild')]),
      page('p4', 'Another root', 0, [paragraph('Root')])
    ])
  ]);
  const result = createOneNoteImportPlan(response, deterministicOptions());
  const pages = result.workspace.notebooks[0].sections[0].pages;
  assert.equal(pages[0].parentPageId, null);
  assert.equal(pages[1].parentPageId, pages[0].id);
  assert.equal(pages[2].parentPageId, pages[1].id);
  assert.equal(pages[3].parentPageId, null);
});

test('flattens impossible page-level jumps safely and returns a visible warning', () => {
  const response = helperResponse([
    section('section-1', 'General', [
      page('p1', 'First', 0, [paragraph('First')]),
      page('p2', 'Jumped child', 4, [paragraph('Child')])
    ])
  ]);
  const result = createOneNoteImportPlan(response, deterministicOptions());
  const pages = result.workspace.notebooks[0].sections[0].pages;
  assert.equal(pages[1].parentPageId, pages[0].id);
  assert.ok(result.warnings.some(item => item.code === 'page_level_adjusted'));
});

test('converts rich-text runs to escaped and allow-listed HTML with safe links only', () => {
  const response = helperResponse([
    section('section-1', 'General', [
      page('p1', 'Formatting', 0, [
        paragraph('A <draft> & B', [
          { start: 0, end: 1, bold: true, italic: false, underline: false, strikethrough: false, superscript: false, subscript: false, link: null },
          { start: 2, end: 9, bold: false, italic: true, underline: false, strikethrough: false, superscript: false, subscript: false, link: 'https://example.com/notes' },
          { start: 10, end: 11, bold: false, italic: false, underline: true, strikethrough: false, superscript: false, subscript: false, link: 'javascript:alert(1)' }
        ], [{ label: 'Review', status: 'active' }])
      ])
    ])
  ]);
  const result = createOneNoteImportPlan(response, deterministicOptions());
  const pageRecord = result.workspace.notebooks[0].sections[0].pages[0];
  assert.match(pageRecord.content, /&lt;draft&gt;<\/em><\/a> <u>&amp;/);
  assert.match(pageRecord.content, /<strong>A<\/strong>/);
  assert.match(pageRecord.content, /<a href="https:\/\/example\.com\/notes"/);
  assert.doesNotMatch(pageRecord.content, /javascript:/i);
  assert.deepEqual(pageRecord.tags, ['Review']);
  assert.equal(pageRecord.format, 'html');
});

test('keeps the page-tag collection bounded and warns when source tags exceed the Notes limit', () => {
  const blocks = Array.from({ length: 40 }, (_, index) =>
    paragraph('Line ' + index, [], [{ label: 'Tag ' + index, status: 'active' }])
  );
  const response = helperResponse([
    section('section-1', 'General', [page('p1', 'Many tags', 0, blocks)])
  ]);
  const result = createOneNoteImportPlan(response, deterministicOptions());
  const importedPage = result.workspace.notebooks[0].sections[0].pages[0];
  assert.equal(importedPage.tags.length, 20);
  assert.equal(new Set(importedPage.tags).size, 20);
  assert.equal(result.warnings.filter(item => item.code === 'tag_limit_or_empty_tag').length, 1);
});

test('converts bounded OneNote tables and unknown blocks to visible content with warnings', () => {
  const response = helperResponse([
    section('section-1', 'General', [
      page('p1', 'Table and unsupported', 0, [
        { kind: 'table', rows: [['Name', 'Value'], ['A & B', '<unsafe>']] },
        { kind: 'unknown', description: 'A handwriting object was not converted.' }
      ])
    ])
  ], [{ scope: 'page', pageId: 'p1', pageTitle: 'Table and unsupported', code: 'parser_warning', message: 'A recoverable parser warning.' }]);
  const result = createOneNoteImportPlan(response, deterministicOptions());
  const content = result.workspace.notebooks[0].sections[0].pages[0].content;
  assert.match(content, /<table>/);
  assert.match(content, /A &amp; B/);
  assert.match(content, /&lt;unsafe&gt;/);
  assert.match(content, /handwriting object was not converted/);
  assert.ok(result.warnings.some(item => item.code === 'parser_warning'));
  assert.ok(result.warnings.some(item => item.code === 'unsupported_content'));
});

test('retains parser timestamps when valid and falls back to local generated times when absent', () => {
  const response = helperResponse([
    section('section-1', 'General', [
      page('p1', 'Dated', 0, [paragraph('text')]),
      { id: 'p2', title: 'Undated', level: 0, createdAt: null, updatedAt: null, author: null, blocks: [paragraph('text')] }
    ])
  ]);
  const result = createOneNoteImportPlan(response, deterministicOptions());
  const pages = result.workspace.notebooks[0].sections[0].pages;
  assert.equal(pages[0].createdAt, '2026-12-01T10:00:00.000Z');
  assert.equal(pages[0].updatedAt, '2026-12-02T11:00:00.000Z');
  assert.equal(pages[1].createdAt, '2026-12-14T00:00:00.000Z');
});

test('creates a visible placeholder for a source section with no readable pages', () => {
  const result = createOneNoteImportPlan(helperResponse([section('section-1', 'Empty', [])]), deterministicOptions());
  const pages = result.workspace.notebooks[0].sections[0].pages;
  assert.equal(pages.length, 2);
  assert.match(pages.find(item => item.title !== 'OneNote import report').content, /No readable pages/);
  assert.ok(pages.some(item => item.title === 'OneNote import report'));
  assert.equal(result.summary.reportPages, 1);
  assert.ok(result.warnings.some(item => item.code === 'empty_section'));
});

test('imports verified image and embedded-file payload references into page attachment assignments', () => {
  const imageBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const fileBytes = Buffer.from('A local embedded document.');
  const imageId = '12345678-1234-4234-8234-123456789012';
  const fileId = '22345678-1234-4234-8234-123456789012';
  const image = {
    id: imageId, kind: 'image', extension: 'png',
    fileName: 'onenote-image-01.png', displayName: '../../Research Diagram.png',
    sizeBytes: imageBytes.length, data: imageBytes,
    sha256: crypto.createHash('sha256').update(imageBytes).digest('hex')
  };
  const file = {
    id: fileId, kind: 'file', extension: 'pdf',
    fileName: 'onenote-file-01.pdf', displayName: 'Experiment results.pdf',
    sizeBytes: fileBytes.length, data: fileBytes,
    sha256: crypto.createHash('sha256').update(fileBytes).digest('hex')
  };
  const response = helperResponse([
    section('section-1', 'General', [
      page('p1', 'Page with attachments', 0, [
        { kind: 'image', attachmentId: imageId, altText: 'Microscope diagram' },
        { kind: 'embeddedFile', attachmentId: fileId, displayName: 'Experiment results.pdf' }
      ])
    ])
  ]);
  response.result.attachments = [image, file];

  const result = createOneNoteImportPlan(response, deterministicOptions());
  const importedPage = result.workspace.notebooks[0].sections[0].pages[0];
  assert.equal(result.attachments.length, 2);
  assert.deepEqual(result.attachments.map(item => item.kind), ['image', 'file']);
  assert.equal(result.attachments[0].fileName, 'Research Diagram.png');

  const reserved = helperResponse([
    section('section-reserved', 'General', [page('p-reserved', 'Reserved name', 0, [
      { kind: 'embeddedFile', attachmentId: '32345678-1234-4234-8234-123456789012', displayName: 'CON.pdf' }
    ])])
  ]);
  const reservedBytes = Buffer.from('reserved');
  reserved.result.attachments = [{
    id: '32345678-1234-4234-8234-123456789012',
    kind: 'file', extension: 'pdf', fileName: 'onenote-file-02.pdf',
    displayName: 'CON.pdf', sizeBytes: reservedBytes.length,
    data: reservedBytes, sha256: crypto.createHash('sha256').update(reservedBytes).digest('hex')
  }];
  const reservedPlan = createOneNoteImportPlan(reserved, deterministicOptions());
  assert.equal(reservedPlan.attachments[0].fileName, '_CON.pdf');
  assert.equal(result.attachments[0].sha256, image.sha256);
  assert.deepEqual(Buffer.from(result.attachments[0].data), imageBytes);
  assert.deepEqual(Buffer.from(result.attachments[1].data), fileBytes);
  assert.deepEqual(result.attachmentAssignments, [
    { attachmentId: imageId, sectionId: importedPage.sectionId || result.workspace.notebooks[0].sections[0].id, pageId: importedPage.id },
    { attachmentId: fileId, sectionId: result.workspace.notebooks[0].sections[0].id, pageId: importedPage.id }
  ]);
  assert.match(importedPage.content, /Research Diagram\.png/);
  assert.match(importedPage.content, /Experiment results\.pdf/);
  assert.match(importedPage.content, /attached to this page/i);
  assert.equal(result.summary.attachments, 2);
  assert.equal(result.warnings.length, 0);
});

test('rejects unreferenced, duplicate or malformed OneNote attachment bytes', () => {
  const bytes = Buffer.from('safe');
  const id = '12345678-1234-4234-8234-123456789012';
  const attachment = {
    id, kind: 'file', extension: 'pdf', fileName: 'one-file.pdf',
    displayName: 'File.pdf', sizeBytes: bytes.length, data: bytes,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex')
  };
  const noReference = helperResponse([section('s1', 'Section', [page('p1', 'Page', 0, [paragraph('text')])])]);
  noReference.result.attachments = [attachment];
  assert.throws(() => createOneNoteImportPlan(noReference, deterministicOptions()), /not referenced/i);

  const duplicate = helperResponse([section('s1', 'Section', [page('p1', 'Page', 0, [
    { kind: 'embeddedFile', attachmentId: id, displayName: 'File.pdf' }
  ])])]);
  duplicate.result.attachments = [attachment, attachment];
  assert.throws(() => createOneNoteImportPlan(duplicate, deterministicOptions()), /duplicate attachment/i);

  const malformed = helperResponse([section('s1', 'Section', [page('p1', 'Page', 0, [
    { kind: 'embeddedFile', attachmentId: id, displayName: 'File.pdf' }
  ])])]);
  malformed.result.attachments = [{ ...attachment, sizeBytes: 999 }];
  assert.throws(() => createOneNoteImportPlan(malformed, deterministicOptions()), /attachment bytes|attachment size/i);
});

test('rejects invalid helper envelopes and empty notebook results', () => {
  assert.throws(() => createOneNoteImportPlan(null, deterministicOptions()), /helper response/i);
  assert.throws(() => createOneNoteImportPlan({ protocolVersion: 1, status: 'ok', result: { kind: 'notebook', title: 'Empty', entries: [], attachments: [] }, warnings: [] }, deterministicOptions()), /did not contain any importable sections/i);
});

test('rejects oversized import plans before constructing a notebook', () => {
  const sections = Array.from({ length: 501 }, (_, index) => section('s' + index, 'Section ' + index, [page('p' + index, 'Page', 0, [])]));
  assert.throws(() => createOneNoteImportPlan(helperResponse(sections), deterministicOptions()), /500 sections/i);
});

test('opens a later non-empty section when the first source section is empty', () => {
  const response = helperResponse([
    section('section-empty', 'Empty section', []),
    section('section-content', 'Actual content', [page('page-real', 'First real page', 0, [paragraph('Hello')])])
  ]);
  const result = createOneNoteImportPlan(response, deterministicOptions());
  const notebook = result.workspace.notebooks[0];
  assert.equal(result.workspace.activeSectionId, notebook.sections[1].id);
  assert.equal(result.workspace.activePageId, notebook.sections[1].pages[0].id);
  assert.match(notebook.sections[0].pages[0].content, /No readable pages/);
});


test('imports bounded OneNote handwriting as editable Notes strokes with relative layout', () => {
  const response = helperResponse([
    section('section-ink', 'Handwriting', [
      page('page-ink', 'Ink notes', 0, [{
        kind: 'ink',
        strokes: [
          { color: '#123456', width: 2.5, points: [[-100, -50], [0, 50]] },
          { color: '#abcdef', width: 4, points: [[100, 150], [200, 250]] }
        ]
      }])
    ])
  ]);
  const result = createOneNoteImportPlan(response, deterministicOptions());
  const importedPage = result.workspace.notebooks[0].sections[0].pages[0];

  assert.equal(importedPage.inkStrokes.length, 2);
  assert.equal(importedPage.inkStrokes[0].color, '#123456');
  assert.equal(importedPage.inkStrokes[0].width, 2.5);
  assert.equal(importedPage.inkStrokes[1].color, '#abcdef');
  assert.equal(importedPage.inkStrokes[1].width, 4);
  assert.ok(importedPage.inkStrokes[0].points.every(point => point.every(value => value >= 0 && value <= 1)));
  assert.ok(importedPage.inkStrokes[1].points.every(point => point.every(value => value >= 0 && value <= 1)));
  assert.ok(importedPage.inkStrokes[0].points[0][0] < importedPage.inkStrokes[1].points[0][0]);
  assert.ok(importedPage.content.includes('editable handwriting'));
  assert.ok(result.warnings.some(item => item.code === 'ink_position_approximated'));
});

test('rejects oversized and malformed OneNote ink payloads before page creation', () => {
  const tooManyStrokes = helperResponse([
    section('s-ink-limit', 'Ink', [
      page('p-ink-limit', 'Ink', 0, [{
        kind: 'ink',
        strokes: Array.from({ length: 501 }, () => ({
          color: '#123456', width: 2, points: [[0, 0], [1, 1]]
        }))
      }])
    ])
  ]);
  assert.throws(() => createOneNoteImportPlan(tooManyStrokes, deterministicOptions()), /ink stroke limit/i);

  const invalidPoint = helperResponse([
    section('s-ink-invalid', 'Ink', [
      page('p-ink-invalid', 'Ink', 0, [{
        kind: 'ink',
        strokes: [{ color: '#123456', width: 2, points: [[0, 0], [Infinity, 1]] }]
      }])
    ])
  ]);
  assert.throws(() => createOneNoteImportPlan(invalidPoint, deterministicOptions()), /invalid ink coordinates/i);
});
test('persists a bounded import report page with escaped page-specific warnings', () => {
  const response = helperResponse([
    section('section-report', 'General', [
      page('page-report', 'Existing page', 0, [paragraph('Keep this page.')])
    ])
  ], [{
    scope: 'page',
    code: 'unsupported_content',
    pageId: 'page-report',
    pageTitle: '<Original & title>',
    message: 'An unsupported <object> was kept as a visible placeholder.'
  }]);

  const result = createOneNoteImportPlan(response, deterministicOptions());
  const notebook = result.workspace.notebooks[0];
  const pages = notebook.sections[0].pages;
  const report = pages.find(item => item.title === 'OneNote import report');

  assert.ok(report, 'the import report must be a persistent Notes page');
  assert.equal(result.summary.reportPages, 1);
  assert.equal(result.workspace.activePageId, pages.find(item => item.title === 'Existing page').id);
  assert.match(report.content, /OneNote import report/);
  assert.match(report.content, /unsupported_content/);
  assert.match(report.content, /&lt;Original &amp; title&gt;/);
  assert.match(report.content, /&lt;object&gt;/);
  assert.doesNotMatch(report.content, /<object/i);
});

test('does not add an empty import report when there are no OneNote warnings', () => {
  const response = helperResponse([
    section('section-clean', 'General', [
      page('page-clean', 'Clean page', 0, [paragraph('No warnings.')])
    ])
  ]);

  const result = createOneNoteImportPlan(response, deterministicOptions());
  const pages = result.workspace.notebooks[0].sections[0].pages;

  assert.equal(result.summary.reportPages, 0);
  assert.equal(pages.length, 1);
  assert.equal(pages[0].title, 'Clean page');
});

test('bounds persistent import reports and states when warning details are omitted', () => {
  const warnings = Array.from({ length: 205 }, (_, index) => ({
    scope: 'page',
    code: 'source_warning_' + index,
    pageId: 'page-many',
    pageTitle: 'Page with warnings',
    message: 'Warning detail ' + index
  }));
  const response = helperResponse([
    section('section-many', 'General', [
      page('page-many', 'Page with warnings', 0, [paragraph('Review the import report.')])
    ])
  ], warnings);

  const result = createOneNoteImportPlan(response, deterministicOptions());
  const report = result.workspace.notebooks[0].sections[0].pages.find(item => item.title === 'OneNote import report');

  assert.ok(report);
  assert.match(report.content, /Total warnings: <strong>205<\/strong>/);
  assert.match(report.content, /55 additional warning/);
  assert.doesNotMatch(report.content, /source_warning_204/);
});

test('localises the persistent OneNote import report with the selected Notes language', () => {
  const labels = {
    title: 'Rapport d’importation OneNote',
    intro: 'Cette page répertorie les problèmes de l’importation.',
    totalWarnings: 'Total des avertissements',
    detailsListed: 'détail(s) sont répertoriés.',
    additionalTitle: 'Autres avertissements omis',
    additionalDescription: '{count} avertissement(s) supplémentaire(s) ont été omis.',
    pageLabel: 'Page',
    sourcePageIdLabel: 'ID de page source',
    codeLabel: 'Code'
  };
  const response = helperResponse([
    section('section-localised', 'General', [
      page('page-localised', 'Page source', 0, [paragraph('Content')])
    ])
  ], [{
    scope: 'page', code: 'missing_object', pageId: 'page-localised',
    pageTitle: 'Page source', message: 'An object could not be reconstructed.'
  }]);

  const result = createOneNoteImportPlan(response, {
    ...deterministicOptions(),
    reportLabels: labels
  });
  const report = result.workspace.notebooks[0].sections[0].pages.find(item => item.title === labels.title);

  assert.ok(report);
  assert.match(report.content, /Rapport d’importation OneNote/);
  assert.match(report.content, /Cette page répertorie les problèmes de l’importation/);
  assert.match(report.content, /Total des avertissements/);
  assert.match(report.content, /Page: Page source/);
  assert.match(report.content, /ID de page source: page-localised/);
  assert.match(report.content, /Code: missing_object/);
});


test('retains OneNote notebook, group, section and page IDs as Brightdesk source metadata', () => {
  const response = helperResponse([
    {
      kind: 'sectionGroup',
      id: 'source-group-research',
      title: 'Research',
      entries: [section('source-section-planning', 'Planning', [
        page('source-page-overview', 'Overview', 0, [paragraph('Source identity stays available.')])
      ])]
    }
  ]);
  response.result.id = 'source-notebook-id';

  const result = createOneNoteImportPlan(response, deterministicOptions());
  const notebook = result.workspace.notebooks[0];

  assert.notEqual(notebook.id, 'source-notebook-id');
  assert.equal(notebook.sourceMetadata.provider, 'onenote');
  assert.equal(notebook.sourceMetadata.formatVersion, 1);
  assert.equal(notebook.sourceMetadata.sourceId, 'source-notebook-id');
  assert.equal(notebook.sectionGroups[0].sourceMetadata.sourceId, 'source-group-research');
  assert.deepEqual(notebook.sectionGroups[0].sourceMetadata.sourceGroupPath, ['Research']);
  assert.equal(notebook.sections[0].sourceMetadata.sourceId, 'source-section-planning');
  assert.equal(notebook.sections[0].pages[0].sourceMetadata.sourceId, 'source-page-overview');
  assert.notEqual(notebook.sections[0].pages[0].id, 'source-page-overview');
});

test('keeps same-named sibling OneNote groups separate by source identity', () => {
  const response = helperResponse([
    {
      kind: 'sectionGroup',
      id: 'source-group-a',
      title: 'Research',
      entries: [section('source-section-a', 'Drafts', [page('source-page-a', 'Draft A', 0)])]
    },
    {
      kind: 'sectionGroup',
      id: 'source-group-b',
      title: 'Research',
      entries: [section('source-section-b', 'Drafts', [page('source-page-b', 'Draft B', 0)])]
    }
  ]);

  const result = createOneNoteImportPlan(response, deterministicOptions());
  const notebook = result.workspace.notebooks[0];

  assert.equal(notebook.sectionGroups.length, 2);
  assert.notEqual(notebook.sections[0].groupId, notebook.sections[1].groupId);
  assert.notEqual(notebook.sectionGroups[0].title, notebook.sectionGroups[1].title);
  assert.equal(notebook.sectionGroups[0].sourceMetadata.sourceId, 'source-group-a');
  assert.equal(notebook.sectionGroups[1].sourceMetadata.sourceId, 'source-group-b');
});


test('keeps separate OneNote groups with identical names distinct by source identity', () => {
  const response = helperResponse([
    {
      kind: 'sectionGroup', id: 'work-group-a', title: 'Work',
      entries: [section('section-a', 'Planning A', [page('page-a', 'Page A', 0)])]
    },
    {
      kind: 'sectionGroup', id: 'work-group-b', title: 'Work',
      entries: [section('section-b', 'Planning B', [page('page-b', 'Page B', 0)])]
    }
  ]);

  const result = createOneNoteImportPlan(response, deterministicOptions());
  const notebook = result.workspace.notebooks[0];
  const firstSection = notebook.sections.find(item => item.title === 'Planning A');
  const secondSection = notebook.sections.find(item => item.title === 'Planning B');

  assert.equal(notebook.sectionGroups.length, 2);
  assert.notEqual(firstSection.groupId, secondSection.groupId);
  const firstGroup = notebook.sectionGroups.find(item => item.id === firstSection.groupId);
  const secondGroup = notebook.sectionGroups.find(item => item.id === secondSection.groupId);
  assert.equal(firstGroup.sourceMetadata.sourceGroups[0].id, 'work-group-a');
  assert.equal(secondGroup.sourceMetadata.sourceGroups[0].id, 'work-group-b');
  assert.notEqual(firstGroup.title, secondGroup.title);
  assert.ok(result.warnings.some(item => item.code === 'duplicate_group_title_disambiguated'));

  let exportId = 0;
  const manifest = createOneNoteExportManifest(notebook, {
    createId: () => '10000000-0000-4000-8000-' + String(++exportId).padStart(12, '0'),
    sanitizeHtml: html => html
  });
  assert.deepEqual(manifest.sectionGroups.map(item => item.title), ['Work', 'Work']);
  assert.notEqual(manifest.sections[0].groupId, manifest.sections[1].groupId);
});


test('rejects reused OneNote group IDs that describe different source paths', () => {
  const response = helperResponse([
    {
      kind: 'sectionGroup', id: 'duplicate-group', title: 'Work',
      entries: [section('section-a', 'Planning A', [page('page-a', 'Page A', 0)])]
    },
    {
      kind: 'sectionGroup', id: 'parent-group', title: 'Personal',
      entries: [{
        kind: 'sectionGroup', id: 'duplicate-group', title: 'Work',
        entries: [section('section-b', 'Planning B', [page('page-b', 'Page B', 0)])]
      }]
    }
  ]);
  assert.throws(
    () => createOneNoteImportPlan(response, deterministicOptions()),
    /reuses a section-group ID for different group paths/i
  );
});


test('keeps same-named groups distinct with stable positional keys when source group IDs are absent', () => {
  const firstGroup = {
    kind: 'sectionGroup',
    title: 'Research',
    entries: [section('section-without-group-id-a', 'Drafts A', [page('page-without-group-id-a', 'A', 0)])]
  };
  const secondGroup = {
    kind: 'sectionGroup',
    title: 'Research',
    entries: [section('section-without-group-id-b', 'Drafts B', [page('page-without-group-id-b', 'B', 0)])]
  };
  const result = createOneNoteImportPlan(helperResponse([firstGroup, secondGroup]), deterministicOptions());
  const notebook = result.workspace.notebooks[0];

  assert.equal(notebook.sectionGroups.length, 2);
  assert.notEqual(notebook.sections[0].groupId, notebook.sections[1].groupId);
  assert.deepEqual(notebook.sectionGroups.map(group => group.title), ['Research', 'Research (2)']);
  assert.equal(notebook.sectionGroups[0].sourceMetadata.sourceGroups[0].id, null);
  assert.equal(notebook.sectionGroups[1].sourceMetadata.sourceGroups[0].id, null);
  assert.equal(notebook.sectionGroups[0].sourceMetadata.sourceGroups[0].identityKey, 'path:0');
  assert.equal(notebook.sectionGroups[1].sourceMetadata.sourceGroups[0].identityKey, 'path:1');
});

test('rejects duplicate OneNote section-group source identifiers', () => {
  const response = helperResponse([
    {
      kind: 'sectionGroup',
      id: 'duplicate-group-id',
      title: 'Research',
      entries: [section('section-duplicate-a', 'A', [page('page-duplicate-a', 'A', 0)])]
    },
    {
      kind: 'sectionGroup',
      id: 'duplicate-group-id',
      title: 'Personal',
      entries: [section('section-duplicate-b', 'B', [page('page-duplicate-b', 'B', 0)])]
    }
  ]);

  assert.throws(
    () => createOneNoteImportPlan(response, deterministicOptions()),
    /reuses a section-group ID for different group paths/i
  );
});

test('rejects non-string OneNote source identifiers rather than stringifying objects', () => {
  const response = helperResponse([
    section('section-id', 'General', [page('page-id', 'Page', 0)])
  ]);
  response.result.id = { unexpected: 'object' };

  assert.throws(
    () => createOneNoteImportPlan(response, deterministicOptions()),
    /invalid notebook source ID/i
  );
});
