'use strict';

// The page tools in the real product: sums, tags, tables, Find on page, code, symbols, calendars, own templates,
// locked pages, copies, links, the accessibility check, ink replay and a folder of Markdown notes, with no internet.
//
//   BRIGHTDESK_OFFLINE_E2E=1 npm run test:offline               (Windows, macOS)
//   BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a npm run test:offline   (Linux)

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { spawnSync } = require('node:child_process');

const enabled = process.env.BRIGHTDESK_OFFLINE_E2E === '1';

// A plain picture, twice as wide as it is high.
function smallPicture() {
  const chunk = (name, data) => {
    const body = Buffer.concat([Buffer.from(name), data]);
    const size = Buffer.alloc(4);
    size.writeUInt32BE(data.length);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([size, body, sum]);
  };
  const head = Buffer.from([0, 0, 0, 40, 0, 0, 0, 20, 8, 2, 0, 0, 0]);
  const rows = Buffer.concat(Array.from({ length: 20 }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(120, 90)])));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', head),
    chunk('IDAT', zlib.deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function runNotes() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-notes-tools-'));
  try {
    const profile = path.join(base, 'profile');
    const folder = path.join(base, 'My vault');
    fs.mkdirSync(profile);
    fs.mkdirSync(path.join(folder, 'Trips'), { recursive: true });
    fs.writeFileSync(path.join(folder, 'Home.md'), '---\ntags: [start]\n---\n# Hello\n\nGo to [[Rome|the trip]].\n\n<script>window.bad = 1</script>\n');
    fs.writeFileSync(path.join(folder, 'Trips', 'Rome.md'), 'A map:\n\n![Old town](map.png)\n\nBack [home](../Home.md)\n');
    fs.writeFileSync(path.join(folder, 'Trips', 'map.png'), smallPicture());
    const resultFile = path.join(base, 'result.json');
    const args = ['--disable-gpu', path.join(__dirname, 'page-tools', 'driver.js')];
    if (process.platform === 'linux' && process.getuid?.() === 0) args.unshift('--no-sandbox');
    const run = spawnSync(require('electron'), args, {
      encoding: 'utf8',
      timeout: 240_000,
      env: {
        ...process.env,
        HOME: profile,
        BRIGHTDESK_TOOLS_PROFILE: profile,
        BRIGHTDESK_TOOLS_RESULT: resultFile,
        BRIGHTDESK_TOOLS_FOLDER: folder
      }
    });
    assert.ok(
      fs.existsSync(resultFile),
      `Notes did not finish (exit ${run.status}): ${String(run.stderr || '')
        .split('\n')
        .slice(-10)
        .join('\n')}`
    );
    const result = JSON.parse(fs.readFileSync(resultFile, 'utf8'));
    assert.equal(result.error, undefined, result.error);
    return result;
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
}

test('the page tools work in the real window without the internet', { skip: !enabled && 'set BRIGHTDESK_OFFLINE_E2E=1 to run it' }, async t => {
  const seen = runNotes();

  await t.test('sums get an answer, and other words do not', () => {
    assert.match(seen.sums.text, /Paint 3\*12\.50=37\.5\s/);
    assert.match(seen.sums.text, /2\+2=4\n/);
    assert.match(seen.sums.text, /room=\n/);
  });

  await t.test('tags go on a line and come off again, and can fill a page', () => {
    assert.match(seen.tagged.text, /⚑\s?Passport/);
    assert.match(seen.tagged.text, /☺\s?Ann/);
    assert.doesNotMatch(seen.tagged.text, /☎/);
    assert.match(seen.tagPane, /Remember for later \(1\)[\s\S]*Contact \(1\)/);
    assert.equal(seen.tagPage.title, 'Tag summary');
    assert.match(seen.tagPage.content, /<h2>Contact<\/h2><ul><li>Ann – <a href="brightdesk-notes:/);
  });

  await t.test('Table tools comes with the cursor, and changes the table', () => {
    assert.ok(seen.tabsInTable.includes('Table tools'));
    assert.ok(!seen.tabsAfter.includes('Table tools'));
    assert.equal(seen.tabAfter, 'home');
    assert.deepEqual(seen.sorted, [
      ['TH:Name', 'TH:Age'],
      ['TD:Al', 'TD:9'],
      ['TD:Bo', 'TD:10']
    ]);
    assert.deepEqual(seen.grown, [3, 3, 3, 3]);
    assert.match(seen.merged.content, /<td [^>]*colspan="2"/);
    assert.deepEqual(seen.reopened, { span: 2, colour: 'rgb(255, 242, 168)' }, 'a merged and coloured cell is the same after opening the page again');
    assert.deepEqual(seen.shrunk, [2, 2, 2]);
    assert.equal(seen.afterTab, 3);
  });

  await t.test('a table with merged cells keeps whole rows after every change', () => {
    const wanted = {
      'Row above': [3, 3, 3, 3],
      'Row below': [3, 3, 3, 3],
      'Column left': [4, 4, 4],
      'Column right': [4, 4, 4],
      'Delete row': [3, 3],
      'Delete column': [2, 2, 2],
      'Split cell': [3, 3, 3],
      'Merge cells': [3, 3, 3]
    };
    assert.deepEqual(seen.grids, wanted);
  });

  await t.test('Find on page finds words that are partly bold and changes nothing', () => {
    assert.deepEqual(seen.found, { count: '1 of 4', marks: 4 });
    assert.equal(seen.foundThird, '3 of 4');
    assert.equal(seen.afterFind.open, false);
    assert.equal(seen.afterFind.picked, 'APPLE');
    assert.ok(seen.findChangedNothing);
  });

  await t.test('code is coloured and stays in one block', () => {
    assert.deepEqual([seen.afterFind.words, seen.afterFind.texts, seen.afterFind.notes], [2, 1, 1]);
    assert.match(seen.code, /<pre>one\ntwo<\/pre><p>out/);
  });

  await t.test('symbols, calendars and own templates', () => {
    assert.match(seen.symbol, /Cost €5/);
    assert.match(seen.calendar, /<h2>February 2027<\/h2><table>/);
    assert.equal(seen.calendar.match(/<th>/g).length, 7);
    assert.equal(seen.fromTemplate.title, 'Lab report');
    assert.match(seen.fromTemplate.content, /February 2027/);
  });

  await t.test('a locked page stays as it is until it is unlocked', () => {
    assert.match(seen.locked.content, /Keep this/);
    assert.doesNotMatch(seen.locked.content + seen.locked.text, /X|sneaky|direct/);
    assert.match(seen.locked.status, /This page is locked/);
    assert.match(seen.unlocked.text, /Keep this!/);
  });

  await t.test('direction, copies, levels, links and going back', () => {
    assert.deepEqual(seen.direction, ['rtl', 'rtl']);
    assert.equal(seen.duplicated.more, 1);
    assert.equal(seen.duplicated.title, 'Original');
    assert.match(seen.duplicated.text, /Keep this!/);
    assert.ok(seen.level && seen.back && seen.forward);
    assert.equal(seen.linkStatus, 'Link copied');
    assert.ok(seen.pastedLink);
    assert.ok(seen.recent > 5);
  });

  await t.test('the accessibility check names each problem, and replay leaves the drawing alone', () => {
    assert.deepEqual(seen.problems, ['Table without a header row', 'Heading that skips a level', 'Link that shows only its address']);
    assert.ok(seen.replay);
    assert.deepEqual(seen.pen, ['#b3261e', 6, 'pen', 1], 'a kept pen can be used again');
    assert.equal(seen.ruler.added, 1);
    assert.ok(seen.ruler.points >= 5 && seen.ruler.long, JSON.stringify(seen.ruler));
    assert.ok(seen.ruler.bend < 1e-9, 'a line along the ruler is straight');
    assert.deepEqual(seen.pick.withControl, ['Pick A', 'Pick C']);
    assert.deepEqual(
      [seen.pick.afterMove, seen.pick.arrived],
      [
        ['Pick B', 'Pick D', 'Pick E'],
        ['Pick A', 'Pick C']
      ]
    );
    assert.deepEqual([seen.pick.afterClick, seen.pick.withShift], [[], ['Pick B', 'Pick D', 'Pick E']]);
    assert.deepEqual([seen.pick.afterDelete, seen.pick.inBin], [['Pick D'], ['Pick B', 'Pick E']]);
    assert.deepEqual([seen.pick.copies.added, seen.pick.copies.own, seen.pick.copies.picked], [2, true, 0]);
    assert.ok(seen.pick.copies.files >= 2, 'the picture is copied too');
    assert.deepEqual(seen.linked.refused, [true, false]);
    assert.deepEqual(seen.linked.whileWriting, ['First new ↗ example.com'], 'the paragraph being written waits');
    assert.deepEqual(seen.linked.kept, [
      ['Old words', ''],
      ['First new ↗ example.com', 'https://example.com/article'],
      ['Second new ↗ example.com', 'https://example.com/article']
    ]);
    assert.deepEqual([seen.linked.saved, seen.linked.listed], [2, 2]);
    assert.deepEqual(seen.thesaurus, {
      asked: ['Happy', 'Opposites'],
      chosen: ['A Golden day', 'Golden', true],
      undone: 'A Happy day',
      unknown: ['No matches', 0, 'A Happy day'],
      locked: 'A Happy day'
    });
    assert.deepEqual(seen.pageWindow, {
      opened: ['First', 'Plan', 'undefined'],
      toMain: ['First and second', true, true],
      cursorStays: true,
      fromMain: 'First and second and third',
      oldIsRefused: ['Plan', 'First and second and third'],
      cleaned: [true, false],
      light: [true, true],
      dark: [true, true],
      buttons: Array(8).fill(true),
      locked: [false, true],
      closesWithPage: true
    });
    assert.deepEqual([seen.look.half, seen.look.halfShades, seen.look.left], [90, [true, true], 0]);
    assert.deepEqual(seen.look.still, [
      [true, 0],
      [false, 0]
    ]);
    delete seen.look.still;
    delete seen.look.half;
    delete seen.look.halfShades;
    delete seen.look.left;
    assert.deepEqual(seen.look, {
      buttons: ['Light or dark', 'Match my computer'],
      dark: [true, true],
      darkWords: true,
      light: [false, false],
      lightWords: true
    });
    assert.deepEqual(seen.inkEquation, { read: '\\frac{3}{4}+\\frac{1}{4}=1', before: 13, preview: true, after: [true, 0], undone: [false, 13] });
    assert.deepEqual(seen.captions, {
      shown: true,
      order: ['Sentence 1.', 'Sentence 2.'],
      seen: true,
      untouched: 'Start',
      page: [true, true],
      closed: [true, 'en,de', true, 'false'],
      missing: true
    });
    assert.deepEqual(seen.moments, { recording: true, offered: true, words: ['Early words', 'Later words'], right: true, kept: 2, played: true, copied: true });
    assert.deepEqual(seen.tips, {
      tabs: true,
      tab: 'home',
      tools: true,
      letter: 'B',
      onWords: 0,
      touching: 0,
      bold: true,
      closed: true,
      menu: true,
      escaped: true,
      withLetter: 0
    });
    assert.deepEqual(seen.ribbon, { back: 'view', gone: true, draw: true, group: true, shortcut: true, all: true, shortcutShown: true });
    assert.deepEqual(seen.columns, { before: 1, three: 3, two: 2, kept: [2, 2], printed: [14, '2'], clean: true, otherPage: '' });
    assert.deepEqual([seen.rulerAngle, seen.rulerGone], ['30°', true]);
    assert.deepEqual(seen.colour, { usual: 'rgb(11, 100, 128)', green: 'rgb(47, 110, 29)', kept: 'green', back: true });
  });

  await t.test('a folder of Markdown notes becomes a notebook with working links and pictures', () => {
    const { title, sections, home, rome, ids } = seen.folder;
    assert.equal(title, 'My vault');
    assert.deepEqual(sections, [
      ['My vault', ['Home']],
      ['Trips', ['Rome']]
    ]);
    assert.ok(home.includes(`<a href="brightdesk-notes:${ids.Rome}" rel="noopener noreferrer">the trip</a>`), home);
    assert.doesNotMatch(home, /<script/i);
    assert.ok(rome.content.includes(`brightdesk-notes:${ids.Home}`), rome.content);
    assert.deepEqual(seen.pictureShown, { alt: 'Old town', wide: true });
    assert.deepEqual(seen.pictureTurned, { wide: false, kept: true });
    assert.deepEqual(seen.pictureCropped, { size: [20, 20], crop: [0, 0, 100, 50] });
    assert.deepEqual(seen.copiedPicture, {
      files: 1,
      shown: true,
      own: true
    });
  });

  await t.test('nothing was asked of the internet, and nothing went wrong unseen', () => {
    assert.deepEqual(seen.requests, []);
    assert.deepEqual(seen.problemsInConsole, []);
  });
});
