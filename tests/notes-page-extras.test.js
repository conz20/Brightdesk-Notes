'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const notes = require('../src/notes-service');
const parts = require('../src/notes-parts');
const stickers = require('../src/notes-stickers');
const { createDock, sidePlace } = require('../src/notes-dock');
const { createPrintouts, paperFor } = require('../src/notes-printouts');
const { createNotesAttachmentStore } = require('../src/notes-attachment-store');

const OWNER = 'local-owner';

function workspaceWith(...titles) {
  const workspace = notes.createNotesWorkspace({ ownerId: OWNER });
  const notebook = workspace.notebooks[0];
  const sections = titles.map(title => {
    const section = notes.createSection(notebook, { title });
    const first = notes.createPage(notebook, section.id, {
      title: `${title} one`
    });
    notes.createPage(notebook, section.id, {
      title: `${title} under one`,
      parentPageId: first.id
    });
    return section;
  });
  return { workspace, notebook, sections };
}

test('merging puts every page at the end of the other section and removes the empty one', () => {
  const { workspace, notebook, sections } = workspaceWith('Garden', 'Beds');
  workspace.activeSectionId = sections[0].id;
  const result = notes.mergeSections(
    workspace,
    { notebookId: notebook.id, sectionId: sections[0].id },
    { notebookId: notebook.id, sectionId: sections[1].id },
    OWNER
  );
  assert.equal(result.pageCount, 2);
  const target = notebook.sections.find(section => section.id === sections[1].id);
  assert.deepEqual(
    target.pages.map(page => [page.title, page.order]),
    [
      ['Beds one', 0],
      ['Beds under one', 1],
      ['Garden one', 2],
      ['Garden under one', 3]
    ]
  );
  assert.equal(target.pages[3].parentPageId, target.pages[2].id);
  assert.equal(
    notebook.sections.some(section => section.id === sections[0].id),
    false
  );
  assert.equal(workspace.activeSectionId, target.id);
  notes.validateNotesDocument(workspace);
});

test('a page deleted before the merge goes back to the merged section', () => {
  const { workspace, notebook, sections } = workspaceWith('Garden', 'Beds');
  const gone = notes.createPage(notebook, sections[0].id, {
    title: 'Old plan'
  });
  const { id } = notes.recyclePage(notebook, gone.id, OWNER);
  notes.mergeSections(workspace, { notebookId: notebook.id, sectionId: sections[0].id }, { notebookId: notebook.id, sectionId: sections[1].id }, OWNER);
  notes.restoreRecycledPage(notebook, id, OWNER);
  assert.ok(sections[1].pages.some(page => page.title === 'Old plan'));
});

test('merging refuses the same section, a section with a password and the only section', () => {
  const { workspace, notebook, sections } = workspaceWith('Garden', 'Beds');
  const place = section => ({
    notebookId: notebook.id,
    sectionId: section.id
  });
  assert.throws(() => notes.mergeSections(workspace, place(sections[0]), place(sections[0]), OWNER), /different section/);
  sections[1].protection = { version: 1 };
  assert.throws(() => notes.mergeSections(workspace, place(sections[0]), place(sections[1]), OWNER), /password/);
  delete sections[1].protection;
  const other = notes.createNotesWorkspace({ ownerId: OWNER }).notebooks[0];
  workspace.notebooks.push(other);
  assert.throws(
    () => notes.mergeSections(workspace, { notebookId: other.id, sectionId: other.sections[0].id }, place(sections[0]), OWNER),
    /at least one section/
  );
  assert.equal(sections[0].pages.length, 2);
});

test('merging into a section of another notebook works for its owner only', () => {
  const { workspace, notebook, sections } = workspaceWith('Garden', 'Beds');
  const other = notes.createNotesWorkspace({ ownerId: OWNER }).notebooks[0];
  workspace.notebooks.push(other);
  const from = { notebookId: notebook.id, sectionId: sections[0].id };
  const to = { notebookId: other.id, sectionId: other.sections[0].id };
  assert.throws(() => notes.mergeSections(workspace, from, to, 'a-guest'), /permission/);
  notes.mergeSections(workspace, from, to, OWNER);
  assert.ok(other.sections[0].pages.some(page => page.title === 'Garden under one'));
  notes.validateNotesDocument(workspace);
});

test('merging never gives a person more or less access than before', () => {
  const { workspace, notebook, sections } = workspaceWith('Garden', 'Beds');
  notes.setPermission(notebook, { principalId: 'sam@example.com', role: 'editor' }, OWNER);
  notes.setPermission(notebook, { resourceType: 'section', resourceId: sections[0].id, principalId: 'sam@example.com', role: 'viewer' }, OWNER);
  const place = section => ({
    notebookId: notebook.id,
    sectionId: section.id
  });
  assert.throws(() => notes.mergeSections(workspace, place(sections[0]), place(sections[1]), OWNER), /access/);
  assert.equal(sections[0].pages.length, 2);
});

test('a page can have rule lines or grid lines', () => {
  const { notebook, sections } = workspaceWith('Garden');
  const page = sections[0].pages[0];
  for (const pattern of ['lines-narrow', 'lines-college', 'lines-standard', 'lines-wide', 'grid-small', 'grid-medium', 'grid-large', 'grid-very-large']) {
    notes.setPageBackgroundPattern(notebook, page.id, pattern, OWNER);
    assert.equal(page.backgroundPattern, pattern);
  }
  assert.throws(() => notes.setPageBackgroundPattern(notebook, page.id, 'lines-odd', OWNER));
});

