'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { writeNoteCraftExport } = require('../vendor-notecraft/notes-notecraft-export-runtime');
const { inspectNoteCraftNotebook } = require('../vendor-notecraft/notes-notecraft-runtime');
const {
  createNoteCraftExportPlan,
  unsafePageContent,
  NOTECRAFT_EXPORT_FORMAT_PROFILE
} = require('../vendor-notecraft/notes-notecraft-export');

const id = digit => String(digit).repeat(20);
const uuid = '11111111-1111-4111-8111-111111111111';

function createNotebook() {
  return {
    id: 'brightdesk-notebook',
    title: 'My Notes',
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-11T11:00:00.000Z',
    color: '#287fa5',
    sourceMetadata: {
      provider: 'notecraft',
      formatVersion: 0,
      sourceId: id(1),
      sourceFolderName: 'my-notebook',
      sourceColor: 'blue',
      defaultPageFormat: 'html'
    },
    sectionGroups: [{
      id: 'brightdesk-group',
      title: 'Work / Projects',
      sourceMetadata: {
        provider: 'notecraft',
        formatVersion: 0,
        sourceGroupPath: ['Work', 'Projects'],
        sourceGroups: [
          { id: id(2), title: 'Work', order: 10, color: 'teal' },
          { id: id(3), title: 'Projects', order: 20, color: 'blue' }
        ]
      }
    }],
    sections: [{
      id: 'brightdesk-section',
      title: 'Planning',
      groupId: 'brightdesk-group',
      order: 10,
      color: '#287fa5',
      createdAt: '2026-12-10T10:00:00.000Z',
      updatedAt: '2026-12-11T11:00:00.000Z',
      sourceMetadata: { provider: 'notecraft', formatVersion: 0, sourceId: id(4) },
      pages: [{
        id: 'brightdesk-page',
        title: 'Meeting notes',
        content: '<p>Hello <strong>NoteCraft</strong>.</p><script>bad()</script>',
        format: 'html',
        parentPageId: null,
        order: 10,
        createdAt: '2026-12-10T10:00:00.000Z',
        updatedAt: '2026-12-11T11:00:00.000Z',
        tags: [],
        inkStrokes: [],
        versions: [],
        permissions: [],
        attachments: [{
          id: uuid,
          fileName: 'agenda.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 3,
          sha256: 'a'.repeat(64)
        }],
        sourceMetadata: { provider: 'notecraft', formatVersion: 0, sourceId: id(5) }
      }, {
        id: 'brightdesk-child-page',
        title: 'Actions',
        content: '<p>Follow up.</p>',
        format: 'html',
        parentPageId: 'brightdesk-page',
        order: 20,
        createdAt: '2026-12-10T10:00:00.000Z',
        updatedAt: '2026-12-11T11:00:00.000Z',
        tags: [],
        inkStrokes: [],
        versions: [],
        attachments: [],
        sourceMetadata: { provider: 'notecraft', formatVersion: 0, sourceId: id(6) }
      }]
    }]
  };
}

function options(overrides = {}) {
  return {
    createId: (() => {
      let sequence = 100;
      return () => String(sequence++).padStart(20, '0');
    })(),
    now: () => '2026-12-14T05:00:00.000Z',
    sanitizeHtml: html => String(html).replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, ''),
    ...overrides
  };
}

