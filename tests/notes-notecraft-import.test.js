'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createNoteCraftExportPlan } = require('../vendor-notecraft/notes-notecraft-export');
const {
  createNoteCraftImportPlan,
  MAX_NOTECRAFT_IMPORT_ATTACHMENT_BYTES,
  MAX_NOTECRAFT_IMPORT_TOTAL_ATTACHMENT_BYTES
} = require('../vendor-notecraft/notes-notecraft-import');

function page(relativePath, title, contentFile, sourceContent, children = [], attachments = []) {
  return {
    kind: 'page',
    id: (relativePath.replace(/[^a-z0-9]/gi, '').toLowerCase().padEnd(20, '0')).slice(0, 20),
    title,
    order: 10,
    relativePath,
    contentFile,
    sourceContent,
    children,
    attachments
  };
}

function section(name, title, children, group = null) {
  return {
    kind: 'section',
    id: (name.padEnd(20, '0')).slice(0, 20),
    title,
    order: 10,
    relativePath: name,
    children,
    group
  };
}

function preview(nodes, summary = {}) {
  return {
    format: 'notecraft-folder',
    formatVersion: 0,
    formatStatus: 'unstable',
    readOnlyInspection: true,
    folderName: 'research',
    notebook: { id: '00000000000000000001', title: 'Research', defaultPageFormat: 'html' },
    nodes,
    summary: { sections: 1, sectionGroups: 0, pages: 1, attachments: 0, attachmentBytes: 0, ...summary },
    warnings: [],
    warningsTruncated: 0
  };
}

test('maps NoteCraft sections and nested pages to one Brightdesk section with parent references', () => {
  const child = page('work/plan/tasks', 'Tasks', 'index.html',
    '<html><body><p>Nested tasks</p></body></html>');
  const parent = page('work/plan', 'Plan', 'index.md',
    '---\nid: 00000000000000000002\ntitle: "Plan"\norder: 10\n---\n\n# Plan\n\n**Goals**', [child]);
  const source = preview([section('work', 'Work', [parent])]);

  const plan = createNoteCraftImportPlan(source, { createId: (() => { let i=1; return () => 'new-id-' + i++; })() });

  assert.equal(plan.notebook.title, 'Research');
  assert.equal(plan.notebook.sections.length, 1);
  assert.equal(plan.notebook.sections[0].title, 'Work');
  assert.equal(plan.notebook.sections[0].pages.length, 2);
  assert.equal(plan.notebook.sections[0].pages[0].title, 'Plan');
  assert.match(plan.notebook.sections[0].pages[0].content, /<h1>Plan<\/h1>/);
  assert.match(plan.notebook.sections[0].pages[0].content, /<strong>Goals<\/strong>/);
  assert.equal(plan.notebook.sections[0].pages[1].parentSourcePath, 'work/plan');
  assert.equal(plan.notebook.sections[0].pages[1].sourceRelativePath, 'work/plan/tasks');
  assert.equal(plan.summary.pages, 2);
});

test('flattens nested section groups into Brightdesk group names without losing section order', () => {
  const grouped = {
    kind: 'section-group',
    id: '00000000000000000003',
    title: 'Projects',
    order: 10,
    relativePath: 'projects',
    children: [{
      kind: 'section-group',
      id: '00000000000000000004',
      title: '2026',
      order: 10,
      relativePath: 'projects/2026',
      children: [section('projects/2026/plans', 'Plans', [
        page('projects/2026/plans/roadmap', 'Roadmap', 'index.html', '<body><p>Roadmap</p></body>')
      ])]
    }]
  };
  const rootPage = page('home', 'Home', 'index.html', '<body><p>Start</p></body>');
  const plan = createNoteCraftImportPlan(preview([grouped, rootPage]), { createId: (() => { let i=0; return () => 'generated-' + ++i; })() });

  assert.deepEqual(plan.notebook.sectionGroups.map(item => item.title), ['Projects', 'Projects / 2026']);
  assert.equal(plan.notebook.sections[0].groupTitle, 'Projects / 2026');
  assert.equal(plan.notebook.sections[0].title, 'Plans');
  assert.equal(plan.notebook.sections[1].title, 'Notes');
  assert.equal(plan.notebook.sections[1].groupTitle, null);
});

