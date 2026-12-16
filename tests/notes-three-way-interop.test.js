'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const { createNoteCraftImportPlan } = require('../vendor/notecraft/notes-notecraft-import');
const { createNoteCraftExportPlan } = require('../vendor/notecraft/notes-notecraft-export');
const { writeNoteCraftExport } = require('../vendor/notecraft/notes-notecraft-export-runtime');
const { prepareNoteCraftImport } = require('../vendor/notecraft/notes-notecraft-runtime');
const { createOneNoteImportPlan } = require('../src/notes-onenote-import');
const { createOneNoteExportManifest } = require('../src/notes-onenote-export');
const NotesService = require('../src/notes-service');

function noteCraftPreview() {
  return {
    format: 'notecraft-folder',
    formatVersion: 0,
    formatStatus: 'unstable',
    readOnlyInspection: true,
    folderName: 'research',
    notebook: {
      id: '00000000000000000001',
      title: 'Research from NoteCraft',
      defaultPageFormat: 'html'
    },
    nodes: [{
      kind: 'section-group',
      id: '00000000000000000002',
      title: 'Work',
      order: 10,
      relativePath: 'work',
      rawNodeMetadata: {},
      children: [{
        kind: 'section',
        id: '00000000000000000005',
        title: 'Planning',
        order: 10,
        format: 'html',
        relativePath: 'work/planning',
        rawNodeMetadata: {},
        children: [{
            kind: 'page',
          id: '00000000000000000003',
        title: 'Project brief',
        order: 10,
        format: 'html',
        contentFile: 'index.html',
        sourceContent: '<html><body><h1>Project brief</h1><p>Shared through Brightdesk.</p></body></html>',
        relativePath: 'work/planning/project-brief',
        rawPageMetadata: {},
        unmappedMetadataKeys: [],
        attachments: [],
        children: [{
          kind: 'page',
          id: '00000000000000000004',
          title: 'Actions',
          order: 20,
          format: 'html',
          contentFile: 'index.html',
          sourceContent: '<html><body><p>Nested actions are included too.</p></body></html>',
          relativePath: 'work/planning/project-brief/actions',
          rawPageMetadata: {},
          unmappedMetadataKeys: [],
          attachments: [],
          children: []
        }]
        }]
      }]
    }],
    summary: { sections: 1, sectionGroups: 1, pages: 2, attachments: 0, attachmentBytes: 0 },
    warnings: [],
    warningsTruncated: 0
  };
}

function oneNoteResponse() {
  const paragraph = text => ({
    kind: 'paragraph',
    text,
    alignment: 'left',
    runs: [],
    tags: []
  });
  return {
    protocolVersion: 1,
    status: 'ok',
    result: {
      kind: 'notebook',
      id: 'onenote-notebook-source',
      title: 'Research from OneNote',
      entries: [{
        kind: 'sectionGroup',
        id: 'onenote-group-parent',
        title: 'Research',
        order: 10,
        entries: [{
          kind: 'sectionGroup',
          id: 'onenote-group',
          title: 'Projects',
          order: 20,
          entries: [{
          kind: 'section',
          id: 'onenote-section',
          title: 'Planning',
          pages: [{
            id: 'onenote-page-parent',
            title: 'Project brief',
            level: 0,
            createdAt: '2026-12-01T10:00:00Z',
            updatedAt: '2026-12-02T11:00:00Z',
            author: null,
            blocks: [paragraph('The OneNote source reaches Brightdesk first.')]
          }, {
            id: 'onenote-page-child',
            title: 'Follow-up',
            level: 1,
            createdAt: '2026-12-03T10:00:00Z',
            updatedAt: '2026-12-04T11:00:00Z',
            author: null,
            blocks: [paragraph('Nested content remains linked.')]
          }]
          }]
        }]
      }],
      attachments: []
    },
    warnings: []
  };
}

