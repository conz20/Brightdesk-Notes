'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const tags = require('../src/notes-tags');
const parts = require('../src/notes-parts');
const { createNotesBackups } = require('../src/notes-backups');
const { createNotesAttachmentStore } = require('../src/notes-attachment-store');
const { createNotesVault } = require('../src/notes-vault');
const { canGrantSpeechMediaPermission, canCheckSpeechMediaPermission } = require('../src/frame/speech-permissions');

const SUNDAY = new Date(2026, 11, 20, 10, 0);

test('follow-up dates land on the day a person would expect', () => {
  const day = (kind, from = SUNDAY) => tags.dayText(tags.dueDay(kind, from));
  assert.equal(day('today'), '20 Dec 2026');
  assert.equal(day('tomorrow'), '21 Dec 2026');
  assert.equal(day('week', new Date(2026, 11, 16)), '18 Dec 2026');
  assert.equal(day('week'), '20 Dec 2026', 'after Friday, this week means today');
  assert.equal(day('next'), '25 Dec 2026');
  assert.equal(day('next', new Date(2026, 11, 31)), '8 Jan 2027');
});

test('tags are found at the start of a line, with their state and date', () => {
  const html =
    '<ul><li>☐ Buy <b>milk</b></li><li>☑ Call Ana</li></ul><p><b>★&nbsp;</b>Pay &amp; file</p><p><b>?&nbsp;</b>Who comes</p>' +
    '<p>☐ Follow up by 19 Dec 2026: send the form</p><p>Is ☐ a box? No tag here</p><p>☐ </p>';
  const found = tags.inPage(html);
  assert.deepEqual(
    found.map(({ kind, done, text }) => [kind, done, text]),
    [
      ['todo', false, 'Buy milk'],
      ['todo', true, 'Call Ana'],
      ['important', false, 'Pay & file'],
      ['question', false, 'Who comes'],
      ['followUp', false, 'send the form']
    ]
  );
  assert.equal(tags.isLate(found[4].due, SUNDAY), true);
  assert.equal(tags.isLate(tags.dueDay('today', SUNDAY), SUNDAY), false);
  assert.deepEqual(tags.inPage(''), []);
});

test('open follow-ups become reminders on the morning of their day', () => {
  const page = {
    id: 'p1',
    title: 'Trip',
    content: '<p>☐ Follow up by 21 Dec 2026: book the room</p><p>☑ Follow up by 22 Dec 2026: done</p><p>☐ Follow up by 1 Dec 2026: late</p>'
  };
  const [one, ...others] = tags.reminders(page, 'Home', SUNDAY);
  assert.equal(others.length, 0);
  assert.equal(new Date(one.reminderAt).getHours(), 9);
  assert.deepEqual([one.pageTitle, one.notebookTitle], ['book the room', 'Home']);
  assert.notEqual(one.pageId, 'p1', 'the page keeps its own reminder');
});

test('a spreadsheet in a page keeps formulas, works them out and survives odd input', () => {
  const cells = parts.readSheet('Item\tCost\nBread\t3\nMilk\t2.5\nTotal\t=SUM(B2:B3)');
  assert.equal(parts.writeSheet(cells), 'Item\tCost\nBread\t3\nMilk\t2.5\nTotal\t=SUM(B2:B3)');
  assert.equal(String(parts.shown(cells, 3, 1)), '5.5');
  assert.equal(parts.shown(cells, 0, 0), 'Item');
  assert.deepEqual(parts.readSheet(''), [['']]);
  assert.deepEqual(parts.readSheet('a\nb\tc'), [
    ['a', ''],
    ['b', 'c']
  ]);
  assert.equal(parts.readSheet('x\n'.repeat(900)).length, parts.MOST_ROWS);
});

test('rows, columns and pasted tables fit into the sheet', () => {
  const cells = parts.readSheet('1\t2\n3\t4');
  parts.addRow(cells, 0);
  assert.equal(parts.writeSheet(cells), '1\t2\n\t\n3\t4');
  parts.removeRow(cells, 1);
  parts.addColumn(cells, 0);
  assert.equal(parts.writeSheet(cells), '1\t\t2\n3\t\t4');
  parts.removeColumn(cells, 1);
  parts.paste(cells, 1, 1, 'a\tb\r\nc\td\r\n');
  assert.equal(parts.writeSheet(cells), '1\t2\t\n3\ta\tb\n\tc\td');
  const single = parts.readSheet('x');
  parts.removeRow(single, 0);
  parts.removeColumn(single, 0);
  assert.equal(parts.writeSheet(single), 'x', 'the last cell stays');
});

test('only sound stored page parts are shown', () => {
  const id = '3f0e8a52-7c1d-4f7b-9a53-0d7a5a1c2b3d';
  assert.equal(parts.isSound('sheet', 'a\tb'), true);
  assert.equal(parts.isSound('picture', `${id}\nCat.png`), true);
  assert.equal(parts.isSound('picture', '../x\nCat.png'), false);
  assert.equal(parts.isSound('script', 'x'), false);
});