test('turns NoteCraft HTML into body content and never copies the document head', () => {
  const source = preview([section('work', 'Work', [
    page('work/p', 'HTML page', 'index.html',
      '<!doctype html><html><head><title>Not copied</title><script>alert(1)</script></head><body><h1>Kept</h1><p>Safe text</p></body></html>')
  ])]);
  const plan = createNoteCraftImportPlan(source, { createId: () => 'new-id' });
  const content = plan.notebook.sections[0].pages[0].content;

  assert.match(content, /<h1>Kept<\/h1>/);
  assert.doesNotMatch(content, /Not copied|<script/i);
});

test('preserves source identity and timestamps as import metadata without reusing external IDs', () => {
  const source = preview([section('ideas', 'Ideas', [
    {
      ...page('ideas/note', 'Note', 'index.html', '<body>Text</body>'),
      createdAt: '2026-12-01T09:00:00Z',
      updatedAt: '2026-12-02T10:00:00Z'
    }
  ])]);
  const plan = createNoteCraftImportPlan(source, { createId: () => 'brightdesk-new-id' });
  const imported = plan.notebook.sections[0].pages[0];

  assert.equal(imported.id, 'brightdesk-new-id');
  assert.equal(imported.sourceMetadata.provider, 'notecraft');
  assert.equal(imported.sourceMetadata.sourceId, source.nodes[0].children[0].id);
  assert.equal(imported.sourceMetadata.createdAt, '2026-12-01T09:00:00Z');
  assert.equal(imported.sourceMetadata.updatedAt, '2026-12-02T10:00:00Z');
});

test('includes supported attachment payloads and skips unsupported or oversized attachments with warnings', () => {
  const attachments = [
    { fileName: 'photo.png', relativePath: 'work/note/assets/photo.png', sizeBytes: 4, supportedByBrightdesk: true, dataBase64: 'UE5HMQ==', sha256: 'a'.repeat(64) },
    { fileName: 'movie.mov', relativePath: 'work/note/assets/movie.mov', sizeBytes: 4, supportedByBrightdesk: true, dataBase64: 'TU9W', sha256: 'b'.repeat(64) },
    { fileName: 'large.pdf', relativePath: 'work/note/assets/large.pdf', sizeBytes: MAX_NOTECRAFT_IMPORT_ATTACHMENT_BYTES + 1, supportedByBrightdesk: false }
  ];
  const source = preview([section('work', 'Work', [
    page('work/note', 'Note', 'index.html', '<body>Text</body>', [], attachments)
  ])], { attachments: 3 });
  const plan = createNoteCraftImportPlan(source, { createId: () => 'new-id' });
  const importedPage = plan.notebook.sections[0].pages[0];

  assert.equal(importedPage.resources.length, 1);
  assert.equal(importedPage.resources[0].fileName, 'photo.png');
  assert.equal(importedPage.resources[0].dataBase64, 'UE5HMQ==');
  assert.equal(plan.summary.attachments, 1);
  assert.equal(plan.summary.skippedAttachments, 2);
  assert.equal(plan.warnings.length, 2);
});

test('rejects attachment totals above the local import cap rather than silently omitting files', () => {
  const attachmentBytes = Buffer.alloc(9 * 1024 * 1024, 0x41);
  const attachmentBase64 = attachmentBytes.toString('base64');
  const attachment = {
    fileName: 'file.pdf',
    relativePath: 'work/note/assets/file.pdf',
    sizeBytes: attachmentBytes.length,
    supportedByBrightdesk: true,
    dataBase64: attachmentBase64,
    sha256: 'c'.repeat(64)
  };
  const source = preview([section('work', 'Work', [
    page('work/note', 'Note', 'index.html', '<body>Text</body>', [], Array.from({ length: 3 }, (_, i) => ({
      ...attachment,
      fileName: 'file-' + i + '.pdf',
      relativePath: 'work/note/assets/file-' + i + '.pdf'
    })))
  ])]);
  assert.ok(MAX_NOTECRAFT_IMPORT_TOTAL_ATTACHMENT_BYTES < 3 * MAX_NOTECRAFT_IMPORT_ATTACHMENT_BYTES);
  assert.throws(() => createNoteCraftImportPlan(source, { createId: () => 'new-id' }), /25 MB total attachment import limit/i);
});

