'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {
  inspectNoteCraftNotebook,
  prepareNoteCraftImport,
  NOTECRAFT_FORMAT_PROFILE,
  DEFAULT_LIMITS
} = require('../vendor/notecraft/notes-notecraft-runtime');

let sequence = 1;
function nextId() {
  return String(sequence++).padStart(20, '0');
}

async function makeNotebook(root, options = {}) {
  await fs.mkdir(root, { recursive: true });
  const id = options.id || nextId();
  const title = options.title || 'Research Notebook';
  await fs.writeFile(path.join(root, '_node.toml'), [
    'kind = "notebook"',
    'title = "' + title + '"',
    'id = "' + id + '"',
    'order = 10',
    'format = "html"',
    'created = "2026-12-01T09:00:00Z"',
    'color = "blue"'
  ].join('\n'));
  return { id, title };
}

async function makeContainer(directory, kind, title, options = {}) {
  await fs.mkdir(directory, { recursive: true });
  const id = options.id || nextId();
  const lines = [
    'kind = "' + kind + '"',
    'title = "' + title + '"',
    'id = "' + id + '"',
    'order = ' + (options.order ?? 10)
  ];
  if (options.protected !== undefined) lines.push('protected = ' + options.protected);
  if (options.format) lines.push('format = "' + options.format + '"');
  await fs.writeFile(path.join(directory, '_node.toml'), lines.join('\n'));
  return { id, title, kind };
}

async function makeMarkdownPage(directory, title, options = {}) {
  await fs.mkdir(directory, { recursive: true });
  const id = options.id || nextId();
  const source = [
    '---',
    'id: ' + id,
    'title: "' + title + '"',
    'order: ' + (options.order ?? 10),
    'created: 2026-12-01T09:00:00Z',
    'updated: 2026-12-01T10:00:00Z',
    'tags: []',
    '---',
    '',
    '# ' + title,
    '',
    'Page content.'
  ].join('\n');
  await fs.writeFile(path.join(directory, 'index.md'), source);
  return { id, title, source };
}

async function makeHtmlPage(directory, title, options = {}) {
  await fs.mkdir(directory, { recursive: true });
  const id = options.id || nextId();
  const source = '<!doctype html><html><head><meta charset="utf-8"><title>' + title +
    '</title><meta name="notecraft:id" content="' + id +
    '"><meta name="notecraft:order" content="' + (options.order ?? 10) +
    '"><meta name="notecraft:created" content="2026-12-01T09:00:00Z"></head><body><h1>' +
    title + '</h1><p>Page content.</p></body></html>';
  await fs.writeFile(path.join(directory, 'index.html'), source);
  return { id, title, source };
}

async function temporaryNotebook(t) {
  sequence = 1;
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notecraft-preview-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const notebookPath = path.join(directory, 'Research Notebook');
  const notebook = await makeNotebook(notebookPath);
  return { directory, notebookPath, notebook };
}

test('prepares a local NoteCraft import plan with UTF-8 page content and verified attachment bytes', async t => {
  const { notebookPath } = await temporaryNotebook(t);
  await makeContainer(path.join(notebookPath, 'work'), 'section', 'Work');
  await makeMarkdownPage(path.join(notebookPath, 'work', 'meeting'), 'Meeting');
  const assets = path.join(notebookPath, 'work', 'meeting', 'assets');
  await fs.mkdir(assets);
  const attachmentBytes = Buffer.from('local NoteCraft attachment', 'utf8');
  await fs.writeFile(path.join(assets, 'minutes.txt'), attachmentBytes);
  const before = await fs.readFile(path.join(notebookPath, 'work', 'meeting', 'index.md'), 'utf8');

  const result = await prepareNoteCraftImport({ selectedPath: notebookPath, createId: (() => { let id = 0; return () => 'import-' + ++id; })() });

  assert.equal(result.preview.readOnlyInspection, true);
  assert.equal(result.plan.notebook.title, 'Research Notebook');
  assert.equal(result.plan.summary.pages, 1);
  assert.equal(result.plan.summary.attachments, 1);
  const importedPage = result.plan.notebook.sections[0].pages[0];
  assert.match(importedPage.content, /<h1>Meeting<\/h1>/);
  assert.equal(importedPage.resources[0].fileName, 'minutes.txt');
  assert.equal(Buffer.from(importedPage.resources[0].dataBase64, 'base64').compare(attachmentBytes), 0);
  assert.equal(await fs.readFile(path.join(notebookPath, 'work', 'meeting', 'index.md'), 'utf8'), before);
});

