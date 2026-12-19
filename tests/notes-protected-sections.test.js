'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const { createNotesVault } = require('../src/notes-vault');
const { createNotesAttachmentStore } = require('../src/notes-attachment-store');
const protection = require('../src/notes-protection');
const service = require('../src/notes-service');

const COST = 2 ** 14;
const newVault = () => createNotesVault({ cost: COST });

async function folder(t) {
  const place = await fs.mkdtemp(path.join(os.tmpdir(), 'notes-vault-'));
  t.after(() => fs.rm(place, { recursive: true, force: true }));
  return place;
}

test('pages are unreadable without the password and come back with it', async () => {
  const vault = newVault();
  const shell = await vault.protect('a long password');
  const sealed = vault.seal(shell, '[{"title":"Secret plan"}]');
  assert.doesNotMatch(JSON.stringify(sealed), /Secret|plan|password/);
  assert.equal(vault.isOpen(sealed), true);
  vault.lock(sealed);
  assert.equal(vault.isOpen(sealed), false);
  assert.throws(() => vault.seal(sealed, '[]'), /locked/);

  const later = newVault();
  await assert.rejects(later.unlock(sealed, 'a wrong password'), /not the right password/);
  assert.equal(await later.unlock(sealed, 'a long password'), '[{"title":"Secret plan"}]');
});

test('the same pages never look the same twice, and changed bytes are refused', async () => {
  const vault = newVault();
  const shell = await vault.protect('pass word');
  const one = vault.seal(shell, 'the same');
  const two = vault.seal(shell, 'the same');
  assert.notEqual(one.body.data, two.body.data);
  const bytes = Buffer.from(one.body.data, 'base64');
  bytes[0] ^= 1;
  const changed = {
    ...one,
    body: { ...one.body, data: bytes.toString('base64') }
  };
  await assert.rejects(newVault().unlock(changed, 'pass word'), /damaged/);
});

test('a new password replaces the old one without touching the pages', async () => {
  const vault = newVault();
  const sealed = vault.seal(await vault.protect('old one'), 'pages');
  const changed = await vault.changePassword(sealed, 'new one');
  assert.equal(changed.body.data, sealed.body.data);
  await assert.rejects(newVault().unlock(changed, 'old one'), /not the right password/);
  assert.equal(await newVault().unlock(changed, 'new one'), 'pages');
});

test('a damaged or unreasonable lock is refused before any work is done', async () => {
  const vault = newVault();
  const sealed = vault.seal(await vault.protect('pass word'), 'pages');
  for (const broken of [null, {}, { ...sealed, version: 2 }, { ...sealed, secret: { ...sealed.secret, cost: 2 ** 30 } }, { ...sealed, body: null }]) {
    await assert.rejects(newVault().unlock(broken, 'pass word'), /damaged/);
  }
  await assert.rejects(vault.protect(''), /Type a password/);
});

test('files in a protected section are locked on the disk and open only with the section', async t => {
  const place = await folder(t);
  const vault = newVault();
  const store = createNotesAttachmentStore({ baseDirectory: place, vault });
  const file = await store.importBytes('list.txt', Buffer.from('milk and bread'));
  const shell = await vault.protect('pass word');
  const sealed = vault.seal(shell, '[]');
  const onDisk = () => fs.readFile(path.join(place, `${file.id}.txt`), 'utf8');

  await store.sealFile(file, sealed);
  await store.sealFile(file, sealed);
  assert.doesNotMatch(await onDisk(), /milk/);
  assert.equal((await store.readTextForSearch(file)).text, 'milk and bread');
  assert.equal(Buffer.from(await store.exportBase64(file), 'base64').toString(), 'milk and bread');

  vault.lock(sealed);
  await assert.rejects(store.readTextForSearch(file), /locked/);
  await vault.unlock(sealed, 'pass word');
  await store.releaseFile(file);
  assert.equal(await onDisk(), 'milk and bread');
  assert.deepEqual((await fs.readdir(place)).length, 1);
});

test('a locked file travels with a project copy and is never written over', async t => {
  const vault = newVault();
  const from = createNotesAttachmentStore({
    baseDirectory: await folder(t),
    vault
  });
  const to = createNotesAttachmentStore({
    baseDirectory: await folder(t),
    vault
  });
  const file = await from.importBytes('list.txt', Buffer.from('milk and bread'));
  const sealed = vault.seal(await vault.protect('pass word'), '[]');
  // With AutoSave off the file may not be locked yet. It still leaves in locked form.
  const data = await from.exportSealed(file, sealed);
  assert.doesNotMatch(Buffer.from(data, 'base64').toString('latin1'), /milk/);
  assert.equal(await to.importSealed(file, data), true);
  assert.equal(await to.importSealed(file, data), false);
  assert.equal((await to.readTextForSearch(file)).text, 'milk and bread');
  await assert.rejects(to.importSealed(file, Buffer.from('plain').toString('base64')), /damaged/);
});