test('adds a visible empty page when a NoteCraft section has no pages', () => {
  const plan = createNoteCraftImportPlan(preview([section('empty', 'Empty section', [])]), { createId: () => 'empty-id' });
  assert.equal(plan.notebook.sections[0].pages.length, 1);
  assert.equal(plan.notebook.sections[0].pages[0].title, 'Untitled page');
  assert.ok(plan.warnings.some(item => /empty section/i.test(item.message)));
});

test('rejects an unsupported or unverified NoteCraft format profile', () => {
  assert.throws(() => createNoteCraftImportPlan({ ...preview([]), formatVersion: 1 }), /not a validated read-only source preview/i);
  assert.throws(() => createNoteCraftImportPlan({ ...preview([]), readOnlyInspection: false }), /not a validated read-only source preview/i);
});

test('maps NoteCraft notebook, section and nested-group colours while preserving source metadata', () => {
  const sourceSection = section('projects-2026-plans', 'Plans', [
    page('projects/2026/plans/roadmap', 'Roadmap', 'index.html', '<body><p>Roadmap</p></body>')
  ]);
  sourceSection.color = 'green';
  sourceSection.createdAt = '2026-12-01T09:00:00Z';
  sourceSection.updatedAt = '2026-12-02T10:00:00Z';
  const source = preview([{
    kind: 'section-group',
    id: '00000000000000000011',
    title: 'Projects',
    color: 'purple',
    order: 2,
    createdAt: '2026-12-01T09:00:00Z',
    updatedAt: '2026-12-02T10:00:00Z',
    relativePath: 'projects',
    children: [{
      kind: 'section-group',
      id: '00000000000000000012',
      title: '2026',
      color: 'teal',
      order: 3,
      relativePath: 'projects/2026',
      children: [sourceSection]
    }]
  }]);
  source.notebook.color = 'blue';
  source.notebook.createdAt = '2026-12-01T09:00:00Z';
  source.notebook.updatedAt = '2026-12-02T10:00:00Z';

  const plan = createNoteCraftImportPlan(source, { createId: (() => { let i = 0; return () => 'colour-' + ++i; })() });

  assert.equal(plan.notebook.color, '#287fa5');
  assert.equal(plan.notebook.sourceMetadata.createdAt, '2026-12-01T09:00:00Z');
  assert.equal(plan.notebook.sectionGroups.length, 2);
  assert.equal(plan.notebook.sectionGroups[0].sourceMetadata.sourceGroups[0].color, 'purple');
  assert.equal(plan.notebook.sectionGroups[1].sourceMetadata.sourceGroups[1].color, 'teal');
  assert.equal(plan.notebook.sections[0].groupId, plan.notebook.sectionGroups[1].id);
  assert.equal(plan.notebook.sections[0].color, '#3c9474');
  assert.equal(plan.notebook.sections[0].sourceMetadata.sourceId, sourceSection.id);
  assert.equal(plan.notebook.sections[0].sourceMetadata.createdAt, '2026-12-01T09:00:00Z');
});

test('keeps different NoteCraft section groups with identical titles separate', () => {
  const firstSection = section('group-one-section', 'Work', [
    page('group-one-section/page', 'One', 'index.html', '<body><p>One</p></body>')
  ]);
  const secondSection = section('group-two-section', 'Work', [
    page('group-two-section/page', 'Two', 'index.html', '<body><p>Two</p></body>')
  ]);
  const source = preview([
    {
      kind: 'section-group',
      id: '00000000000000000031',
      title: 'Ideas',
      relativePath: 'ideas-one',
      children: [firstSection]
    },
    {
      kind: 'section-group',
      id: '00000000000000000032',
      title: 'Ideas',
      relativePath: 'ideas-two',
      children: [secondSection]
    }
  ]);

  const plan = createNoteCraftImportPlan(source, { createId: (() => { let i = 0; return () => 'duplicate-group-' + ++i; })() });

  assert.equal(plan.notebook.sectionGroups.length, 2);
  assert.notEqual(plan.notebook.sections[0].groupId, plan.notebook.sections[1].groupId);
  assert.equal(plan.notebook.sectionGroups[0].title, 'Ideas');
  assert.equal(plan.notebook.sectionGroups[1].title, 'Ideas (ideas-two)');
  assert.ok(plan.warnings.some(warning => warning.code === 'duplicate_section_group_title'));
});

