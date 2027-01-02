'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const notes = require('../src/notes-service');
const parts = require('../src/notes-parts');
const tags = require('../src/notes-tags');
const tools = require('../src/notes-page-tools');
const { createNotesAttachmentStore } = require('../src/notes-attachment-store');
const { readMarkdownFolder, LIMITS } = require('../src/notes-markdown-folder');

const OWNER = 'local-owner';
// The store looks at the signature of a picture, so this is enough of one.
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

test('a sum before an equals sign gets its answer', () => {
  const sums = {
    'Paint 3 * 12.50 =': '37.5',
    '1,000*2=': '2000',
    'Room 12 5*3=': '15',
    '50%*80=': '40',
    '2^3^2=': '512',
    '-3^2+0=': '-9',
    'sqrt(16)+1=': '5',
    '0.1+0.2=': '0.3',
    '(1+2)×3=': '9',
    '9÷3−1=': '2',
    '2*pi=': '6.283185307',
    '5\u00a0+\u00a05=': '10'
  };
  for (const [words, answer] of Object.entries(sums)) assert.equal(tools.answerFor(words), answer, words);
});

test('text that is not one clear sum gets no answer', () => {
  for (const words of ['a=', '2026=', '-5=', 'x = 5=', '5/0=', '2x*5+3=', '1,5*2=', '200+10%=', '3+=', '(1+2=', '5+3', '', 'sqrt=', 'constructor(2)+1=']) {
    assert.equal(tools.answerFor(words), null, words);
  }
});

test('a month has whole weeks and every day once, whichever day a week starts on', () => {
  for (let firstDay = 1; firstDay <= 7; firstDay++) {
    for (const [year, month, days] of [
      [2027, 0, 31],
      [2028, 1, 29],
      [2027, 1, 28]
    ]) {
      const weeks = tools.weeksOf(year, month, firstDay);
      assert.ok(weeks.every(week => week.length === 7));
      assert.deepEqual(
        weeks.flat().filter(Boolean),
        Array.from({ length: days }, (_, index) => index + 1)
      );
      assert.equal(weeks[0].indexOf(1), (new Date(year, month, 1).getDay() - firstDay + 7) % 7);
    }
  }
  const html = tools.calendarHtml(2027, [0], 'en-GB');
  assert.match(html, /<h2>January 2027<\/h2>/);
  assert.match(html, /<tr><th>Mon<\/th>/);
  assert.equal(html.match(/<tr>/g).length, 6);
});

test('dates are offered in the styles of the chosen language and as year, month and day', () => {
  const choices = tools.dateChoices(new Date(2027, 0, 5, 9, 30), 'de-DE');
  assert.ok(choices.includes('5. Januar 2027'));
  assert.ok(choices.includes('2027-01-05'));
  assert.equal(new Set(choices).size, choices.length);
});

test('a calendar file holds each task, with its signs made safe and its lines kept short', () => {
  const file = tools.calendarFile(
    [
      {
        id: 'one',
        text: 'Ring Ann; bring cake, plates\nand “ünïcödé” words that go on for a good long while so the line has to be folded',
        due: new Date(2027, 0, 5),
        page: 'Party'
      }
    ],
    new Date('2027-01-01T00:00:00.000Z')
  );
  assert.match(file, /DTSTAMP:20270101T000000Z\r\nDUE;VALUE=DATE:20270105\r\n/);
  assert.ok(file.split('\r\n').every(line => Buffer.byteLength(line) <= 75));
  assert.ok(file.replaceAll('\r\n ', '').includes('SUMMARY:Ring Ann\\; bring cake\\, plates\\nand “ünïcödé” words'));
  assert.ok(file.endsWith('END:VCALENDAR\r\n'));
});

