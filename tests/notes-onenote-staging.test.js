'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { prepareOneNoteInput } = require('../src/notes-onenote-staging');

async function withTempDirectory(callback) {
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-onenote-test-'));
  try {
    await callback(parent);
  } finally {
    await fs.rm(parent, { recursive: true, force: true });
  }
}

test('stages a single local .one section into an isolated temporary root', async () => {
  await withTempDirectory(async parent => {
    const source = path.join(parent, 'Section.one');
    await fs.writeFile(source, 'one-section-data');
    const result = await prepareOneNoteInput(source, parent);

    try {
      assert.equal(result.format, 'section');
      assert.equal(result.fileCount, 1);
      assert.equal(result.totalBytes, Buffer.byteLength('one-section-data'));
      assert.equal(result.relativeInputPath, 'Section.one');
      assert.notEqual(result.rootPath, parent);
      assert.equal(await fs.readFile(result.inputPath, 'utf8'), 'one-section-data');
    } finally {
      await result.cleanup();
    }
    await assert.rejects(fs.access(result.rootPath));
  });
});

test('stages a notebook tree and preserves nested section-group paths', async () => {
  await withTempDirectory(async parent => {
    const sourceRoot = path.join(parent, 'Notebook');
    const group = path.join(sourceRoot, 'Research');
    await fs.mkdir(group, { recursive: true });
    await fs.writeFile(path.join(sourceRoot, 'Notebook.onetoc2'), 'toc');
    await fs.writeFile(path.join(sourceRoot, 'General.one'), 'general');
    await fs.writeFile(path.join(group, 'Research.onetoc2'), 'group toc');
    await fs.writeFile(path.join(group, 'Experiments.one'), 'experiment data');
    await fs.writeFile(path.join(sourceRoot, 'readme.txt'), 'not a OneNote section');

    const result = await prepareOneNoteInput(path.join(sourceRoot, 'Notebook.onetoc2'), parent);
    try {
      assert.equal(result.format, 'notebook');
      assert.equal(result.relativeInputPath, 'Notebook.onetoc2');
      assert.equal(result.fileCount, 4);
      assert.equal(await fs.readFile(path.join(result.rootPath, 'Research', 'Experiments.one'), 'utf8'), 'experiment data');
      await assert.rejects(fs.access(path.join(result.rootPath, 'readme.txt')));
    } finally {
      await result.cleanup();
    }
  });
});

test('stages a local .onepkg archive as a notebook import without unpacking it in Node', async () => {
  await withTempDirectory(async parent => {
    const source = path.join(parent, 'Research.onepkg');
    await fs.writeFile(source, 'bounded-cab-package');
    const result = await prepareOneNoteInput(source, parent);
    try {
      assert.equal(result.format, 'notebook');
      assert.equal(result.fileCount, 1);
      assert.equal(result.totalBytes, Buffer.byteLength('bounded-cab-package'));
      assert.equal(result.relativeInputPath, 'Research.onepkg');
      assert.equal(await fs.readFile(result.inputPath, 'utf8'), 'bounded-cab-package');
      assert.notEqual(result.rootPath, parent);
    } finally {
      await result.cleanup();
    }
    await assert.rejects(fs.access(result.rootPath));
  });
});

test('rejects extensions other than .one, .onetoc2 and .onepkg', async () => {
  await withTempDirectory(async parent => {
    const source = path.join(parent, 'notes.md');
    await fs.writeFile(source, '# notes');
    await assert.rejects(
      prepareOneNoteInput(source, parent),
      /Choose a OneNote \.one section, \.onetoc2 notebook index or \.onepkg notebook package/
    );
  });
});

test('rejects a selected symbolic-link file', { skip: process.platform === 'win32' }, async () => {
  await withTempDirectory(async parent => {
    const actual = path.join(parent, 'Actual.one');
    const link = path.join(parent, 'Linked.one');
    await fs.writeFile(actual, 'data');
    await fs.symlink(actual, link);
    await assert.rejects(prepareOneNoteInput(link, parent), /symbolic links are not allowed/i);
  });
});

test('rejects symbolic links anywhere inside a selected notebook tree', { skip: process.platform === 'win32' }, async () => {
  await withTempDirectory(async parent => {
    const sourceRoot = path.join(parent, 'Notebook');
    await fs.mkdir(sourceRoot);
    await fs.writeFile(path.join(sourceRoot, 'Notebook.onetoc2'), 'toc');
    await fs.writeFile(path.join(sourceRoot, 'Section.one'), 'section');
    const outside = path.join(parent, 'Outside.one');
    await fs.writeFile(outside, 'outside');
    await fs.symlink(outside, path.join(sourceRoot, 'Linked.one'));

    await assert.rejects(
      prepareOneNoteInput(path.join(sourceRoot, 'Notebook.onetoc2'), parent),
      /symbolic links are not allowed/i
    );
  });
});

test('ignores unrelated regular files but does not follow unrelated symlinks', { skip: process.platform === 'win32' }, async () => {
  await withTempDirectory(async parent => {
    const sourceRoot = path.join(parent, 'Notebook');
    await fs.mkdir(sourceRoot);
    await fs.writeFile(path.join(sourceRoot, 'Notebook.onetoc2'), 'toc');
    await fs.writeFile(path.join(sourceRoot, 'Section.one'), 'section');
    await fs.symlink(path.join(parent, 'missing.bin'), path.join(sourceRoot, 'unused.bin'));
    await assert.rejects(
      prepareOneNoteInput(path.join(sourceRoot, 'Notebook.onetoc2'), parent),
      /symbolic links are not allowed/i
    );
  });
});