test('exports NoteCraft notebook, nested source groups, section and nested page folders', () => {
  const plan = createNoteCraftExportPlan(createNotebook(), options());

  assert.equal(plan.formatProfile.id, NOTECRAFT_EXPORT_FORMAT_PROFILE.id);
  assert.equal(plan.formatProfile.version, 0);
  assert.equal(plan.rootFolderName, 'my-notes');
  assert.ok(plan.directories.includes('my-notes/work'));
  assert.ok(plan.directories.includes('my-notes/work/projects'));
  assert.ok(plan.directories.includes('my-notes/work/projects/planning'));
  assert.ok(plan.directories.includes('my-notes/work/projects/planning/meeting-notes'));
  assert.ok(plan.directories.includes('my-notes/work/projects/planning/meeting-notes/actions'));
  assert.ok(plan.directories.includes('my-notes/work/projects/planning/meeting-notes/assets'));

  const notebookNode = plan.files.find(file => file.path === 'my-notes/_node.toml');
  const firstGroup = plan.files.find(file => file.path === 'my-notes/work/_node.toml');
  const secondGroup = plan.files.find(file => file.path === 'my-notes/work/projects/_node.toml');
  const sectionNode = plan.files.find(file => file.path === 'my-notes/work/projects/planning/_node.toml');
  const page = plan.files.find(file => file.path === 'my-notes/work/projects/planning/meeting-notes/index.html');
  const child = plan.files.find(file => file.path === 'my-notes/work/projects/planning/meeting-notes/actions/index.html');

  assert.match(notebookNode.content, /kind = "notebook"/);
  assert.match(notebookNode.content, new RegExp('id = "' + id(1) + '"'));
  assert.match(firstGroup.content, /kind = "section-group"/);
  assert.match(firstGroup.content, new RegExp('id = "' + id(2) + '"'));
  assert.match(secondGroup.content, new RegExp('id = "' + id(3) + '"'));
  assert.match(sectionNode.content, new RegExp('id = "' + id(4) + '"'));
  assert.match(page.content, new RegExp('name="notecraft:id" content="' + id(5) + '"'));
  assert.match(child.content, new RegExp('name="notecraft:id" content="' + id(6) + '"'));
  assert.match(page.content, /<p>Hello <strong>NoteCraft<\/strong>\.<\/p>/);
  assert.doesNotMatch(page.content, /<script/i);
  assert.equal(plan.attachments.length, 1);
  assert.equal(plan.attachments[0].attachmentId, uuid);
  assert.equal(plan.attachments[0].relativePath,
    'my-notes/work/projects/planning/meeting-notes/assets/agenda.pdf');
  assert.deepEqual(plan.summary, {
    sectionGroups: 2,
    sections: 1,
    pages: 2,
    attachments: 1,
    attachmentBytes: 3,
    warnings: 0
  });
});

test('generates portable, collision-safe folder names and new NoteCraft IDs for Brightdesk-only records', () => {
  const notebook = createNotebook();
  notebook.sourceMetadata = {};
  notebook.sectionGroups[0].sourceMetadata = {};
  notebook.sections[0].sourceMetadata = {};
  notebook.sections[0].pages = notebook.sections[0].pages.map(page => ({
    ...page,
    title: 'CON',
    parentPageId: null,
    sourceMetadata: {},
    attachments: []
  }));

  const plan = createNoteCraftExportPlan(notebook, options());
  const pages = plan.files.filter(file => file.kind === 'page');
  const pageIds = pages.map(file => file.content.match(/name="notecraft:id" content="([a-f0-9]{20})"/i)?.[1]);

  assert.equal(new Set(pageIds).size, 2);
  assert.ok(pageIds.every(value => /^[a-f0-9]{20}$/i.test(value)));
  assert.ok(plan.directories.some(value => value.endsWith('/con-page')));
  assert.ok(plan.directories.some(value => value.endsWith('/con-page-2')));
});

test('reports unsupported metadata and attachments rather than silently dropping them', () => {
  const notebook = createNotebook();
  const page = notebook.sections[0].pages[0];
  page.tags = ['Important'];
  page.inkStrokes = [{ colour: '#000000', width: 2, points: [[0.1, 0.1], [0.2, 0.2]] }];
  page.versions = [{ id: 'version-1' }];
  page.permissions = [{ principalId: 'person-1', role: 'Viewer' }];
  page.attachments.push({
    id: '22222222-2222-4222-8222-222222222222',
    fileName: 'run-me.exe',
    mimeType: 'application/octet-stream',
    sizeBytes: 10,
    sha256: 'b'.repeat(64)
  });

  const plan = createNoteCraftExportPlan(notebook, options());
  const codes = plan.warnings.map(warning => warning.code);

  assert.ok(codes.includes('unsupported_attachment'));
  assert.ok(codes.includes('page_tags_not_supported'));
  assert.ok(codes.includes('page_ink_not_supported'));
  assert.ok(codes.includes('page_versions_not_supported'));
  assert.ok(codes.includes('permissions_not_exported'));
  assert.equal(plan.attachments.length, 1);
  assert.equal(plan.summary.attachments, 1);
});