function materialiseNoteCraftPlan(plan) {
  let generated = 0;
  const now = () => '2026-12-14T00:00:00.000Z';
  const createId = () => 'three-way-local-' + (++generated);
  const created = NotesService.createNotesWorkspace({
    ownerId: 'local-owner',
    notebookTitle: plan.notebook.title,
    sectionTitle: 'General',
    pageTitle: 'Untitled page',
    now,
    createId
  });
  const notebook = created.notebooks[0];
  notebook.id = plan.notebook.id;
  notebook.title = plan.notebook.title;
  notebook.color = plan.notebook.color || null;
  notebook.sections = [];
  notebook.sectionGroups = [];
  notebook.sourceMetadata = plan.notebook.sourceMetadata || null;

  for (const groupRecord of plan.notebook.sectionGroups) {
    const group = NotesService.createSectionGroup(
      notebook,
      { title: groupRecord.title },
      { now, createId: () => groupRecord.id }
    );
    group.sourceMetadata = groupRecord.sourceMetadata || null;
  }

  for (const sectionRecord of plan.notebook.sections) {
    const section = NotesService.createSection(
      notebook,
      { title: sectionRecord.title, groupId: sectionRecord.groupId || null },
      { now, createId: () => sectionRecord.id }
    );
    section.sourceMetadata = sectionRecord.sourceMetadata || null;
    section.color = sectionRecord.color || null;
    const pageIdsBySourcePath = new Map();
    for (const importedPage of sectionRecord.pages || []) {
      const parentPageId = importedPage.parentSourcePath
        ? pageIdsBySourcePath.get(importedPage.parentSourcePath)
        : null;
      assert.ok(!importedPage.parentSourcePath || parentPageId, 'the NoteCraft plan must refer to an earlier parent page');
      const page = NotesService.createPage(
        notebook,
        section.id,
        {
          title: importedPage.title,
          content: importedPage.content || '',
          format: 'html',
          parentPageId: parentPageId || null
        },
        { now, createId: () => importedPage.id }
      );
      page.sourceMetadata = importedPage.sourceMetadata || null;
      if (importedPage.sourceRelativePath) pageIdsBySourcePath.set(importedPage.sourceRelativePath, page.id);
    }
  }
  const workspace = {
    ...created,
    notebooks: [notebook],
    activeNotebookId: notebook.id,
    activeSectionId: notebook.sections[0]?.id || null,
    activePageId: notebook.sections[0]?.pages[0]?.id || null
  };
  NotesService.validateNotesDocument(workspace);
  return notebook;
}

function deterministicNoteCraftIds() {
  let sequence = 10;
  return () => String(sequence++).padStart(20, '0');
}

function deterministicOneNoteIds() {
  let sequence = 1;
  return () => '10000000-0000-4000-8000-' + String(sequence++).padStart(12, '0');
}

function readTomlSourceMetadata(content) {
  const line = String(content).split('\n')
    .find(item => item.startsWith('brightdesk_source_metadata = '));
  assert.ok(line, 'the NoteCraft node should carry Brightdesk source metadata');
  const encoded = line.slice(line.indexOf('=') + 1).trim();
  return JSON.parse(JSON.parse(encoded));
}

function readPageSourceMetadata(content) {
  const match = String(content).match(/<meta name="notecraft:brightdesk_source_metadata" content="([^"]*)">/);
  assert.ok(match, 'the NoteCraft page should carry Brightdesk source metadata');
  const value = match[1]
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
  return JSON.parse(value);
}

test('NoteCraft import feeds the Brightdesk canonical notebook into the OneNote export planner', () => {
  let importId = 0;
  const imported = createNoteCraftImportPlan(noteCraftPreview(), {
    createId: () => 'brightdesk-notecraft-' + (++importId)
  });

  const notebook = materialiseNoteCraftPlan(imported);
  const manifest = createOneNoteExportManifest(notebook, {
    createId: deterministicOneNoteIds(),
    sanitizeHtml: html => html
  });

  assert.equal(manifest.notebook.title, 'Research from NoteCraft');
  assert.equal(manifest.sections.length, 1);
  assert.equal(manifest.sections[0].title, 'Planning');
  assert.equal(manifest.sectionGroups.length, 1);
  assert.equal(manifest.sectionGroups[0].title, 'Work');
  assert.equal(manifest.sections[0].pages.length, 2);
  assert.equal(manifest.sections[0].pages[0].pageLevel, 1);
  assert.equal(manifest.sections[0].pages[1].pageLevel, 2);
  assert.equal(manifest.sections[0].pages[1].parentExportId, manifest.sections[0].pages[0].exportId);
  const blockText = manifest.sections[0].pages.map(page => page.blocks.map(block => block.text).join('\n')).join('\n');
  assert.match(blockText, /Project brief/);
  assert.match(blockText, /Shared through Brightdesk/);
  assert.match(blockText, /Nested actions are included too/);
});

