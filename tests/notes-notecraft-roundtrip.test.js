'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const { createNoteCraftExportPlan } = require('../vendor-notecraft/notes-notecraft-export');
const { writeNoteCraftExport } = require('../vendor-notecraft/notes-notecraft-export-runtime');
const { prepareNoteCraftImport } = require('../vendor-notecraft/notes-notecraft-runtime');

const sourceId = digit => String(digit).repeat(20);
const attachmentBytes = Buffer.from('abc', 'utf8');
const attachmentHash = crypto.createHash('sha256').update(attachmentBytes).digest('hex');

function createNotebook() {
  return {
    id: 'brightdesk-notebook',
    title: 'Roundtrip Notebook',
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-11T11:00:00.000Z',
    sourceMetadata: {
      provider: 'notecraft',
      formatVersion: 0,
      sourceId: sourceId(1),
      defaultPageFormat: 'cmgfm',
      rawNodeMetadata: { custom_notebook_key: 'root value' }
    },
    sectionGroups: [{
      id: 'brightdesk-group',
      title: 'Work',
      sourceMetadata: {
        provider: 'notecraft',
        formatVersion: 0,
        sourceGroupPath: ['Work'],
        sourceGroups: [{
          id: sourceId(2),
          title: 'Work',
          order: -1,
          format: 'cmgfm',
          rawNodeMetadata: { custom_group_flag: true }
        }]
      }
    }],
    sections: [{
      id: 'brightdesk-section',
      title: 'Planning',
      groupId: 'brightdesk-group',
      order: -2,
      createdAt: '2026-12-10T10:00:00.000Z',
      updatedAt: '2026-12-11T11:00:00.000Z',
      sourceMetadata: {
        provider: 'notecraft',
        formatVersion: 0,
        sourceId: sourceId(3),
        sourceFormat: 'html',
        rawNodeMetadata: { custom_section_note: 'section value' }
      },
      pages: [{
        id: 'brightdesk-page',
        title: 'Meeting',
        content: '<p>Meeting notes.</p>',
        format: 'html',
        parentPageId: null,
        order: -3,
        createdAt: '2026-12-10T10:00:00.000Z',
        updatedAt: '2026-12-11T11:00:00.000Z',
        attachments: [{
          id: '11111111-1111-4111-8111-111111111111',
          fileName: 'agenda.txt',
          mimeType: 'text/plain',
          sizeBytes: attachmentBytes.length,
          sha256: attachmentHash
        }],
        sourceMetadata: {
          provider: 'notecraft',
          formatVersion: 0,
          sourceId: sourceId(4),
          rawPageMetadata: { custom_note: 'page value' },
          unmappedMetadataKeys: ['custom_note']
        }
      }, {
        id: 'brightdesk-child-page',
        title: 'Actions',
        content: '<p>Follow-up actions.</p>',
        format: 'html',
        parentPageId: 'brightdesk-page',
        order: 4294967296,
        attachments: [],
        sourceMetadata: {
          provider: 'notecraft',
          formatVersion: 0,
          sourceId: sourceId(5),
          rawPageMetadata: {}
        }
      }]
    }]
  };
}

test('round-trips unchanged imported Markdown bodies through index.md without flattening their source syntax', async t => {
  const parentDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-markdown-source-roundtrip-'));
  t.after(() => fs.rm(parentDirectory, { recursive: true, force: true }));

  const { markdownToHtml, contentFingerprint } = require('../src/notes-markdown');
  const notebook = createNotebook();
  const page = notebook.sections[0].pages[0];
  const markdownBody = '\n# Original outline\n\n- Keep **bold** text\n- Keep the [reference](https://example.com/path)\n\n| Key | Value |\n| --- | --- |\n| A | B |\n';
  page.content = markdownToHtml(markdownBody);
  page.attachments = [];
  page.sourceMetadata = {
    provider: 'notecraft',
    formatVersion: 0,
    sourceId: sourceId(4),
    contentFile: 'index.md',
    originalMarkdownBody: markdownBody,
    markdownHtmlFingerprint: contentFingerprint(page.content),
    rawPageMetadata: {}
  };

  const plan = createNoteCraftExportPlan(notebook, {
    createId: (() => {
      let sequence = 70;
      return () => String(sequence++).padStart(20, '0');
    })(),
    now: () => '2026-12-16T07:00:00.000Z',
    sanitizeHtml: html => html
  });
  assert.ok(plan.files.some(file => file.path.endsWith('/meeting/index.md')));
  const written = await writeNoteCraftExport({
    selectedParentDirectory: parentDirectory,
    plan,
    readAttachmentBase64: async () => assert.fail('this page has no attachments to read')
  });
  const selectedPath = path.join(parentDirectory, written.folderName);
  const imported = await prepareNoteCraftImport({
    selectedPath,
    createId: (() => {
      let sequence = 200;
      return () => 'markdown-reimport-' + sequence++;
    })()
  });
  const importedPage = imported.plan.notebook.sections[0].pages[0];
  assert.equal(importedPage.sourceMetadata.contentFile, 'index.md');
  assert.equal(importedPage.sourceMetadata.originalMarkdownBody, markdownBody);
  assert.match(importedPage.content, /<strong>bold<\/strong>/);
  assert.equal(imported.plan.warnings.some(warning => warning.code === 'markdown_page_converted'), false);
});