test('enforces the per-file byte limit before staging', async () => {
  await withTempDirectory(async parent => {
    const source = path.join(parent, 'Large.one');
    await fs.writeFile(source, Buffer.alloc(20));
    await assert.rejects(
      prepareOneNoteInput(source, parent, { maxFileBytes: 10 }),
      /per-file size limit/i
    );
  });
});

test('enforces the aggregate notebook byte limit', async () => {
  await withTempDirectory(async parent => {
    const sourceRoot = path.join(parent, 'Notebook');
    await fs.mkdir(sourceRoot);
    await fs.writeFile(path.join(sourceRoot, 'Notebook.onetoc2'), '12345');
    await fs.writeFile(path.join(sourceRoot, 'Section.one'), '67890');
    await assert.rejects(
      prepareOneNoteInput(path.join(sourceRoot, 'Notebook.onetoc2'), parent, { maxTotalBytes: 8 }),
      /aggregate size limit/i
    );
  });
});

test('enforces the number of relevant OneNote files', async () => {
  await withTempDirectory(async parent => {
    const sourceRoot = path.join(parent, 'Notebook');
    await fs.mkdir(sourceRoot);
    await fs.writeFile(path.join(sourceRoot, 'Notebook.onetoc2'), 'toc');
    await fs.writeFile(path.join(sourceRoot, 'One.one'), '1');
    await fs.writeFile(path.join(sourceRoot, 'Two.one'), '2');
    await assert.rejects(
      prepareOneNoteInput(path.join(sourceRoot, 'Notebook.onetoc2'), parent, { maxFiles: 2 }),
      /file-count limit/i
    );
  });
});

test('rejects notebook directory trees deeper than the configured limit', async () => {
  await withTempDirectory(async parent => {
    const sourceRoot = path.join(parent, 'Notebook');
    const deep = path.join(sourceRoot, 'A', 'B', 'C');
    await fs.mkdir(deep, { recursive: true });
    await fs.writeFile(path.join(sourceRoot, 'Notebook.onetoc2'), 'toc');
    await fs.writeFile(path.join(deep, 'Section.one'), 'section');
    await assert.rejects(
      prepareOneNoteInput(path.join(sourceRoot, 'Notebook.onetoc2'), parent, { maxDepth: 1 }),
      /directory-depth limit/i
    );
  });
});

// Windows and macOS disks normally cannot hold two names that differ only by case.
test('rejects case-insensitive path collisions that would be ambiguous on Windows', { skip: process.platform !== 'linux' }, async () => {
  await withTempDirectory(async parent => {
    const sourceRoot = path.join(parent, 'Notebook');
    await fs.mkdir(sourceRoot);
    await fs.writeFile(path.join(sourceRoot, 'Notebook.onetoc2'), 'toc');
    await fs.writeFile(path.join(sourceRoot, 'Section.one'), 'one');
    await fs.writeFile(path.join(sourceRoot, 'section.ONE'), 'two');
    await assert.rejects(
      prepareOneNoteInput(path.join(sourceRoot, 'Notebook.onetoc2'), parent),
      /case-insensitive path collision/i
    );
  });
});

// Windows treats the colon as an alternate data stream, so this file cannot exist there.
test('rejects non-portable path components instead of rewriting OneNote references', { skip: process.platform === 'win32' }, async () => {
  await withTempDirectory(async parent => {
    const sourceRoot = path.join(parent, 'Notebook');
    await fs.mkdir(sourceRoot);
    await fs.writeFile(path.join(sourceRoot, 'Notebook.onetoc2'), 'toc');
    await fs.writeFile(path.join(sourceRoot, 'bad:name.one'), 'section');
    await assert.rejects(
      prepareOneNoteInput(path.join(sourceRoot, 'Notebook.onetoc2'), parent),
      /not portable across Windows, macOS and Linux/i
    );
  });
});

test('rejects empty notebooks with no .one section files', async () => {
  await withTempDirectory(async parent => {
    const sourceRoot = path.join(parent, 'Notebook');
    await fs.mkdir(sourceRoot);
    await fs.writeFile(path.join(sourceRoot, 'Notebook.onetoc2'), 'toc');
    await assert.rejects(
      prepareOneNoteInput(path.join(sourceRoot, 'Notebook.onetoc2'), parent),
      /does not contain any \.one section files/i
    );
  });
});

test('stops OneNote staging immediately when the caller has cancelled', async () => {
  await withTempDirectory(async parent => {
    const source = path.join(parent, 'Section.one');
    const stagingParent = path.join(parent, 'temporary');
    await fs.writeFile(source, 'section');
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(
      prepareOneNoteInput(source, stagingParent, { signal: controller.signal }),
      error => error.name === 'AbortError' && /cancelled/i.test(error.message)
    );
    await assert.rejects(fs.access(stagingParent));
  });
});

test('cleanup is safe to call more than once', async () => {
  await withTempDirectory(async parent => {
    const source = path.join(parent, 'Section.one');
    await fs.writeFile(source, 'data');
    const result = await prepareOneNoteInput(source, parent);
    await result.cleanup();
    await result.cleanup();
    await assert.rejects(fs.access(result.rootPath));
  });
});
