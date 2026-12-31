'use strict';

// OF-005: a save that stops part way must leave the last saved file whole.
// Each test stops the save at one step on the way to the disk and then checks the old file.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { exportOfficeFile, openOfficeFile } = require('../src/file-service');
const { writeFileSafely } = require('../src/safe-save');

const GOOD = 'The last saved words.\n';

async function folderWithSavedFile(name = 'letter.txt') {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-interrupted-save-'));
  const filePath = path.join(directory, name);
  await fs.writeFile(filePath, GOOD);
  return { directory, filePath };
}

// The real file system, with one step made to fail like a full disk or a stopped program.
function stopAt(step) {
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
          // Half the words reach the disk, then the save stops.
          if (step === 'write' && written > 0) throw stopped;
          const half = step === 'write' ? Math.max(1, Math.floor(length / 2)) : length;
          const result = await handle.write(buffer, offset, half, position);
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

for (const step of ['open', 'write', 'sync', 'rename']) {
  test(`a save stopped at ${step} keeps the last saved file whole and leaves nothing behind`, async () => {
    const { directory, filePath } = await folderWithSavedFile();
    try {
      await assert.rejects(writeFileSafely(filePath, 'New words that never finished saving. '.repeat(500), stopAt(step)), /stopped at/);
      assert.equal(await fs.readFile(filePath, 'utf8'), GOOD);
      assert.deepEqual(await fs.readdir(directory), ['letter.txt']);
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });
}

test('the next save after a stopped one works and replaces the file completely', async () => {
  const { directory, filePath } = await folderWithSavedFile();
  try {
    await assert.rejects(writeFileSafely(filePath, 'half', stopAt('rename')));
    await writeFileSafely(filePath, 'Saved again.\n');
    assert.equal(await fs.readFile(filePath, 'utf8'), 'Saved again.\n');
    assert.deepEqual(await fs.readdir(directory), ['letter.txt']);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('a save writes the whole of a large file, even when the disk takes it in pieces', async () => {
  const { directory, filePath } = await folderWithSavedFile('big.txt');
  const big = Buffer.alloc(3 * 1024 * 1024, 'a');
  const pieces = {
    ...fs,
    async open(target, flags, mode) {
      const handle = await fs.open(target, flags, mode);
      if (flags !== 'wx') return handle;
      return {
        write: (buffer, offset, length, position) => handle.write(buffer, offset, Math.min(length, 4096), position),
        sync: () => handle.sync(),
        close: () => handle.close()
      };
    }
  };
  try {
    await writeFileSafely(filePath, big, pieces);
    assert.ok((await fs.readFile(filePath)).equals(big));
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('a save keeps working where a folder cannot be flushed, as on Windows', async () => {
  const { directory, filePath } = await folderWithSavedFile();
  const noFolderFlush = {
    ...fs,
    async open(target, flags, mode) {
      if (flags === 'r') throw Object.assign(new Error('EISDIR'), { code: 'EISDIR' });
      return fs.open(target, flags, mode);
    }
  };
  try {
    await writeFileSafely(filePath, 'Saved.\n', noFolderFlush);
    assert.equal(await fs.readFile(filePath, 'utf8'), 'Saved.\n');
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('a save only goes to a full path', async () => {
  await assert.rejects(writeFileSafely('relative.txt', 'x'), /full path/);
});

// The old file gets a second name before the save. A save that writes into the old file changes what
// is under both names; a save that puts a complete new file in its place leaves the second name alone.
const EVERY_FORMAT = [
  ['.bdesk', { project: { title: 'Kept', docs: {} } }],
  ['.docx', { kind: 'pages', html: '<p>New words</p>' }],
  ['.html', { kind: 'pages', html: '<p>New words</p>' }],
  ['.xlsx', { kind: 'sheets', title: 'New', rows: [['a', 'b'], ['1', '2']] }],
  ['.csv', { kind: 'sheets', rows: [['a', 'b'], ['1', '2']] }],
  ['.pptx', { kind: 'slides', slides: [{ title: 'New', body: 'words' }] }],
  ['.txt', { kind: 'notes', text: 'New words' }],
  ['.md', { kind: 'notes', text: '# New words' }]
];
for (const [extension, payload] of EVERY_FORMAT) {
  test(`saving a ${extension} file never writes into the old file`, async () => {
    const { directory, filePath } = await folderWithSavedFile(`kept${extension}`);
    const secondName = path.join(directory, 'second-name');
    try {
      await fs.link(filePath, secondName);
      await exportOfficeFile(payload, filePath);
      assert.equal(await fs.readFile(secondName, 'utf8'), GOOD);
      const saved = await fs.readFile(filePath);
      assert.ok(saved.length > 0 && !saved.equals(Buffer.from(GOOD)), 'the new file should be in place');
      assert.deepEqual((await fs.readdir(directory)).sort(), [`kept${extension}`, 'second-name']);
      if (extension === '.bdesk') assert.equal((await openOfficeFile(filePath)).title, 'Kept');
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });
}

test('the PDF export in the main process uses the safe save', async () => {
  const main = await fs.readFile(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
  assert.match(main, /await writeFileSafely\(filePath, pdf\);/);
  assert.doesNotMatch(main, /fs\.writeFile\(filePath, pdf\)/);
});