test('rejects broken page parent references and page cycles', () => {
  const notebook = createNotebook();
  notebook.sections[0].pages[0].parentPageId = 'missing-page';
  assert.throws(() => createNoteCraftExportPlan(notebook, options()), /missing parent/i);

  const cyclic = createNotebook();
  cyclic.sections[0].pages[0].parentPageId = 'brightdesk-child-page';
  assert.throws(() => createNoteCraftExportPlan(cyclic, options()), /cycle/i);
});



test('round-trips opaque NoteCraft node and page metadata with safe TOML and HTML escaping', () => {
  const notebook = createNotebook();
  notebook.sourceMetadata.defaultPageFormat = 'cmgfm';
  notebook.sourceMetadata.rawNodeMetadata = { custom_notebook_key: 'root value' };
  notebook.sectionGroups[0].sourceMetadata.sourceGroups[0].format = 'cmgfm';
  notebook.sectionGroups[0].sourceMetadata.sourceGroups[0].rawNodeMetadata = {
    custom_group_flag: true
  };
  notebook.sectionGroups[0].sourceMetadata.sourceGroups[1].format = 'html';
  notebook.sectionGroups[0].sourceMetadata.sourceGroups[1].rawNodeMetadata = {
    custom_group_count: 42
  };
  notebook.sections[0].sourceMetadata.sourceFormat = 'cmgfm';
  notebook.sections[0].sourceMetadata.rawNodeMetadata = {
    custom_section_note: 'section "value"'
  };
  notebook.sections[0].pages[0].sourceMetadata.rawPageMetadata = {
    tags: '["Priority", "Research"]',
    anchors: 'p1@block:0123456789abcdef',
    sources: 'n|web|https%3A%2F%2Fexample.test|Reference',
    linked: 'p1=n',
    custom_note: 'say "hello" & keep it'
  };
  notebook.sections[0].pages[0].sourceMetadata.unmappedMetadataKeys = [
    'tags', 'anchors', 'sources', 'linked', 'custom_note'
  ];

  const plan = createNoteCraftExportPlan(notebook, options());
  const root = plan.files.find(file => file.path === 'my-notes/_node.toml').content;
  const group = plan.files.find(file => file.path === 'my-notes/work/_node.toml').content;
  const nestedGroup = plan.files.find(file => file.path === 'my-notes/work/projects/_node.toml').content;
  const section = plan.files.find(file => file.path === 'my-notes/work/projects/planning/_node.toml').content;
  const page = plan.files.find(file => file.path.endsWith('/meeting-notes/index.html')).content;

  assert.match(root, /format = "cmgfm"/);
  assert.match(root, /custom_notebook_key = "root value"/);
  assert.match(group, /format = "cmgfm"/);
  assert.match(group, /custom_group_flag = true/);
  assert.match(nestedGroup, /format = "html"/);
  assert.match(nestedGroup, /custom_group_count = 42/);
  assert.match(section, /format = "cmgfm"/);
  assert.match(section, /custom_section_note = "section \\"value\\""/);
  assert.match(page, /<meta name="notecraft:tags" content="\[&quot;Priority&quot;, &quot;Research&quot;\]">/);
  assert.match(page, /<meta name="notecraft:anchors" content="p1@block:0123456789abcdef">/);
  assert.match(page, /<meta name="notecraft:sources" content="n\|web\|https%3A%2F%2Fexample\.test\|Reference">/);
  assert.match(page, /<meta name="notecraft:linked" content="p1=n">/);
  assert.match(page, /<meta name="notecraft:custom_note" content="say &quot;hello&quot; &amp; keep it">/);
  assert.equal(plan.warnings.some(warning => warning.code === 'unknown_source_metadata_not_preserved'), false);
});

test('reports unsupported opaque metadata rather than writing unsafe keys or values', () => {
  const notebook = createNotebook();
  notebook.sections[0].pages[0].sourceMetadata.rawPageMetadata = {
    'bad key': 'value',
    custom_script: 'line one\nline two'
  };
  notebook.sections[0].pages[0].sourceMetadata.unmappedMetadataKeys = ['bad key', 'custom_script'];
  notebook.sourceMetadata.rawNodeMetadata = {
    'invalid key': 'not written'
  };

  const plan = createNoteCraftExportPlan(notebook, options());
  const page = plan.files.find(file => file.path.endsWith('/meeting-notes/index.html')).content;
  const root = plan.files.find(file => file.path === 'my-notes/_node.toml').content;

  assert.doesNotMatch(page, /notecraft:bad key|line one/);
  assert.doesNotMatch(root, /invalid key/);
  assert.ok(plan.warnings.some(warning => warning.code === 'source_metadata_not_exported'));
  assert.ok(plan.warnings.some(warning => warning.code === 'unknown_source_metadata_not_preserved'));
});