function workspace() {
  const made = service.createNotesWorkspace({
    ownerId: 'local-owner',
    notebookTitle: 'Home'
  });
  const notebook = made.notebooks[0];
  const section = service.createSection(notebook, { title: 'Private' });
  service.createPage(notebook, section.id, {
    title: 'Secret plan',
    content: 'hidden words'
  });
  return { made, notebook, section };
}

test('saved work never holds the pages of a protected section', async () => {
  const { made, section } = workspace();
  const vault = newVault();
  section.protection = await vault.protect('pass word');
  made.activeSectionId = section.id;
  made.text = 'hidden words';
  const sealer = protection.createSealer((lock, text) => vault.seal(lock, text));
  const saved = sealer.sealed({ notes: made, pages: { title: 'x' } });
  assert.doesNotMatch(JSON.stringify(saved), /Secret plan|hidden words/);
  assert.equal(section.pages[0].title, 'Secret plan', 'the open pages stay as they were');
  assert.equal(saved.pages.title, 'x');
  service.validateNotesDocument(saved.notes);

  // Nothing is locked again when nothing changed, so saving stays quick and the saved text stays the same.
  assert.equal(JSON.stringify(sealer.sealed({ notes: made }).notes.notebooks), JSON.stringify(saved.notes.notebooks));
  section.pages[0].content = 'other words';
  assert.notEqual(JSON.stringify(sealer.sealed({ notes: made }).notes.notebooks), JSON.stringify(saved.notes.notebooks));
});

test('locking hides the pages, and opening brings every page back', async () => {
  const { made, section } = workspace();
  const vault = newVault();
  section.protection = await vault.protect('pass word');
  const sealer = protection.createSealer((lock, text) => vault.seal(lock, text));
  const before = structuredClone(section.pages);
  sealer.lock(section);
  vault.lock(section.protection);
  assert.equal(protection.isLocked(section), true);
  assert.deepEqual(section.pages.length, 1);
  service.validateNotesDocument(made);
  assert.equal(JSON.stringify(sealer.sealed({ notes: made })).includes('Secret plan'), false);
  sealer.open(section, await vault.unlock(section.protection, 'pass word'));
  assert.deepEqual(section.pages, before);
  assert.equal(sealer.current(section), section.protection, 'opening a section is not a change');
  assert.equal(protection.isLocked(section), false);
});

test('the lock keeps a list of its files, so a project copy can take them along', async () => {
  const { section } = workspace();
  const id = '3f0e8a52-7c1d-4f7b-9a53-0d7a5a1c2b3d';
  section.pages[0].attachments = [{ id, fileName: 'Payslip.pdf' }];
  const vault = newVault();
  section.protection = await vault.protect('pass word');
  const sealer = protection.createSealer((lock, text) => vault.seal(lock, text));
  sealer.lock(section);
  assert.deepEqual(section.protection.files, [{ id, fileName: 'file.pdf' }]);
});

test('a locked section refuses new pages, moved pages and deleting', async () => {
  const { notebook, section } = workspace();
  const vault = newVault();
  section.protection = await vault.protect('pass word');
  const sealer = protection.createSealer((lock, text) => vault.seal(lock, text));
  const open = notebook.sections[0];
  const secret = section.pages[0].id;
  assert.throws(() => service.recyclePage(notebook, secret, 'local-owner'), /password/, 'a protected page must not reach the recycle bin unnoticed');
  sealer.lock(section);
  assert.throws(() => service.createPage(notebook, section.id, { title: 'New' }), /locked/);
  assert.throws(() => service.movePage(notebook, open.pages[0].id, section.id, null, 'local-owner'), /locked/);
  assert.throws(() => service.recycleSection(notebook, section.id, 'local-owner'), /locked/);
});

test('a page from a protected section is deleted for good and leaves nothing behind', async () => {
  const { notebook, section } = workspace();
  section.protection = await newVault().protect('pass word');
  const id = '3f0e8a52-7c1d-4f7b-9a53-0d7a5a1c2b3d';
  const page = section.pages[0];
  page.attachments = [{ id, fileName: 'Payslip.pdf' }];
  service.createPage(notebook, section.id, { title: 'Second' });
  const removed = service.deleteProtectedPage(notebook, page.id, 'local-owner');
  assert.deepEqual(
    removed.attachments.map(file => file.id),
    [id]
  );
  assert.doesNotMatch(JSON.stringify(notebook), /Secret plan/);
  service.createPage(notebook, section.id, { title: 'Third' });
  service.deleteProtectedSection(notebook, section.id, 'local-owner');
  assert.doesNotMatch(JSON.stringify(notebook), /Second|Third|Private/);
});

test('a changed lock in a file is refused when the file is opened', async () => {
  const { made, section } = workspace();
  const vault = newVault();
  section.protection = await vault.protect('pass word');
  protection.createSealer((lock, text) => vault.seal(lock, text)).lock(section);
  for (const broken of [{}, { ...section.protection, files: [{ id: '../x', fileName: 'a' }] }, { ...section.protection, pageId: 5 }]) {
    const copy = structuredClone(made);
    copy.notebooks[0].sections[1].protection = broken;
    assert.throws(() => service.validateNotesDocument(copy), /password protection/);
  }
});