test('OneNote import feeds the Brightdesk canonical notebook into the NoteCraft export planner', () => {
  let importId = 0;
  const imported = createOneNoteImportPlan(oneNoteResponse(), {
    ownerId: 'local-owner',
    now: () => '2026-12-14T00:00:00.000Z',
    createId: () => 'brightdesk-onenote-' + (++importId)
  });
  const notebook = imported.workspace.notebooks[0];

  const plan = createNoteCraftExportPlan(notebook, {
    createId: deterministicNoteCraftIds(),
    now: () => '2026-12-14T06:00:00.000Z',
    sanitizeHtml: html => html
  });

  assert.equal(plan.summary.sections, 1);
  assert.equal(plan.summary.pages, 2);
  assert.ok(plan.directories.some(folder => folder.endsWith('/research/projects/planning')));
  const pageFiles = plan.files.filter(file => file.kind === 'page');
  assert.equal(pageFiles.length, 2);
  const parent = pageFiles.find(file => file.path.endsWith('/project-brief/index.html'));
  const child = pageFiles.find(file => file.path.endsWith('/follow-up/index.html'));
  const rootNode = plan.files.find(file => file.path === plan.rootFolderName + '/_node.toml');
  const groupNode = plan.files.find(file => file.kind === 'metadata' &&
    file.path.endsWith('/research/projects/_node.toml') &&
    /kind = "section-group"/.test(file.content));
  const sectionNode = plan.files.find(file => file.kind === 'metadata' && /kind = "section"/.test(file.content));

  assert.ok(parent);
  assert.ok(child);
  assert.ok(rootNode);
  assert.ok(groupNode);
  assert.ok(sectionNode);
  assert.match(parent.content, /OneNote source reaches Brightdesk first/);
  assert.match(child.content, /Nested content remains linked/);

  const inspectedPageOrder = pageFiles.map(file => file.content.match(/name="notecraft:order" content="(\d+)"/)?.[1]);
  assert.deepEqual(inspectedPageOrder, ['0', '1']);

  const rootProvenance = readTomlSourceMetadata(rootNode.content);
  const groupProvenance = readTomlSourceMetadata(groupNode.content);
  const sectionProvenance = readTomlSourceMetadata(sectionNode.content);
  const pageProvenance = readPageSourceMetadata(parent.content);

  assert.equal(rootProvenance.provider, 'onenote');
  assert.equal(rootProvenance.sourceId, 'onenote-notebook-source');
  assert.equal(groupProvenance.provider, 'onenote');
  assert.equal(groupProvenance.sourceId, 'onenote-group');
  assert.deepEqual(groupProvenance.sourceGroupPath, ['Research', 'Projects']);
  assert.equal(groupProvenance.sourceGroups[0].id, 'onenote-group-parent');
  assert.equal(groupProvenance.sourceGroups[0].title, 'Research');
  assert.equal(groupProvenance.sourceGroups[0].identityKey, 'id:onenote-group-parent@path:0');
  assert.equal(groupProvenance.sourceGroups[1].id, 'onenote-group');
  assert.equal(groupProvenance.sourceGroups[1].title, 'Projects');
  assert.equal(groupProvenance.sourceGroups[1].identityKey, 'id:onenote-group@path:0/0');
  assert.equal(sectionProvenance.sourceId, 'onenote-section');
  assert.equal(pageProvenance.sourceId, 'onenote-page-parent');
  assert.equal(pageProvenance.sourceLevel, 0);

  // The native NoteCraft folder IDs remain separate from OneNote source IDs.
  assert.match(groupNode.content, /^id = "[a-f0-9]{20}"$/m);
  assert.notEqual(groupNode.content.match(/^id = "([a-f0-9]{20})"$/m)?.[1], 'onenote-group');
  assert.notEqual(parent.content.match(/name="notecraft:id" content="([a-f0-9]{20})"/i)?.[1], 'onenote-page-parent');
});

