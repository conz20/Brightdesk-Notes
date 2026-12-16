'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createNotesAttachmentStore } = require('../src/notes-attachment-store');
const { createNoteCraftImportPlan } = require('../vendor-notecraft/notes-notecraft-import');
const { createNoteCraftExportPlan } = require('../vendor-notecraft/notes-notecraft-export');

const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');

test('every named event handler wired up by the renderer is defined', () => {
  // One undefined handler stops app.js at start-up and leaves the rest of the window unresponsive.
  const defined = new Set([...app.matchAll(/(?:function|const|let)\s+([A-Za-z_$][\w$]*)/g)].map(match => match[1]));
  const handlers = [...app.matchAll(/addEventListener\('[a-z]+',\s*([A-Za-z_$][\w$]*)\s*[),]/g)].map(match => match[1]);
  assert.ok(handlers.length > 40);
  assert.deepEqual([...new Set(handlers)].filter(name => !defined.has(name)), []);
});

test('the renderer reads the NoteCraft planner under the name the module publishes', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'vendor-notecraft', 'notes-notecraft-export.js'), 'utf8');
  assert.match(source, /window\.BrightdeskNoteCraftExport = /);
  assert.match(app, /window\.BrightdeskNoteCraftExport;/);
});

test('attaches a file from disk with its MIME type', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-attach-file-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const source = path.join(directory, 'Plan.PDF');
  fs.writeFileSync(source, '%PDF-1.7');
  const store = createNotesAttachmentStore({ baseDirectory: path.join(directory, 'stored') });
  assert.equal((await store.addFile(source)).mimeType, 'application/pdf');
});

test('restores a 9 MB attachment backup without overflowing the regular-expression stack', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-large-attachment-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const bytes = Buffer.alloc(9 * 1024 * 1024, 0x41);
  const metadata = {
    fileName: 'large.pdf',
    sizeBytes: bytes.length,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex')
  };
  const store = createNotesAttachmentStore({ baseDirectory: path.join(directory, 'stored') });
  assert.equal((await store.importBase64(metadata, bytes.toString('base64'))).sizeBytes, bytes.length);
  for (const invalid of ['QQ=', 'QQ=Q', 'Q===', 'QQ==QQ==', 'QQ==\n', 'Q Q=']) {
    await assert.rejects(store.importBase64({ ...metadata, sizeBytes: 1 }, invalid), /not valid base64/i, invalid);
  }
});

test('keeps an empty NoteCraft section group instead of dropping it', () => {
  const plan = createNoteCraftImportPlan({
    format: 'notecraft-folder', formatVersion: 0, formatStatus: 'unstable', readOnlyInspection: true,
    folderName: 'research', notebook: { id: '00000000000000000001', title: 'Research' },
    nodes: [{ kind: 'section-group', id: '00000000000000000002', title: 'Later', order: 10, relativePath: 'later', children: [] }],
    warnings: [], warningsTruncated: 0
  });
  assert.deepEqual(plan.notebook.sectionGroups.map(group => group.title), ['Later']);
});

test('counts section groups and omits multi-line page metadata in a NoteCraft export', () => {
  let id = 0;
  const plan = createNoteCraftExportPlan({
    id: 'notebook', title: 'Research',
    sectionGroups: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }],
    sections: [{
      id: 'section', title: 'Work', groupId: 'a',
      pages: [{
        id: 'page', title: 'Page', content: '<p>Text</p>', format: 'html',
        sourceMetadata: { provider: 'notecraft', formatVersion: 0, rawPageMetadata: { note: 'one\ntwo', kept: 'one' } }
      }]
    }]
  }, {
    sanitizeHtml: html => html,
    now: () => '2026-12-16T00:00:00.000Z',
    createId: () => String(++id).padStart(20, '0')
  });
  assert.equal(plan.summary.sectionGroups, 2);
  const page = plan.files.find(file => file.kind === 'page').content;
  assert.match(page, /notecraft:kept/);
  assert.doesNotMatch(page, /notecraft:note/);
});

test('sandboxed preload scripts load only the modules Electron allows there', () => {
  // Any other require stops the preload, window.brightdesk is missing and the window cannot start.
  const allowed = new Set(['electron', 'events', 'timers', 'url', 'node:events', 'node:timers', 'node:url']);
  const directory = path.join(__dirname, '..', 'src');
  const preloads = fs.readdirSync(directory).filter(name => /preload\.js$/.test(name));
  assert.ok(preloads.includes('preload.js'));
  for (const name of preloads) {
    const source = fs.readFileSync(path.join(directory, name), 'utf8');
    const loaded = [...source.matchAll(/require\('([^']+)'\)/g)].map(match => match[1]);
    assert.deepEqual(loaded.filter(module => !allowed.has(module)), [], name);
  }
});