test('writes an unchanged imported Markdown page back to index.md with refreshed front matter', () => {
  const { markdownToHtml, contentFingerprint } = require('../src/notes-markdown');
  const notebook = createNotebook();
  const body = '\n# Original heading\n\nUse **bold**, [the guide](https://example.com), and a table.\n';
  const page = notebook.sections[0].pages[0];
  page.content = markdownToHtml(body);
  page.sourceMetadata = {
    provider: 'notecraft',
    formatVersion: 0,
    sourceId: id(5),
    contentFile: 'index.md',
    originalMarkdownBody: body,
    markdownHtmlFingerprint: contentFingerprint(page.content)
  };
  page.attachments = [];
  page.title = 'Updated page title';
  page.order = 30;
  page.createdAt = '2026-12-15T01:02:03.000Z';
  page.updatedAt = '2026-12-16T04:05:06.000Z';

  const plan = createNoteCraftExportPlan(notebook, options());
  // The page folder follows the current title, so a renamed page moves to a new folder.
  const sourceFile = plan.files.find(file => file.path.endsWith('/updated-page-title/index.md'));
  assert.ok(sourceFile);
  assert.match(sourceFile.content, /^---\nid: [a-f0-9]{20}\ntitle: "Updated page title"\norder: 30\ncreated: "2026-12-15T01:02:03Z"\nupdated: "2026-12-16T04:05:06Z"\n---\n/);
  assert.ok(sourceFile.content.endsWith(body));
  assert.doesNotMatch(sourceFile.content, /<h1>|<strong>|<a href=/);
  assert.equal(plan.files.some(file => file.path.endsWith('/updated-page-title/index.html')), false);
  assert.equal(plan.warnings.some(warning => warning.code === 'source_markdown_written_as_html'), false);
});

test('exports edited imported Markdown pages as Brightdesk HTML instead of restoring stale source', () => {
  const { markdownToHtml, contentFingerprint } = require('../src/notes-markdown');
  const notebook = createNotebook();
  const page = notebook.sections[0].pages[0];
  const originalBody = '# Original page';
  page.content = markdownToHtml(originalBody);
  page.sourceMetadata = {
    provider: 'notecraft',
    formatVersion: 0,
    contentFile: 'index.md',
    originalMarkdownBody: originalBody,
    markdownHtmlFingerprint: contentFingerprint(page.content)
  };
  page.content = '<p>Brightdesk edit</p>';
  const plan = createNoteCraftExportPlan(notebook, options());
  assert.ok(plan.files.some(file => file.path.endsWith('/meeting-notes/index.html')));
  assert.equal(plan.files.some(file => file.path.endsWith('/meeting-notes/index.md')), false);
  assert.ok(plan.warnings.some(warning => warning.code === 'source_markdown_written_as_html'));
});

test('reports when an imported NoteCraft Markdown page is exported as index.html', () => {
  const notebook = createNotebook();
  notebook.sections[0].pages[0].sourceMetadata.contentFile = 'index.md';
  const plan = createNoteCraftExportPlan(notebook, options());
  assert.ok(plan.files.some(file => file.path.endsWith('/meeting-notes/index.html')));
  assert.ok(plan.warnings.some(warning => warning.code === 'source_markdown_written_as_html'));
});

test('requires a sanitizer before exporting HTML content', () => {
  assert.throws(
    () => createNoteCraftExportPlan(createNotebook(), { createId: () => id(9), now: () => '2026-12-14T05:00:00Z' }),
    /sanitize/i
  );
});

test('reports inline image placement loss instead of implying it is preserved', () => {
  const notebook = createNotebook();
  notebook.sections[0].pages[0].content = '<p>Intro</p><img src="assets/diagram.png" alt="Architecture">';
  const plan = createNoteCraftExportPlan(notebook, options({
    sanitizeHtml: html => html
  }));
  assert.ok(plan.warnings.some(warning => warning.code === 'inline_media_layout_not_preserved'));
});