test('counts warnings that exceed the bounded compatibility report', () => {
  const source = preview([section('work', 'Work', [
    page('work/p', 'Page', 'index.html', '<body><div class="nc-box">box</div></body>')
  ])]);
  source.warnings = Array.from({ length: 200 }, (_, index) => ({
    code: 'source-warning',
    message: 'Source warning ' + index,
    path: 'source/' + index
  }));

  const plan = createNoteCraftImportPlan(source, { createId: (() => { let i = 0; return () => 'warning-' + ++i; })() });

  assert.equal(plan.warnings.length, 200);
  assert.equal(plan.summary.warnings, 201);
  assert.equal(plan.warningsTruncated, 1);
});



test('carries unknown page, section and notebook metadata into the canonical Brightdesk source metadata', () => {
  const notePage = page('work/note', 'Metadata note', 'index.md',
    '---\nid: 00000000000000000041\ntitle: "Metadata note"\n---\n# Metadata note');
  notePage.rawPageMetadata = {
    tags: '["Priority", "Research"]',
    anchors: 'p1@block:0123456789abcdef',
    sources: 'n|web|https%3A%2F%2Fexample.test|Reference',
    linked: 'p1=n',
    custom_note: 'keep this value'
  };
  notePage.unmappedMetadataKeys = Object.keys(notePage.rawPageMetadata);
  const sourceSection = section('work', 'Work', [notePage]);
  sourceSection.rawNodeMetadata = { custom_section_number: 42 };
  const source = preview([sourceSection]);
  source.notebook.rawNodeMetadata = { custom_notebook_key: 'root value' };

  const plan = createNoteCraftImportPlan(source, {
    createId: (() => { let i = 0; return () => 'opaque-' + ++i; })()
  });
  const importedPage = plan.notebook.sections[0].pages[0];

  assert.deepEqual(plan.notebook.sourceMetadata.rawNodeMetadata, {
    custom_notebook_key: 'root value'
  });
  assert.deepEqual(plan.notebook.sections[0].sourceMetadata.rawNodeMetadata, {
    custom_section_number: 42
  });
  assert.deepEqual(importedPage.sourceMetadata.rawPageMetadata, notePage.rawPageMetadata);
  assert.deepEqual(importedPage.sourceMetadata.unmappedMetadataKeys, Object.keys(notePage.rawPageMetadata));
});



test('round-trips unknown NoteCraft page and node metadata through the Brightdesk canonical model', () => {
  const notePage = page('work/note', 'Metadata note', 'index.md',
    '---\nid: 00000000000000000041\ntitle: "Metadata note"\n---\n# Metadata note');
  notePage.rawPageMetadata = {
    tags: '["Priority", "Research"]',
    anchors: 'p1@block:0123456789abcdef',
    sources: 'n|web|https%3A%2F%2Fexample.test|Reference',
    linked: 'p1=n',
    custom_note: 'round-trip value'
  };
  notePage.unmappedMetadataKeys = Object.keys(notePage.rawPageMetadata);
  const sourceSection = section('work', 'Work', [notePage]);
  sourceSection.rawNodeMetadata = { Custom_Section_Number: 42 };
  const source = preview([sourceSection]);
  source.notebook.rawNodeMetadata = { custom_notebook_key: 'root value' };

  const imported = createNoteCraftImportPlan(source, {
    createId: (() => { let i = 0; return () => 'roundtrip-' + ++i; })()
  }).notebook;
  imported.sections = imported.sections.map(sectionRecord => ({
    ...sectionRecord,
    pages: sectionRecord.pages.map(pageRecord => ({
      ...pageRecord,
      parentPageId: null,
      tags: [],
      attachments: []
    }))
  }));
  const exported = createNoteCraftExportPlan(imported, {
    createId: (() => { let i = 50; return () => String(i++).padStart(20, '0'); })(),
    now: () => '2026-12-14T06:00:00.000Z',
    sanitizeHtml: html => html
  });

  const root = exported.files.find(file => file.path === 'research/_node.toml').content;
  const sectionToml = exported.files.find(file => file.path === 'research/work/_node.toml').content;
  const pageHtml = exported.files.find(file => file.path.endsWith('/metadata-note/index.html')).content;

  assert.match(root, /custom_notebook_key = "root value"/);
  assert.match(sectionToml, /Custom_Section_Number = 42/);
  assert.match(pageHtml, /<meta name="notecraft:tags" content="\[&quot;Priority&quot;, &quot;Research&quot;\]">/);
  assert.match(pageHtml, /<meta name="notecraft:anchors" content="p1@block:0123456789abcdef">/);
  assert.match(pageHtml, /<meta name="notecraft:sources"/);
  assert.match(pageHtml, /<meta name="notecraft:linked" content="p1=n">/);
  assert.match(pageHtml, /<meta name="notecraft:custom_note" content="round-trip value">/);
  assert.equal(exported.warnings.some(warning => warning.code === 'unknown_source_metadata_not_preserved'), false);
  assert.ok(exported.warnings.some(warning => warning.code === 'source_markdown_written_as_html'));
});