test('OneNote source provenance survives a NoteCraft folder write, import and re-export', async t => {
  let importId = 0;
  const imported = createOneNoteImportPlan(oneNoteResponse(), {
    ownerId: 'local-owner',
    now: () => '2026-12-14T00:00:00.000Z',
    createId: () => 'brightdesk-onenote-' + (++importId)
  });
  const originalNotebook = imported.workspace.notebooks[0];
  const firstPlan = createNoteCraftExportPlan(originalNotebook, {
    createId: deterministicNoteCraftIds(),
    now: () => '2026-12-14T06:00:00.000Z',
    sanitizeHtml: html => html
  });

  const parentDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-onenote-notecraft-provenance-'));
  t.after(() => fs.rm(parentDirectory, { recursive: true, force: true }));
  assert.equal(firstPlan.attachments.length, 0);

  const written = await writeNoteCraftExport({
    selectedParentDirectory: parentDirectory,
    plan: firstPlan,
    readAttachmentBase64: async () => {
      throw new Error('The provenance fixture does not contain attachments.');
    }
  });
  const importedAgain = await prepareNoteCraftImport({
    selectedPath: path.join(parentDirectory, written.folderName),
    createId: (() => {
      let sequence = 1;
      return () => 'brightdesk-roundtrip-' + sequence++;
    })()
  });

  const noteCraftNotebook = importedAgain.plan.notebook;
  const rootMetadata = JSON.parse(noteCraftNotebook.sourceMetadata.rawNodeMetadata.brightdesk_source_metadata);
  const nestedGroup = noteCraftNotebook.sectionGroups.find(group => group.sourceMetadata.sourceGroups.length === 2);
  const groupRaw = nestedGroup.sourceMetadata.sourceGroups[1].rawNodeMetadata;
  const groupMetadata = JSON.parse(groupRaw.brightdesk_source_metadata);
  const sectionMetadata = JSON.parse(noteCraftNotebook.sections[0].sourceMetadata.rawNodeMetadata.brightdesk_source_metadata);
  const pageMetadata = JSON.parse(noteCraftNotebook.sections[0].pages.find(page => page.title === 'Project brief')
    .sourceMetadata.rawPageMetadata.brightdesk_source_metadata);

  assert.equal(rootMetadata.sourceId, 'onenote-notebook-source');
  assert.equal(groupMetadata.sourceId, 'onenote-group');
  assert.deepEqual(groupMetadata.sourceGroupPath, ['Research', 'Projects']);
  assert.equal(groupMetadata.sourceGroups[0].identityKey, 'id:onenote-group-parent@path:0');
  assert.equal(groupMetadata.sourceGroups[1].identityKey, 'id:onenote-group@path:0/0');
  assert.equal(sectionMetadata.sourceId, 'onenote-section');
  assert.equal(pageMetadata.sourceId, 'onenote-page-parent');

  const secondPlan = createNoteCraftExportPlan(noteCraftNotebook, {
    createId: deterministicNoteCraftIds(),
    now: () => '2026-12-14T07:00:00.000Z',
    sanitizeHtml: html => html
  });
  const secondGroupNode = secondPlan.files.find(file => file.kind === 'metadata' &&
    file.path.endsWith('/projects/_node.toml') &&
    /kind = "section-group"/.test(file.content));
  const secondPage = secondPlan.files.find(file => file.kind === 'page' && file.path.endsWith('/project-brief/index.html'));
  assert.match(secondGroupNode.content, /brightdesk_source_metadata/);
  assert.match(secondGroupNode.content, /onenote-group/);
  assert.match(secondPage.content, /notecraft:brightdesk_source_metadata/);
  assert.match(secondPage.content, /onenote-page-parent/);

  const oneNoteManifest = createOneNoteExportManifest(noteCraftNotebook, {
    createId: deterministicOneNoteIds(),
    sanitizeHtml: html => html
  });
  assert.equal(oneNoteManifest.sectionGroups.length, 2);
  assert.deepEqual(oneNoteManifest.sectionGroups.map(group => group.title), ['Research', 'Projects']);
  assert.equal(
    oneNoteManifest.sectionGroups[1].parentExportId,
    oneNoteManifest.sectionGroups[0].exportId
  );
  assert.equal(oneNoteManifest.sections.length, 1);
  assert.equal(oneNoteManifest.sections[0].groupId, oneNoteManifest.sectionGroups[1].exportId);
  assert.equal(oneNoteManifest.sections[0].pages.length, 2);
});