test('writes a NoteCraft export that the Brightdesk folder inspector can read back', async () => {
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notecraft-roundtrip-'));
  const attachmentBytes = Buffer.from('PDF');
  try {
    const notebook = createNotebook();
    notebook.sections[0].pages[0].attachments[0].sha256 =
      crypto.createHash('sha256').update(attachmentBytes).digest('hex');
    const plan = createNoteCraftExportPlan(notebook, options());
    await writeNoteCraftExport({
      selectedParentDirectory: parent,
      plan,
      readAttachmentBase64: async () => attachmentBytes.toString('base64')
    });

    const folder = path.join(parent, plan.rootFolderName);
    const inspected = await inspectNoteCraftNotebook({ selectedPath: folder });
    assert.equal(inspected.format, 'notecraft-folder');
    assert.equal(inspected.formatVersion, 0);
    assert.equal(inspected.summary.pages, 2);
    assert.equal(inspected.summary.sections, 1);
    assert.equal(inspected.summary.attachments, 1);

    assert.equal(inspected.notebook.title, 'My Notes');
    const allNodes = [];
    const collect = nodes => nodes.forEach(node => {
      allNodes.push(node);
      collect(node.children || []);
    });
    collect(inspected.nodes);
    const sectionNode = allNodes.find(node => node.kind === 'section');
    assert.equal(sectionNode.title, 'Planning');
    const pageNode = allNodes.find(node => node.kind === 'page' && node.title === 'Meeting notes');
    assert.ok(pageNode);
    assert.equal(pageNode.contentFile, 'index.html');
    assert.equal(pageNode.attachments[0].fileName, 'agenda.pdf');
  } finally {
    await fs.rm(parent, { recursive: true, force: true });
  }
});


test('normalises invalid sibling section-group orders to distinct stable positions', () => {
  const notebook = createNotebook();
  notebook.sectionGroups = [{
    id: 'brightdesk-work-group',
    title: 'Work',
    sourceMetadata: {
      provider: 'notecraft',
      sourceGroups: [{ id: id(7), title: 'Work', order: -1 }]
    }
  }, {
    id: 'brightdesk-personal-group',
    title: 'Personal',
    sourceMetadata: {
      provider: 'notecraft',
      sourceGroups: [{ id: id(8), title: 'Personal', order: -2 }]
    }
  }];
  notebook.sections[0].groupId = 'brightdesk-work-group';

  const plan = createNoteCraftExportPlan(notebook, options());
  const work = plan.files.find(file => file.path === 'my-notes/work/_node.toml');
  const personal = plan.files.find(file => file.path === 'my-notes/personal/_node.toml');

  assert.match(work.content, /order = 10/);
  assert.match(personal.content, /order = 20/);
  assert.equal(plan.warnings.filter(warning => warning.code === 'order_normalized').length, 2);
});

test('reports malformed source-group provenance instead of silently dropping it', () => {
  const notebook = createNotebook();
  notebook.sourceMetadata.provider = 'onenote';
  notebook.sourceMetadata.sourceGroupPath = ['Work', 42];
  notebook.sourceMetadata.sourceGroups = [{
    id: [],
    title: 'Work',
    order: 10
  }];

  const plan = createNoteCraftExportPlan(notebook, options());
  const codes = plan.warnings.map(warning => warning.code);

  assert.ok(codes.includes('source_metadata_not_exported'));
  const root = plan.files.find(file => file.path === 'my-notes/_node.toml').content;
  assert.doesNotMatch(root, /sourceGroups|sourceGroupPath/);
});


test('omits oversized foreign source provenance with a compatibility warning', () => {
  const notebook = createNotebook();
  notebook.sourceMetadata = {
    provider: 'onenote',
    formatVersion: 1,
    sourceId: 'onenote-large-source',
    sourceGroupPath: Array.from({ length: 32 }, () => 'x'.repeat(512))
  };

  const plan = createNoteCraftExportPlan(notebook, options());
  const rootNode = plan.files.find(file => file.path === plan.rootFolderName + '/_node.toml');

  assert.ok(rootNode);
  assert.doesNotMatch(rootNode.content, /brightdesk_source_metadata/);
  assert.ok(plan.warnings.some(warning =>
    warning.code === 'source_metadata_not_exported' &&
    /exceeded the bounded source metadata size/i.test(warning.message)
  ));
});