test('every tag sign is found, and ordinary lines are not', () => {
  const html =
    '<p>⚑ Passport</p><p>✎ Osmosis: water moves</p><p>✦ Big</p><p>☺ Ann</p><p>⌂ 1 High St</p><p>☎ 555 0100</p><p>★ Now</p><p>? Why</p><p>☐ Do</p><p>Plain ☎ text</p>';
  assert.deepEqual(
    tags.inPage(html).map(tag => tag.kind),
    ['remember', 'definition', 'highlight', 'contact', 'address', 'phone', 'important', 'question', 'todo']
  );
});

test('a picture keeps its turn and its description, and older pictures still open', () => {
  const id = '3f2b8c1e-5d4a-4f6b-8a7c-9d0e1f2a3b4c';
  assert.deepEqual(parts.readFile(`${id}\ncat.png`), {
    id,
    name: 'cat.png',
    turned: 0,
    about: '',
    crop: null
  });
  const text = parts.writeFile({
    id,
    name: 'cat.png',
    turned: 90,
    about: ' A cat\non a mat '
  });
  assert.equal(text, `${id}\ncat.png\n90\nA cat on a mat`);
  assert.ok(parts.isSound('picture', text));
  assert.ok(parts.isSound('picture', `${id}\ncat.png`));
  assert.ok(!parts.isSound('picture', `${id}\ncat.png\n45\nA cat`));
  assert.equal(parts.writeFile({ id, name: 'cat.png', turned: 0, about: '' }), `${id}\ncat.png`);
});

test('a picture keeps the part that is shown, also when it is turned', () => {
  const file = { id: '3f2b8c1e-5d4a-4f6b-8a7c-9d0e1f2a3b4c', name: 'cat.png', turned: 0, about: '' };
  const text = parts.writeFile({ ...file, crop: [10, 20, 30, 40] });
  assert.equal(text, `${file.id}\ncat.png\n0\n\n10 20 30 40`);
  assert.ok(parts.isSound('picture', text));
  assert.deepEqual(parts.readFile(text).crop, [10, 20, 30, 40]);
  assert.deepEqual(parts.turnCrop([10, 20, 30, 40]), [40, 10, 40, 30]);
  assert.deepEqual(
    [1, 2, 3, 4].reduce(crop => parts.turnCrop(crop), [10, 20, 30, 40]),
    [10, 20, 30, 40],
    'four turns bring it back'
  );
  // The whole picture, and frames that do not fit, are not kept.
  for (const crop of [
    [0, 0, 100, 100],
    [80, 0, 30, 50],
    [0, 0, 2, 50],
    [1.5, 0, 50, 50]
  ])
    assert.equal(parts.writeFile({ ...file, crop }), `${file.id}\ncat.png`);
});

test('pages that are picked together move or go together, or not at all', () => {
  const { notebook, section: from } = workspaceWithPages();
  const to = notes.createSection(notebook, { title: 'To' });
  const add = (title, parentPageId = null) => notes.createPage(notebook, from.id, { title, parentPageId }).id;
  const [one, two, three] = [add('One'), add('Two'), add('Three')];
  const under = add('Under two', two);
  const keep = add('Keep');
  const before = to.pages.length;
  notes.movePages(notebook, [one, two, under], to.id, OWNER);
  assert.deepEqual(
    to.pages.slice(before).map(page => page.title),
    ['One', 'Two', 'Under two'],
    'in the order of the list'
  );
  assert.equal(notes.getPage(notebook, under).parentPageId, two, 'a page under a picked page stays under it');

  // A section keeps a page, so moving all of them is refused before the first one has moved.
  const all = from.pages.map(page => page.id);
  const same = JSON.stringify(notebook);
  assert.throws(() => notes.movePages(notebook, all, to.id, OWNER), /at least one page/);
  assert.equal(JSON.stringify(notebook), same);

  notes.recyclePages(notebook, [three, keep], OWNER);
  assert.deepEqual(notebook.recycleBin.map(entry => entry.title).sort(), ['Keep', 'Three']);
  assert.ok(!from.pages.some(page => [three, keep].includes(page.id)));
  assert.throws(() => notes.recyclePages(notebook, ['nothing'], OWNER), /could not be found/);
});