async function place(t) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'notes-backups-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  return folder;
}

const project = (id, words = 'first') => ({
  docs: {
    notes: {
      notebooks: [
        {
          title: 'Home',
          sections: [
            {
              pages: [{ title: words, attachments: [{ id, fileName: 'list.txt' }] }]
            }
          ]
        }
      ]
    }
  }
});

test('a dated backup brings back pages and their files', async t => {
  const folder = await place(t);
  const store = createNotesAttachmentStore({
    baseDirectory: path.join(folder, 'files'),
    vault: createNotesVault()
  });
  const file = await store.importBytes('list.txt', Buffer.from('milk'));
  let now = new Date(2026, 11, 20, 9, 5, 7);
  const backups = createNotesBackups({
    folder: path.join(folder, 'backups'),
    getStore: () => store,
    now: () => now
  });
  const made = await backups.make(project(file.id));
  assert.equal(made.id, '2026-12-20 09.05.07');
  await store.removeFile(file);
  now = new Date(2026, 11, 21, 9, 0, 0);
  await backups.make(project(file.id, 'second'));
  assert.deepEqual(
    (await backups.list()).map(({ id }) => id),
    ['2026-12-21 09.00.00', '2026-12-20 09.05.07']
  );
  const back = await backups.open('2026-12-20 09.05.07');
  assert.equal(back.notebooks[0].sections[0].pages[0].title, 'first');
  assert.equal((await fs.readFile(await store.resolvePath(file))).toString(), 'milk');
  await assert.rejects(backups.open('../files'), /could not be found/);
});

test('ten backups are kept, half-made ones are ignored and one day gets one automatic backup', async t => {
  const folder = await place(t);
  const store = createNotesAttachmentStore({
    baseDirectory: path.join(folder, 'files')
  });
  let day = 1;
  const backups = createNotesBackups({
    folder: path.join(folder, 'backups'),
    getStore: () => store,
    now: () => new Date(2026, 10, day, 8, 0, 0)
  });
  const empty = { docs: { notes: { notebooks: [] } } };
  for (; day <= 13; day++) await backups.make(empty);
  await fs.mkdir(path.join(folder, 'backups', '2026-12-01 08.00.00.part'));
  const list = await backups.list();
  assert.equal(list.length, 10);
  assert.equal(list.at(-1).id, '2026-11-04 08.00.00');
  day = 13;
  assert.equal(await backups.daily(empty), null);
  day = 14;
  assert.equal((await backups.daily(empty)).id, '2026-11-14 08.00.00');
});

test('backups asked for in the same second are all kept whole, and one day still gets one automatic backup', async t => {
  const folder = await place(t);
  const store = createNotesAttachmentStore({
    baseDirectory: path.join(folder, 'files')
  });
  const backups = createNotesBackups({
    folder: path.join(folder, 'backups'),
    getStore: () => store,
    now: () => new Date(2026, 11, 30, 23, 59, 59)
  });
  const pages = title => ({ docs: { notes: { notebooks: [{ title, sections: [] }] } } });
  const [first, again, second, third] = await Promise.all([
    backups.daily(pages('daily')),
    backups.daily(pages('daily again')),
    backups.make(pages('second')),
    backups.make(pages('third'))
  ]);
  assert.equal(first.id, '2026-12-30 23.59.59');
  assert.equal(again, null);
  assert.equal(second.id, '2026-12-31 00.00.00');
  assert.equal(third.id, '2026-12-31 00.00.01');
  for (const [made, title] of [
    [first, 'daily'],
    [second, 'second'],
    [third, 'third']
  ])
    assert.equal((await backups.open(made.id)).notebooks[0].title, title);
  assert.deepEqual((await fs.readdir(path.join(folder, 'backups'))).sort(), [first.id, second.id, third.id]);
});

test('a backup that fails does not stop the next one', async t => {
  const folder = await place(t);
  const backups = createNotesBackups({
    folder: path.join(folder, 'backups'),
    getStore: () => createNotesAttachmentStore({ baseDirectory: path.join(folder, 'files') })
  });
  await assert.rejects(backups.make({}));
  assert.ok((await backups.make({ docs: { notes: { notebooks: [] } } })).id);
});

test('files of a protected section stay locked in a backup', async t => {
  const folder = await place(t);
  const vault = createNotesVault({ cost: 2 ** 14 });
  const store = createNotesAttachmentStore({
    baseDirectory: path.join(folder, 'files'),
    vault
  });
  const file = await store.importBytes('list.txt', Buffer.from('secret milk'));
  const protection = {
    ...vault.seal(await vault.protect('pass word'), '[]'),
    files: [{ id: file.id, fileName: 'file.txt' }]
  };
  const backups = createNotesBackups({
    folder: path.join(folder, 'backups'),
    getStore: () => store
  });
  const { id } = await backups.make({
    docs: { notes: { notebooks: [{ sections: [{ pages: [], protection }] }] } }
  });
  const copy = await fs.readFile(path.join(folder, 'backups', id, 'files', `${file.id}.txt`));
  assert.doesNotMatch(copy.toString('latin1'), /milk/);
});