test('falls back to sanitized HTML when an unchanged Markdown source holds active content', () => {
  const { markdownToHtml, contentFingerprint } = require('../src/notes-markdown');
  for (const body of ['# Plan\n\n<script>alert(1)</script>\n', '[open](javascript:alert(1))\n']) {
    const notebook = createNotebook();
    const page = notebook.sections[0].pages[0];
    page.content = markdownToHtml(body);
    page.sourceMetadata = {
      provider: 'notecraft', formatVersion: 0, contentFile: 'index.md',
      originalMarkdownBody: body, markdownHtmlFingerprint: contentFingerprint(page.content)
    };
    const plan = createNoteCraftExportPlan(notebook, options());
    assert.equal(plan.files.some(file => file.path.endsWith('/index.md')), false, body);
    assert.ok(plan.warnings.some(warning => warning.code === 'source_markdown_written_as_html'), body);
  }
});

test('the export writer applies its safety checks to Markdown pages', () => {
  const { validateExportPlan } = require('../vendor-notecraft/notes-notecraft-export-runtime');
  const planWith = (name, content) => {
    const plan = createNoteCraftExportPlan(createNotebook(), options());
    const files = plan.files.map(file => file.path.endsWith('/meeting-notes/index.html')
      ? { ...file, path: file.path.replace('index.html', name), content } : file);
    return { ...plan, files };
  };
  assert.doesNotThrow(() => validateExportPlan(planWith('index.md', '---\nid: x\n---\n# Plan\n')));
  assert.throws(() => validateExportPlan(planWith('index.md', '<script>alert(1)</script>')), /active or unsafe HTML/);
  assert.throws(() => validateExportPlan(planWith('index.md', '[x](javascript:alert(1))')), /unsafe URL/);
  assert.throws(() => validateExportPlan(planWith('index.txt', 'plain')), /unsupported filename/);
});

const planWithPage = content => {
  const notebook = createNotebook();
  notebook.sections[0].pages[0].content = content;
  return createNoteCraftExportPlan(notebook, { sanitizeHtml: value => value });
};

test('ordinary writing that looks like code can be exported', () => {
  for (const text of [
    'If one = 1 and only = 2, then online = yes.',
    'Metadata: none. Data: 5 rows. Profile: ready. See file: report.',
    'Use onclick = handler, or javascript: links, with care.'
  ]) {
    const html = planWithPage('<p title="data: notes">' + text + '</p>');
    assert.ok(html.files.some(file => file.kind === 'page' && file.content.includes(text)), text);
    assert.equal(unsafePageContent('<p>' + text + '</p>'), null, text);
    assert.equal(unsafePageContent(text, true), null, text);
  }
});

test('event handlers and unsafe addresses inside tags are still refused', () => {
  for (const markup of [
    '<img src="x" onerror="alert(1)">',
    '<img src="x"onerror=alert(1)>',
    '<img/onerror=alert(1) src=x>',
    '<a " onclick=alert(1)>x</a>',
    '<p ONCLICK\n=\n"alert(1)">x</p>',
    '<p title=">" onclick="alert(1)">x</p>',
    '<textarea><a title="</textarea><img src=x onerror=alert(1)>"></a>',
    '<!-- <a title=\'--><img src=x onerror=alert(1)>',
    '<a href="java&#115;cript:alert(1)">x</a>',
    '<a href="java&Tab;script&colon;alert(1)">x</a>',
    '<a href=" javascript:alert(1)">x</a>',
    '<a href="data:text/html,x">x</a>',
    '<p style="background:url(javascript:alert(1))">x</p>'
  ]) {
    assert.throws(() => planWithPage(markup), /active or unsafe markup/, markup);
    assert.notEqual(unsafePageContent(markup), null, markup);
    assert.notEqual(unsafePageContent(markup, true), null, markup);
  }
});

test('the safety check stays fast on large or deeply nested pages', () => {
  // Time spent by the processor, so waiting for other tests on a busy machine does not count.
  const started = process.cpuUsage();
  unsafePageContent('<a x="'.repeat(200000));
  unsafePageContent('<a x='.repeat(200000));
  assert.notEqual(unsafePageContent('<a/x='.repeat(200000)), null);
  const { user, system } = process.cpuUsage(started);
  const spent = (user + system) / 1000;
  assert.ok(spent < 5000, `It took ${spent} ms of processor time.`);
});