test('a source for linked notes is a web address or a page, and nothing else', () => {
  const id = '3f2b8c1e-5d4a-4f6b-8a7c-9d0e1f2a3b4c';
  const titleOf = page => (page === id ? 'Rome' : null);
  assert.deepEqual(tools.linkedSource(' https://www.example.com/a?b=1#c ', titleOf), { address: 'https://www.example.com/a?b=1#c', name: 'example.com' });
  assert.deepEqual(tools.linkedSource('example.com/article', titleOf), { address: 'https://example.com/article', name: 'example.com' });
  assert.deepEqual(tools.linkedSource(`brightdesk-notes:${id}`, titleOf), { address: `brightdesk-notes:${id}`, name: 'Rome' });
  for (const wrong of [
    '',
    'book',
    'two words',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'data:text/html,x',
    'https://me:word@example.com',
    'me@example.com',
    'https://',
    `brightdesk-notes:${id.replace('3', '4')}`
  ])
    assert.equal(tools.linkedSource(wrong, titleOf), null, wrong);
});

test('a moment in a recording has an address that reads back', () => {
  const id = '3f2b8c1e-5d4a-4f6b-8a7c-9d0e1f2a3b4c';
  assert.deepEqual([0, 9, 75, 3725].map(tools.clockTime), ['0:00', '0:09', '1:15', '1:02:05']);
  assert.equal(tools.momentAddress(id, 75.9), `brightdesk-notes:${id}#75`);
  assert.deepEqual(tools.readMoment(tools.momentAddress(id, 75)), { id, seconds: 75 });
  for (const other of [`brightdesk-notes:${id}`, `https://example.com/#75`, `brightdesk-notes:${id}#x`, '']) assert.equal(tools.readMoment(other), null, other);
});

test('a page keeps its columns, a copy has them too, and a wrong number is refused', () => {
  const { workspace, notebook, two } = workspaceWithPages();
  notes.setPageColumns(notebook, two.id, 3, OWNER);
  assert.equal(notes.getPage(notebook, two.id).columns, 3);
  assert.equal(notes.duplicatePage(notebook, two.id, new Map(), OWNER).columns, 3);
  notes.validateNotesDocument(workspace);
  notes.setPageColumns(notebook, two.id, 1, OWNER);
  assert.ok(!('columns' in notes.getPage(notebook, two.id)), 'one column is how every page is');
  for (const wrong of [0, 4, 2.5, '2', null]) assert.throws(() => notes.setPageColumns(notebook, two.id, wrong, OWNER), /one, two or three/);
  two.columns = 9;
  assert.throws(() => notes.validateNotesDocument(workspace), /number of columns/);
});

test('a pen beside the ruler follows its edge, and any other pen is left alone', () => {
  const ruler = { x: 200, y: 100, angle: 0, length: 300, thick: 40 };
  assert.equal(tools.rulerSide([150, 75], ruler), -1);
  assert.equal(tools.rulerSide([150, 128], ruler), 1);
  assert.equal(tools.rulerSide([150, 30], ruler), 0, 'too far away');
  assert.equal(tools.rulerSide([20, 75], ruler), 0, 'past its end');
  assert.deepEqual(tools.alongRuler([150, 61], ruler, -1, 3), [150, 77]);
  assert.deepEqual(tools.alongRuler([900, 61], ruler, -1), [350, 80], 'the line ends where the ruler ends');
  // Turned by any angle, every place is on one straight line.
  const slanted = { ...ruler, angle: 30 };
  const places = [
    [80, 40],
    [190, 60],
    [260, 180]
  ].map(point => tools.alongRuler(point, slanted, 1));
  const slope = (one, two) => (two[1] - one[1]) / (two[0] - one[0]);
  assert.ok(Math.abs(slope(places[0], places[1]) - Math.tan(Math.PI / 6)) < 1e-9);
  assert.ok(Math.abs(slope(places[1], places[2]) - Math.tan(Math.PI / 6)) < 1e-9);
});