test('every sticker is a safe drawing with its own name', () => {
  assert.ok(stickers.LIST.length >= 24);
  assert.equal(new Set(stickers.LIST.map(item => item.id)).size, stickers.LIST.length);
  assert.equal(new Set(stickers.LIST.map(item => item.name)).size, stickers.LIST.length);
  for (const { id, name } of stickers.LIST) {
    const drawing = stickers.draw(id);
    assert.match(drawing, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.doesNotMatch(drawing, /script|href|url\(|on\w+=|NaN|undefined/i);
    assert.equal(parts.isSound('sticker', stickers.write(id, 'small')), true, name);
  }
  assert.equal(stickers.draw('nothing'), null);
  assert.deepEqual(stickers.read(stickers.write('gold-star', 'large')), {
    id: 'gold-star',
    size: 'large',
    name: 'Gold star'
  });
  assert.equal(parts.isSound('sticker', '<img src=x> small\nBad'), false);
  assert.equal(parts.isSound('sticker', 'gold-star huge\nGold star'), false);
});

test('a printout is kept like a picture, by the number of its file', () => {
  assert.equal(parts.isSound('printout', '6f1c2c0e-6f1b-4c3a-9d2e-0a1b2c3d4e5f\nPlan.pdf'), true);
  assert.equal(parts.isSound('printout', 'Plan.pdf'), false);
});

test('the docked window takes the right side of the screen and goes back afterwards', () => {
  assert.deepEqual(sidePlace({ x: 0, y: 25, width: 1920, height: 1015 }), {
    x: 1500,
    y: 25,
    width: 420,
    height: 1015
  });
  assert.deepEqual(sidePlace({ x: -800, y: 0, width: 800, height: 600 }), {
    x: -320,
    y: 0,
    width: 320,
    height: 600
  });
  const calls = [];
  const before = { x: 100, y: 80, width: 1200, height: 800 };
  let now = before;
  const window = {
    isDestroyed: () => false,
    isFullScreen: () => false,
    isMaximized: () => true,
    getNormalBounds: () => before,
    getBounds: () => now,
    getMinimumSize: () => [980, 680],
    setMinimumSize: (...size) => calls.push(['least', ...size]),
    setBounds: bounds => {
      now = bounds;
    },
    setAlwaysOnTop: on => calls.push(['top', on]),
    unmaximize: () => calls.push(['unmaximize']),
    maximize: () => calls.push(['maximize'])
  };
  const dock = createDock({
    getWindow: () => window,
    screen: {
      getDisplayMatching: () => ({
        workArea: { x: 0, y: 0, width: 1600, height: 900 }
      })
    }
  });
  assert.equal(dock(true), true);
  assert.deepEqual(now, { x: 1180, y: 0, width: 420, height: 900 });
  assert.equal(dock(true), true);
  assert.equal(dock(false), false);
  assert.deepEqual(now, before);
  assert.deepEqual(calls, [['unmaximize'], ['least', 320, 400], ['top', true], ['top', false], ['least', 980, 680], ['maximize']]);
});

test('a document becomes a page on paper that runs nothing and loads nothing', () => {
  const words = paperFor({
    kind: 'notes',
    title: 'a',
    text: '<script>1</script> & more'
  });
  assert.match(words, /default-src 'none'/);
  assert.match(words, /&lt;script&gt;1&lt;\/script&gt; &amp; more/);
  const sheet = paperFor({
    kind: 'sheets',
    cells: [
      ['Item', null],
      ['<b>', 4]
    ]
  });
  assert.match(sheet, /<td>&lt;b&gt;<\/td><td class="n">4<\/td>/);
  assert.match(paperFor({ kind: 'pages', html: '<p>Hello</p>' }), /<p>Hello<\/p>/);
});

test('a file printout keeps the file and a PDF copy, and leaves nothing behind when it fails', async t => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-printout-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const store = createNotesAttachmentStore({
    baseDirectory: path.join(folder, 'files')
  });
  const at = async (name, words) => {
    const file = path.join(folder, name);
    await fs.writeFile(file, words);
    return file;
  };
  let fails = false;
  const printouts = createPrintouts({
    getStore: () => store,
    openOfficeFile: async () => ({ kind: 'notes', text: 'Words' }),
    toPdf: async html => {
      if (fails) throw new Error('No paper.');
      assert.match(html, /Words/);
      return Buffer.from('%PDF-1.7 made here');
    }
  });
  const made = await printouts.add(await at('List.txt', 'Words'));
  assert.equal(made.kind, 'printout');
  assert.deepEqual(
    made.files.map(file => file.fileName),
    ['List.txt', 'List (printout).pdf']
  );
  assert.equal(made.show, made.files[1].id);
  const { dataBase64 } = await store.readPdf(made.files[1]);
  assert.equal(Buffer.from(dataBase64, 'base64').toString(), '%PDF-1.7 made here');

  const pdf = await printouts.add(await at('Plan.pdf', '%PDF-1.4 x'));
  assert.deepEqual([pdf.files.length, pdf.show === pdf.files[0].id], [1, true]);
  const count = async () => (await fs.readdir(path.join(folder, 'files'))).length;
  const before = await count();
  await assert.rejects(printouts.add(await at('Wrong.pdf', 'not a PDF')), /PDF/);
  await assert.rejects(printouts.add(await at('Song.mp3', 'x')), /Choose a PDF/);
  fails = true;
  await assert.rejects(printouts.add(await at('Again.txt', 'Words')), /No paper/);
  assert.equal(await count(), before);
  await assert.rejects(store.readPdf(made.files[0]), /PDF/);
});