function stopAttachmentReplaceAt(step) {
  const stopped = Object.assign(new Error(`stopped at ${step}`), { code: 'EIO' });
  return {
    ...fs,
    async open(target, flags, mode) {
      if (step === 'open' && flags === 'wx') throw stopped;
      const handle = await fs.open(target, flags, mode);
      if (flags !== 'wx') return handle;
      let written = 0;
      return {
        async write(buffer, offset, length, position) {
          if (step === 'write' && written > 0) throw stopped;
          const size = step === 'write' ? Math.max(1, Math.floor(length / 2)) : length;
          const result = await handle.write(buffer, offset, size, position);
          written += result.bytesWritten;
          return result;
        },
        async sync() {
          if (step === 'sync') throw stopped;
          return handle.sync();
        },
        close: () => handle.close()
      };
    },
    async rename(from, to) {
      if (step === 'rename') throw stopped;
      return fs.rename(from, to);
    }
  };
}

test('replacing a Notes attachment after recovery keeps the old file whole if interrupted', async t => {
  const folder = await place(t);
  const baseDirectory = path.join(folder, 'attachments');
  const original = createNotesAttachmentStore({ baseDirectory });
  const file = await original.importBytes('list.txt', Buffer.from('the complete old attachment'));
  const target = await original.resolvePath(file);

  for (const step of ['open', 'write', 'sync', 'rename']) {
    const interrupted = createNotesAttachmentStore({
      baseDirectory,
      io: stopAttachmentReplaceAt(step)
    });
    await assert.rejects(
      interrupted.putBack(file.id + '.txt', Buffer.from('the replacement attachment')),
      new RegExp(`stopped at ${step}`)
    );
    assert.equal(await fs.readFile(target, 'utf8'), 'the complete old attachment', `the old attachment survives ${step}`);
    assert.deepEqual(await fs.readdir(baseDirectory), [path.basename(target)], `no partial attachment remains after ${step}`);
  }

  const healthy = createNotesAttachmentStore({ baseDirectory });
  await healthy.putBack(file.id + '.txt', Buffer.from('the replacement attachment'));
  assert.equal(await fs.readFile(target, 'utf8'), 'the replacement attachment');
  assert.deepEqual(await fs.readdir(baseDirectory), [path.basename(target)]);
});

test('a recording with pictures is known as a video', async t => {
  const store = createNotesAttachmentStore({ baseDirectory: await place(t) });
  const head = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);
  const sound = await store.importBytes('a.webm', Buffer.concat([head, Buffer.from('A_OPUS')]));
  const film = await store.importBytes('b.webm', Buffer.concat([head, Buffer.from('V_VP8 A_OPUS')]));
  assert.equal(sound.mimeType, 'audio/webm');
  assert.equal(film.mimeType, 'video/webm');
  assert.equal((await store.readSound(film)).mimeType, 'video/webm');
});

test('the camera opens only for the moment after Record video, and dictation never opens it', () => {
  const url = 'file:///notes/index.html';
  const facts = {
    webContentsIsMain: true,
    permission: 'media',
    armed: true,
    isMainFrame: true,
    requestingUrl: url,
    expectedUrl: url
  };
  const both = ['audio', 'video'];
  assert.equal(canGrantSpeechMediaPermission({ ...facts, mediaTypes: both }), false);
  assert.equal(
    canGrantSpeechMediaPermission({
      ...facts,
      mediaTypes: both,
      cameraArmed: true
    }),
    true
  );
  assert.equal(canGrantSpeechMediaPermission({ ...facts, mediaTypes: ['audio'] }), true);
  assert.equal(
    canGrantSpeechMediaPermission({
      ...facts,
      mediaTypes: both,
      cameraArmed: true,
      armed: false
    }),
    false
  );
  assert.equal(
    canGrantSpeechMediaPermission({
      ...facts,
      mediaTypes: [...both, 'screen'],
      cameraArmed: true
    }),
    false
  );
  assert.equal(
    canGrantSpeechMediaPermission({
      ...facts,
      mediaTypes: both,
      cameraArmed: true,
      requestingUrl: 'https://example.com'
    }),
    false
  );
  assert.equal(canCheckSpeechMediaPermission({ ...facts, mediaType: 'video' }), false);
  assert.equal(
    canCheckSpeechMediaPermission({
      ...facts,
      mediaType: 'video',
      cameraArmed: true
    }),
    true
  );
});