test('preserves default page formats from NoteCraft notebooks, section groups and sections', () => {
  const sourceSection = section('work/planning', 'Planning', [
    page('work/planning/plan', 'Plan', 'index.html', '<p>Plan</p>')
  ]);
  sourceSection.format = 'html';
  const sourceGroup = {
    kind: 'section-group',
    id: '00000000000000000002',
    title: 'Work',
    order: 10,
    format: 'cmgfm',
    relativePath: 'work',
    children: [sourceSection],
    rawNodeMetadata: { custom_group: 'kept' }
  };
  const source = preview([sourceGroup]);
  source.notebook.defaultPageFormat = 'cmgfm';
  const plan = createNoteCraftImportPlan(source, {
    createId: (() => { let i = 0; return () => 'format-' + ++i; })()
  });

  assert.equal(plan.notebook.sourceMetadata.defaultPageFormat, 'cmgfm');
  assert.equal(plan.notebook.sectionGroups[0].sourceMetadata.sourceGroups[0].format, 'cmgfm');
  assert.equal(plan.notebook.sectionGroups[0].sourceMetadata.sourceGroups[0].rawNodeMetadata.custom_group, 'kept');
  assert.equal(plan.notebook.sections[0].sourceMetadata.sourceFormat, 'html');
});



test('keeps the original Markdown body and front matter separate for safe folder round-trip', () => {
  const sourceBody = '\\n# Plan\\n\\nUse **bold**, an [external link](https://example.com), and a table.\\n';
  const sourceText = '---\\r\\nid: 00000000000000000041\\r\\ntitle: "Plan"\\r\\norder: 10\\r\\n---\\r\\n' + sourceBody;
  const source = preview([
    section('work', 'Work', [
      page('work/plan', 'Plan', 'index.md', sourceText)
    ])
  ]);
  const plan = createNoteCraftImportPlan(source, {
    createId: (() => { let i = 0; return () => 'markdown-source-' + ++i; })()
  });
  const importedPage = plan.notebook.sections[0].pages[0];
  assert.equal(importedPage.format, 'html');
  assert.equal(importedPage.sourceMetadata.contentFile, 'index.md');
  assert.equal(importedPage.sourceMetadata.originalMarkdownBody, sourceBody);
  assert.doesNotMatch(importedPage.sourceMetadata.originalMarkdownBody, /^---/);
  assert.ok(importedPage.content.includes('<strong>bold</strong>'));
  assert.equal(plan.warnings.some(warning => warning.code === 'markdown_page_converted'), false);
});

test('renders imported Markdown as HTML while retaining its original body for export', () => {
  const sourceText = '---\nid: 00000000000000000041\ntitle: "Plan"\n---\n# Plan';
  const source = preview([
    section('work', 'Work', [
      page('work/plan', 'Plan', 'index.md', sourceText)
    ])
  ]);
  const plan = createNoteCraftImportPlan(source, {
    createId: (() => { let i = 0; return () => 'markdown-' + ++i; })()
  });
  const importedPage = plan.notebook.sections[0].pages[0];
  assert.equal(importedPage.format, 'html');
  assert.equal(importedPage.sourceMetadata.contentFile, 'index.md');
  assert.equal(importedPage.sourceMetadata.originalMarkdownBody, '# Plan');
  assert.ok(importedPage.content.includes('<h1>Plan</h1>'));
  assert.equal(plan.warnings.some(warning => warning.code === 'markdown_page_converted'), false);
});

test('rejects page content over Brightdesk Markdown import limit', () => {
  const source = preview([section('work', 'Work', [
    page('work/large', 'Large', 'index.md', '# Large\n\n' + 'x'.repeat(2 * 1024 * 1024 + 1))
  ])]);
  assert.throws(() => createNoteCraftImportPlan(source, { createId: () => 'new-id' }), /2 MB/i);
});