test('white words can be read on every window colour, and each colour can be read on the window', async () => {
  const css = await fs.readFile(path.join(__dirname, '..', 'src', 'notes-more.css'), 'utf8');
  const light = hex => {
    const [r, g, b] = hex.match(/[0-9a-f]{2}/gi).map(part => {
      const value = Number.parseInt(part, 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (one, two) => (Math.max(light(one), light(two)) + 0.05) / (Math.min(light(one), light(two)) + 0.05);
  const colours = [...css.matchAll(/bd-notes(\.bd-dark)?\.bd-colour-(\w+) \{ --bd-accent2: (#\w{6});(?: --bd-fill: #\w{6};)? --bd-tint: (#\w{6})/g)];
  assert.equal(colours.length, 12);
  for (const [, dark, name, strong, pale] of colours) {
    if (!dark) assert.ok(contrast(strong, '#ffffff') >= 4.5, `${name} under white words`);
    assert.ok(contrast(strong, dark ? '#2a2a2e' : '#f0f0f2') >= 4.5, `${name} on the window`);
    assert.ok(contrast(dark ? '#f1f1f4' : '#232327', pale) >= 4.5, `words on pale ${name}`);
  }
});

function workspaceWithPages() {
  const workspace = notes.createNotesWorkspace({ ownerId: OWNER });
  const notebook = workspace.notebooks[0];
  const section = notebook.sections[0];
  const [one] = section.pages;
  const two = notes.createPage(notebook, section.id, {
    title: 'Two',
    content: '<p>Two</p>',
    format: 'html',
    tags: ['home']
  });
  const three = notes.createPage(notebook, section.id, { title: 'Three' });
  return { workspace, notebook, section, one, two, three };
}
const order = section => [...section.pages].sort((a, b) => a.order - b.order).map(page => page.title);

test('a locked page keeps its drawing and words until it is unlocked', () => {
  const { workspace, notebook, two } = workspaceWithPages();
  const stroke = {
    color: '#112233',
    width: 2,
    points: [
      [0, 0],
      [1, 1]
    ]
  };
  notes.addInkStroke(notebook, two.id, stroke, OWNER);
  const version = notes.createPageVersion(notebook, two.id, OWNER);
  notes.setPageLocked(notebook, two.id, true, OWNER);
  for (const change of [
    () => notes.addInkStroke(notebook, two.id, stroke, OWNER),
    () => notes.removeLastInkStroke(notebook, two.id, OWNER),
    () => notes.removeInkStrokeAt(notebook, two.id, 0, OWNER),
    () => notes.clearInkStrokes(notebook, two.id, OWNER),
    () =>
      notes.updateInkStrokePoints(
        notebook,
        two.id,
        [
          {
            index: 0,
            points: [
              [0, 0],
              [0.5, 0.5]
            ]
          }
        ],
        OWNER
      ),
    () => notes.restorePageVersion(notebook, two.id, version.id, OWNER)
  ])
    assert.throws(change, { message: notes.LOCKED_PAGE });
  assert.equal(two.inkStrokes.length, 1);
  notes.validateNotesDocument(workspace);
  notes.setPageLocked(notebook, two.id, false, OWNER);
  notes.addInkStroke(notebook, two.id, stroke, OWNER);
  assert.equal(two.inkStrokes.length, 2);
  assert.ok(!('locked' in two));
});

test('a page goes under the page above it and back to its old level', () => {
  const { notebook, section, two, three, one } = workspaceWithPages();
  assert.equal(notes.changePageLevel(notebook, one.id, true, OWNER), false, 'the first page has nothing above it');
  assert.equal(notes.changePageLevel(notebook, two.id, false, OWNER), false, 'a top page has no higher level');
  assert.equal(notes.changePageLevel(notebook, two.id, true, OWNER), true);
  assert.equal(two.parentPageId, one.id);
  assert.equal(notes.changePageLevel(notebook, three.id, true, OWNER), true);
  assert.equal(three.parentPageId, one.id);
  notes.changePageLevel(notebook, two.id, false, OWNER);
  assert.equal(two.parentPageId, null);
  assert.equal(order(section).indexOf('Two'), order(section).indexOf(one.title) + 1);
});

test('a copied page stands after the page it came from and has files of its own', () => {
  const { workspace, notebook, section, two } = workspaceWithPages();
  const file = {
    id: '3f2b8c1e-5d4a-4f6b-8a7c-9d0e1f2a3b4c',
    fileName: 'cat.png',
    mimeType: 'image/png',
    sizeBytes: 1,
    sha256: 'a'.repeat(64)
  };
  const fresh = { ...file, id: '7a2b8c1e-5d4a-4f6b-8a7c-9d0e1f2a3b4d' };
  two.attachments = [file];
  two.content = `<pre class="notes-part">${file.id}\ncat.png</pre>`;
  const copy = notes.duplicatePage(notebook, two.id, new Map([[file.id, fresh]]), OWNER);
  assert.deepEqual(order(section), ['Quick note', 'Two', 'Two', 'Three']);
  assert.notEqual(copy.id, two.id);
  assert.match(copy.content, new RegExp(fresh.id));
  assert.deepEqual(copy.attachments, [fresh]);
  copy.tags.push('changed');
  assert.deepEqual(two.tags, ['home']);
  notes.validateNotesDocument(workspace);
});

test('a copied section keeps its page tree, and a section with a password is never copied', () => {
  const { workspace, notebook, section, two, three } = workspaceWithPages();
  notes.movePage(notebook, three.id, section.id, two.id, OWNER);
  const copy = notes.duplicateSection(notebook, section.id, new Map(), OWNER);
  const child = copy.pages.find(page => page.title === 'Three');
  assert.equal(copy.pages.find(page => page.id === child.parentPageId).title, 'Two');
  assert.notEqual(child.parentPageId, two.id);
  notes.validateNotesDocument(workspace);
  section.protection = {};
  assert.throws(() => notes.duplicateSection(notebook, section.id, new Map(), OWNER), /password/);
});

test('templates of the person are kept with the notebooks, and damaged ones are refused', () => {
  const { workspace, notebook, section } = workspaceWithPages();
  const first = notes.savePageTemplate(workspace, {
    name: 'Lab report',
    content: '<p>One</p>',
    backgroundColor: '#fff8e8'
  });
  const second = notes.savePageTemplate(workspace, {
    name: 'lab report',
    content: '<p>Two</p>'
  });
  assert.equal(second.id, first.id, 'the same name replaces the older template');
  assert.equal(workspace.pageTemplates.length, 1);
  notes.setSectionTemplate(notebook, section.id, second.id, OWNER);
  notes.validateNotesDocument(JSON.parse(JSON.stringify(workspace)));
  assert.equal(notes.removePageTemplate(workspace, second.id), true);
  notes.validateNotesDocument(workspace);
  workspace.pageTemplates = [{ ...second, id: '../x' }];
  assert.throws(() => notes.validateNotesDocument(workspace), /templates are invalid/);
});

test('notebooks from before these tools open unchanged', () => {
  const { workspace } = workspaceWithPages();
  const before = JSON.stringify(workspace);
  assert.equal(JSON.stringify(notes.migrateNotesDocument(JSON.parse(before))), before);
});

test('links between Markdown notes are found, and code is left alone', () => {
  const findNote = tools.linkFinder([{ path: 'Home.md' }, { path: 'Trips/Rome 2026.md' }]);
  const file = { id: 'f' };
  const { text, kept } = tools.takeLinks(
    'See [[Rome 2026|the trip]], [home](Home.md), [[Nowhere]] and [web](https://example.com).\n![[map.png]]\n`[[Home]]`\n```\n[[Home]]\n```\nEnd [[trips/rome 2026#Food]]',
    { findNote, findFile: name => (name === 'map.png' ? file : null) }
  );
  // Embedded files are marked first in each stretch of text, so the order of the list is not the order on the page.
  assert.deepEqual(kept.map(item => item.words || 'file').sort(), ['file', 'home', 'the trip', 'trips/rome 2026']);
  assert.match(text, /Nowhere and \[web\]\(https:\/\/example\.com\)/);
  assert.match(text, /`\[\[Home\]\]`\n```\n\[\[Home\]\]\n```/);
  const back = tools.putBack(text, kept, item => `<${item.words || 'file'}>`);
  assert.match(back, /^See <the trip>, <home>, Nowhere/);
  assert.match(back, /\n<file>\n/);
});

test('tags are read from the head of a Markdown note', () => {
  assert.deepEqual(tools.readFrontMatter('---\ntitle: x\ntags: [one, "two"]\n---\nBody'), { tags: ['one', 'two'], text: 'Body' });
  assert.deepEqual(tools.readFrontMatter('---\ntags:\n  - one\n  - two\nother: 1\n---\nBody'), { tags: ['one', 'two'], text: 'Body' });
  assert.deepEqual(tools.readFrontMatter('No head'), {
    tags: [],
    text: 'No head'
  });
});

test('a folder of Markdown notes is read with its pictures, and nothing outside it', async t => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-folder-'));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'My vault');
  await fs.mkdir(path.join(root, 'Trips', 'files'), { recursive: true });
  await fs.mkdir(path.join(root, '.obsidian'));
  await fs.writeFile(path.join(root, '.obsidian', 'hidden.md'), 'hidden');
  await fs.writeFile(path.join(base, 'secret.png'), PNG);
  await fs.writeFile(path.join(base, 'secret.md'), 'secret');
  await fs.writeFile(path.join(root, 'Home.md'), 'Hello ![[../secret.png]] ![x](../secret.png)');
  await fs.writeFile(path.join(root, 'Trips', 'Rome.md'), '![map](files/my%20map.png) ![[my map.png]]');
  await fs.writeFile(path.join(root, 'Trips', 'files', 'my map.png'), PNG);
  if (process.platform !== 'win32') await fs.symlink(path.join(base, 'secret.md'), path.join(root, 'link.md'));
  const store = createNotesAttachmentStore({
    baseDirectory: path.join(base, 'store')
  });

  const read = await readMarkdownFolder(root, { store });
  assert.equal(read.name, 'My vault');
  assert.deepEqual(
    read.pages.map(page => [page.path, page.folder, page.title]),
    [
      ['Home.md', '', 'Home'],
      ['Trips/Rome.md', 'Trips', 'Rome']
    ]
  );
  assert.deepEqual(read.pages[0].attachments, []);
  const [picture] = read.pages[1].attachments;
  assert.equal(read.pages[1].attachments.length, 1, 'a picture used twice is kept once');
  assert.deepEqual(read.pages[1].names, {
    'files/my%20map.png': picture.id,
    'my map.png': picture.id
  });
  assert.equal(await store.exportBase64(picture), PNG.toString('base64'));

  // When the folder cannot be brought in, no files stay behind.
  const before = (await fs.readdir(path.join(base, 'store'))).length;
  await fs.writeFile(path.join(root, 'Trips', 'Zoo.md'), 'x'.repeat(200));
  await assert.rejects(readMarkdownFolder(root, { store, limits: { ...LIMITS, noteBytes: 100 } }), /too large/);
  assert.equal((await fs.readdir(path.join(base, 'store'))).length, before);
  await assert.rejects(readMarkdownFolder(path.join(root, 'Trips', 'files'), { store }), /no Markdown notes/);
});