test('rejects invalid UTF-8 page content before building an import plan', async t => {
  const { notebookPath } = await temporaryNotebook(t);
  await makeContainer(path.join(notebookPath, 'work'), 'section', 'Work');
  const pagePath = path.join(notebookPath, 'work', 'invalid');
  await fs.mkdir(pagePath);
  await fs.writeFile(path.join(pagePath, 'index.md'), Buffer.from([0xff, 0xfe, 0xff]));

  await assert.rejects(
    prepareNoteCraftImport({ selectedPath: notebookPath }),
    /invalid UTF-8|UTF-8/i
  );
});

test('identifies the documented unstable NoteCraft folder format profile', () => {
  assert.equal(NOTECRAFT_FORMAT_PROFILE.version, 0);
  assert.equal(NOTECRAFT_FORMAT_PROFILE.status, 'unstable');
  assert.equal(NOTECRAFT_FORMAT_PROFILE.hasEmbeddedVersionMarker, false);
});

test('inspects notebook, section, page, subpage and attachment metadata without changing the source', async t => {
  const { notebookPath, notebook } = await temporaryNotebook(t);
  const section = await makeContainer(path.join(notebookPath, 'projects'), 'section', 'Projects');
  const page = await makeMarkdownPage(path.join(notebookPath, 'projects', 'launch-plan'), 'Launch plan');
  const subpage = await makeHtmlPage(path.join(notebookPath, 'projects', 'launch-plan', 'tasks'), 'Tasks');
  const assets = path.join(notebookPath, 'projects', 'launch-plan', 'assets');
  await fs.mkdir(assets);
  await fs.writeFile(path.join(assets, 'diagram.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const before = await fs.readFile(path.join(notebookPath, 'projects', 'launch-plan', 'index.md'), 'utf8');

  const result = await inspectNoteCraftNotebook({ selectedPath: notebookPath });

  assert.equal(result.notebook.id, notebook.id);
  assert.equal(result.notebook.title, notebook.title);
  assert.equal(result.nodes.length, 1);
  assert.equal(result.nodes[0].kind, 'section');
  assert.equal(result.nodes[0].id, section.id);
  assert.equal(result.nodes[0].children.length, 1);
  assert.equal(result.nodes[0].children[0].kind, 'page');
  assert.equal(result.nodes[0].children[0].id, page.id);
  assert.equal(result.nodes[0].children[0].children[0].id, subpage.id);
  assert.equal(result.summary.sections, 1);
  assert.equal(result.summary.pages, 2);
  assert.equal(result.summary.nestedPages, 1);
  assert.equal(result.summary.attachments, 1);
  assert.deepEqual(result.warnings.map(warning => warning.code), ['unstable_format', 'unmapped_page_metadata'],
    'the draft format limitation and the unmapped page tags must be visible');
  assert.equal(result.summary.warnings, 2);
  assert.equal(await fs.readFile(path.join(notebookPath, 'projects', 'launch-plan', 'index.md'), 'utf8'), before);
  assert.equal(result.nodes[0].children[0].attachments[0].relativePath, 'projects/launch-plan/assets/diagram.png');
  assert.equal(result.nodes[0].children[0].contentFile, 'index.md');
});

test('reads only a bounded metadata prefix from a normal larger page file', async t => {
  const { notebookPath } = await temporaryNotebook(t);
  await makeContainer(path.join(notebookPath, 'work'), 'section', 'Work');
  const page = await makeMarkdownPage(path.join(notebookPath, 'work', 'large-but-valid'), 'Long page');
  await fs.appendFile(path.join(notebookPath, 'work', 'large-but-valid', 'index.md'), '\n' + 'x'.repeat(128 * 1024));
  const result = await inspectNoteCraftNotebook({ selectedPath: notebookPath });

  assert.equal(result.summary.pages, 1);
  assert.equal(result.nodes[0].children[0].title, 'Long page');
  assert.ok(result.nodes[0].children[0].contentBytes > 64 * 1024);
  assert.ok(page.source.length > 0);
});

test('handles a valid multibyte UTF-8 character split at the metadata preview boundary', async t => {
  const { notebookPath } = await temporaryNotebook(t);
  await makeContainer(path.join(notebookPath, 'work'), 'section', 'Work');
  const pageDirectory = path.join(notebookPath, 'work', 'unicode-page');
  const page = await makeMarkdownPage(pageDirectory, 'Unicode page');
  const filePath = path.join(pageDirectory, 'index.md');
  const original = Buffer.from(page.source, 'utf8');
  const prefixLength = DEFAULT_LIMITS.maxMetadataBytes;
  const paddingLength = prefixLength - original.length - 1;
  assert.ok(paddingLength > 0);
  const bytes = Buffer.concat([
    original,
    Buffer.alloc(paddingLength, 0x78),
    Buffer.from('€', 'utf8'),
    Buffer.alloc(1024, 0x78)
  ]);
  await fs.writeFile(filePath, bytes);

  const result = await inspectNoteCraftNotebook({ selectedPath: notebookPath });
  assert.equal(result.nodes[0].children[0].title, 'Unicode page');
  assert.equal(result.summary.pages, 1);
});

test('counts both source page files when HTML wins over Markdown', async t => {
  const { notebookPath } = await temporaryNotebook(t);
  await makeContainer(path.join(notebookPath, 'ideas'), 'section', 'Ideas');
  const pageDirectory = path.join(notebookPath, 'ideas', 'ambiguous');
  await makeHtmlPage(pageDirectory, 'HTML title');
  await fs.writeFile(path.join(pageDirectory, 'index.md'), '---\nid: 00000000000000000099\ntitle: "Markdown title"\n---\n\nIgnored alternative.');
  const expectedBytes = (
    await Promise.all([
      path.join(notebookPath, '_node.toml'),
      path.join(notebookPath, 'ideas', '_node.toml'),
      path.join(pageDirectory, 'index.html'),
      path.join(pageDirectory, 'index.md')
    ].map(file => fs.stat(file).then(stat => stat.size)))
  ).reduce((total, size) => total + size, 0);

  const result = await inspectNoteCraftNotebook({ selectedPath: notebookPath });
  assert.equal(result.summary.totalBytes, expectedBytes);
  assert.equal(result.nodes[0].children[0].contentFile, 'index.html');
});



test('preserves unknown page metadata values and custom node metadata for round-trip export', async t => {
  const { notebookPath } = await temporaryNotebook(t);
  await fs.appendFile(path.join(notebookPath, '_node.toml'), '\ncustom_notebook_key = "root value"\n');
  await makeContainer(path.join(notebookPath, 'work'), 'section', 'Work');
  await fs.appendFile(path.join(notebookPath, 'work', '_node.toml'), '\nCustom_Section_Number = 42\n');
  const pageDirectory = path.join(notebookPath, 'work', 'metadata-page');
  await fs.mkdir(pageDirectory, { recursive: true });
  await fs.writeFile(path.join(pageDirectory, 'index.md'), [
    '---',
    'id: 00000000000000000042',
    'title: "Metadata page"',
    'order: 10',
    'tags: ["Priority", "Research"]',
    'anchors: "p1@block:0123456789abcdef"',
    'sources: "n|web|https%3A%2F%2Fexample.test|Reference"',
    'linked: "p1=n"',
    'custom_note: "keep this value"',
    '---',
    '',
    '# Metadata page'
  ].join('\n'));
  const htmlPage = path.join(notebookPath, 'work', 'html-page');
  await makeHtmlPage(htmlPage, 'HTML metadata');
  const htmlPath = path.join(htmlPage, 'index.html');
  const html = await fs.readFile(htmlPath, 'utf8');
  await fs.writeFile(htmlPath, html.replace('</head>',
    '<meta name="notecraft:anchors" content="html-p1@block:abcdef0123456789">' +
    '<meta name="notecraft:custom_html" content="html metadata value"></head>'));

  const result = await inspectNoteCraftNotebook({ selectedPath: notebookPath });
  const section = result.nodes[0];
  const markdown = section.children.find(node => node.title === 'Metadata page');
  const htmlNode = section.children.find(node => node.title === 'HTML metadata');

  assert.equal(result.notebook.rawNodeMetadata.custom_notebook_key, 'root value');
  assert.equal(section.rawNodeMetadata.Custom_Section_Number, 42);
  assert.deepEqual(markdown.rawPageMetadata, {
    tags: '["Priority", "Research"]',
    anchors: 'p1@block:0123456789abcdef',
    sources: 'n|web|https%3A%2F%2Fexample.test|Reference',
    linked: 'p1=n',
    custom_note: 'keep this value'
  });
  assert.deepEqual(htmlNode.rawPageMetadata, {
    anchors: 'html-p1@block:abcdef0123456789',
    custom_html: 'html metadata value'
  });
  assert.deepEqual(markdown.unmappedMetadataKeys, Object.keys(markdown.rawPageMetadata));
});



test('retains default page formats on NoteCraft section groups and sections', async t => {
  const { notebookPath } = await temporaryNotebook(t);
  await makeContainer(path.join(notebookPath, 'work'), 'section-group', 'Work', { format: 'cmgfm' });
  await makeContainer(path.join(notebookPath, 'work', 'planning'), 'section', 'Planning', { format: 'html' });

  const result = await inspectNoteCraftNotebook({ selectedPath: notebookPath });
  assert.equal(result.nodes[0].kind, 'section-group');
  assert.equal(result.nodes[0].format, 'cmgfm');
  assert.equal(result.nodes[0].children[0].kind, 'section');
  assert.equal(result.nodes[0].children[0].format, 'html');
});

test('uses NoteCraft ordering before folder names when listing sibling nodes', async t => {
  const { notebookPath } = await temporaryNotebook(t);
  await makeContainer(path.join(notebookPath, 'zeta'), 'section', 'Zeta', { order: 20 });
  await makeContainer(path.join(notebookPath, 'alpha'), 'section', 'Alpha', { order: 10 });

  const result = await inspectNoteCraftNotebook({ selectedPath: notebookPath });
  assert.deepEqual(result.nodes.map(node => node.title), ['Alpha', 'Zeta']);
});

test('uses HTML when a page contains both index files and reports the ambiguity', async t => {
  const { notebookPath } = await temporaryNotebook(t);
  const section = await makeContainer(path.join(notebookPath, 'ideas'), 'section', 'Ideas');
  await makeHtmlPage(path.join(notebookPath, 'ideas', 'page'), 'HTML title');
  await fs.writeFile(path.join(notebookPath, 'ideas', 'page', 'index.md'), '---\nid: 00000000000000000099\ntitle: "Markdown title"\n---\n');
  const result = await inspectNoteCraftNotebook({ selectedPath: notebookPath });

  assert.equal(result.nodes[0].id, section.id);
  assert.equal(result.nodes[0].children[0].contentFile, 'index.html');
  assert.equal(result.nodes[0].children[0].title, 'HTML title');
  assert.ok(result.warnings.some(warning => /both index\.html and index\.md/i.test(warning.message)));
});

test('skips hidden NoteCraft metadata folders but reports that they are outside this preview import scope', async t => {
  const { notebookPath } = await temporaryNotebook(t);
  await fs.mkdir(path.join(notebookPath, '.notecraft', 'versions'), { recursive: true });
  await fs.writeFile(path.join(notebookPath, '.notecraft', 'pens.txt'), 'notecraft-pens 1\n');
  const result = await inspectNoteCraftNotebook({ selectedPath: notebookPath });

  assert.equal(result.summary.hiddenEntries, 1);
  assert.ok(result.warnings.some(warning => /hidden source metadata/i.test(warning.message)));
});

test('rejects a selected path that is not a NoteCraft notebook folder', async t => {
  const { directory } = await temporaryNotebook(t);
  await assert.rejects(
    inspectNoteCraftNotebook({ selectedPath: directory }),
    /root folder must contain a notebook _node\.toml/i
  );
});

test('rejects protected sections instead of reading encrypted or in-transition content', async t => {
  const { notebookPath } = await temporaryNotebook(t);
  await makeContainer(path.join(notebookPath, 'private'), 'section', 'Private', { protected: true });
  await fs.writeFile(path.join(notebookPath, 'private', '_protected.ncsafe'), 'NCSAFE1\0');
  await assert.rejects(
    inspectNoteCraftNotebook({ selectedPath: notebookPath }),
    /password-protected source sections are not supported/i
  );
});

test('rejects symbolic links rather than following a source entry outside the selected notebook', async t => {
  const { notebookPath, directory } = await temporaryNotebook(t);
  const outside = path.join(directory, 'outside');
  await fs.mkdir(outside);
  await fs.writeFile(path.join(outside, '_node.toml'), 'kind = "section"\ntitle = "Outside"\nid = "00000000000000000099"');
  try {
    await fs.symlink(outside, path.join(notebookPath, 'linked'), 'dir');
  } catch (error) {
    if (['EPERM', 'EACCES', 'ENOSYS', 'EINVAL'].includes(error.code)) {
      t.skip('The current platform does not permit creating a directory symbolic link.');
      return;
    }
    throw error;
  }
  await assert.rejects(
    inspectNoteCraftNotebook({ selectedPath: notebookPath }),
    /symbolic link/i
  );
});

test('rejects duplicate NoteCraft IDs and invalid child-kind hierarchies', async t => {
  const { notebookPath, directory } = await temporaryNotebook(t);
  const section = await makeContainer(path.join(notebookPath, 'work'), 'section', 'Work');
  const first = await makeHtmlPage(path.join(notebookPath, 'work', 'first'), 'First');
  await makeMarkdownPage(path.join(notebookPath, 'work', 'second'), 'Second', { id: first.id });
  await assert.rejects(inspectNoteCraftNotebook({ selectedPath: notebookPath }), /duplicate source ID/i);

  const secondNotebookPath = path.join(directory, 'Bad hierarchy');
  await makeNotebook(secondNotebookPath);
  await makeContainer(path.join(secondNotebookPath, 'section'), 'section', 'Section');
  await makeContainer(path.join(secondNotebookPath, 'section', 'nested-group'), 'section-group', 'Not allowed');
  await assert.rejects(inspectNoteCraftNotebook({ selectedPath: secondNotebookPath }), /not allowed below a section/i);
  assert.equal(section.kind, 'section');
});

test('rejects page files above the configured per-page limit during preview', async t => {
  const { notebookPath } = await temporaryNotebook(t);
  await makeContainer(path.join(notebookPath, 'work'), 'section', 'Work');
  const page = path.join(notebookPath, 'work', 'large');
  await fs.mkdir(page, { recursive: true });
  await fs.writeFile(path.join(page, 'index.md'), Buffer.alloc(65, 0x61));
  await assert.rejects(inspectNoteCraftNotebook({ selectedPath: notebookPath, limits: { maxPageBytes: 64 } }), /page file exceeds the source preview limit/i);
});

test('honours an already-aborted signal before touching the source folder', async t => {
  const { notebookPath } = await temporaryNotebook(t);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    inspectNoteCraftNotebook({ selectedPath: notebookPath, signal: controller.signal }),
    error => error.name === 'AbortError'
  );
});