test('writes a NoteCraft folder that Brightdesk can inspect and import again', async t => {
  const parentDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notecraft-roundtrip-'));
  t.after(() => fs.rm(parentDirectory, { recursive: true, force: true }));

  const plan = createNoteCraftExportPlan(createNotebook(), {
    createId: (() => {
      let sequence = 10;
      return () => String(sequence++).padStart(20, '0');
    })(),
    now: () => '2026-12-14T06:00:00.000Z',
    sanitizeHtml: html => html
  });
  const written = await writeNoteCraftExport({
    selectedParentDirectory: parentDirectory,
    plan,
    readAttachmentBase64: async attachment => {
      assert.equal(attachment.id, '11111111-1111-4111-8111-111111111111');
      return attachmentBytes.toString('base64');
    }
  });

  assert.ok(plan.warnings.some(warning => warning.code === 'order_normalized'));

  const selectedPath = path.join(parentDirectory, written.folderName);
  const imported = await prepareNoteCraftImport({
    selectedPath,
    createId: (() => {
      let sequence = 1;
      return () => 'brightdesk-import-' + sequence++;
    })()
  });

  assert.equal(imported.preview.readOnlyInspection, true);
  assert.equal(imported.preview.summary.sectionGroups, 1);
  assert.equal(imported.preview.summary.sections, 1);
  assert.equal(imported.preview.summary.pages, 2);
  assert.equal(imported.preview.summary.attachments, 1);

  const notebook = imported.plan.notebook;
  assert.equal(notebook.sourceMetadata.sourceId, sourceId(1));
  assert.equal(notebook.sourceMetadata.defaultPageFormat, 'cmgfm');
  assert.equal(notebook.sourceMetadata.rawNodeMetadata.custom_notebook_key, 'root value');
  assert.equal(notebook.sectionGroups[0].sourceMetadata.sourceGroups[0].id, sourceId(2));
  assert.equal(notebook.sectionGroups[0].sourceMetadata.sourceGroups[0].format, 'cmgfm');
  assert.equal(notebook.sectionGroups[0].sourceMetadata.sourceGroups[0].order, 10);
  assert.equal(notebook.sectionGroups[0].sourceMetadata.sourceGroups[0].rawNodeMetadata.custom_group_flag, true);

  const section = notebook.sections[0];
  assert.equal(section.sourceMetadata.sourceId, sourceId(3));
  assert.equal(section.sourceMetadata.rawNodeMetadata.custom_section_note, 'section value');
  assert.equal(section.sourceMetadata.order, 10);
  assert.equal(section.pages.length, 2);

  const page = section.pages[0];
  assert.equal(page.sourceMetadata.sourceId, sourceId(4));
  assert.equal(page.sourceMetadata.contentFile, 'index.html');
  assert.equal(page.sourceMetadata.order, 10);
  assert.equal(page.sourceMetadata.rawPageMetadata.custom_note, 'page value');
  assert.equal(page.resources.length, 1);
  assert.equal(page.resources[0].fileName, 'agenda.txt');
  assert.equal(page.resources[0].dataBase64, attachmentBytes.toString('base64'));

  assert.equal(section.pages[1].sourceMetadata.sourceId, sourceId(5));
  assert.equal(section.pages[1].sourceMetadata.order, 10);
  assert.equal(section.pages[1].parentSourcePath, page.sourceRelativePath);
  assert.match(page.content, /Meeting notes\./);
  assert.match(section.pages[1].content, /Follow-up actions\./);
});

test('repeated round trips keep one attachment list and never remove a list the user wrote', async t => {
  const { markdownToHtml, contentFingerprint } = require('../src/notes-markdown');
  const userList = '## Attachments\n\n- [own.txt](assets/own.txt)\n';
  for (const contentFile of ['index.md', 'index.html']) {
    const notebook = createNotebook();
    const [attachment] = notebook.sections[0].pages[0].attachments;
    const body = '# Plan\n\nText\n\n' + userList;
    let page = notebook.sections[0].pages[0];
    page.content = markdownToHtml(body);
    if (contentFile === 'index.md') {
      page.sourceMetadata = {
        provider: 'notecraft', formatVersion: 0, sourceId: sourceId(4), contentFile, originalMarkdownBody: body
      };
    }
    let current = notebook;
    for (let round = 1; round <= 3; round += 1) {
      page = current.sections[0].pages[0];
      page.attachments = [attachment];
      if (page.sourceMetadata?.originalMarkdownBody) {
        page.sourceMetadata.markdownHtmlFingerprint = contentFingerprint(page.content);
      }
      const parentDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-attachment-list-'));
      t.after(() => fs.rm(parentDirectory, { recursive: true, force: true }));
      let sequence = round * 100;
      const plan = createNoteCraftExportPlan(current, {
        createId: () => String(sequence++).padStart(20, '0'),
        now: () => '2026-12-17T00:00:00.000Z',
        sanitizeHtml: html => html
      });
      const exported = plan.files.find(file => file.path.endsWith('/meeting/' + contentFile));
      assert.ok(exported, contentFile);
      // The heading the user wrote plus the one list that this export adds.
      assert.equal(exported.content.match(/Attachments/g).length, 2, contentFile + ' round ' + round);
      assert.equal(exported.content.match(/assets\/agenda\.txt/g).length, 1);
      const written = await writeNoteCraftExport({
        selectedParentDirectory: parentDirectory, plan,
        readAttachmentBase64: async () => attachmentBytes.toString('base64')
      });
      const imported = await prepareNoteCraftImport({ selectedPath: path.join(parentDirectory, written.folderName) });
      current = structuredClone(imported.plan.notebook);
    }
  }
});
