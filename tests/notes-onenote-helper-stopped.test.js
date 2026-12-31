'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { runOneNoteHelper } = require('../src/notes-onenote-helper');
const { inspectOneNoteFile } = require('../src/notes-onenote-runtime');
const { validateOneNoteExportManifest, writeOneNoteExportNotebook } = require('../src/notes-onenote-export-runtime');

const HELPER = path.resolve(path.sep, 'test-bin', 'brightdesk-onenote-helper');
const FIXTURE = path.join(__dirname, 'fixtures', 'onenote-export-manifest-v1.json');
const PLAIN_MESSAGE = /Your notes and files have not been changed/;

// Real programs stand in for the helper, so a crash here is a real crash.
const CRASH = 'process.stdin.resume(); process.stdin.on("end", () => process.exit(101));';
const KILLED = 'process.stdin.resume(); process.stdin.on("end", () => process.kill(process.pid, "SIGKILL"));';
const answer = (value, code = 0) =>
  `process.stdin.resume(); process.stdin.on("end", () => process.stdout.write(${JSON.stringify(JSON.stringify(value))}, () => process.exit(${code})));`;
const SECTION = {
  protocolVersion: 1,
  status: 'ok',
  result: {
    kind: 'section',
    title: 'S',
    entries: [{ kind: 'section', id: 's', title: 'S', pages: [] }],
    attachments: []
  },
  warnings: []
};
const REFUSED = {
  protocolVersion: 1,
  status: 'error',
  error: { code: 'invalid_section', message: 'This section is damaged.' }
};

let directory;
let roots;

test.beforeEach(async t => {
  t.mock.method(console, 'warn', () => {});
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-onenote-stopped-'));
  roots = [];
});
test.afterEach(() => fs.rm(directory, { recursive: true, force: true }));

function helperThatRuns(...programs) {
  return request => {
    roots.push(request.stagingRoot);
    const program = programs[roots.length - 1];
    return runOneNoteHelper({
      ...request,
      spawnProcess: (_file, _args, options) =>
        spawn(process.execPath, ['-e', program], {
          ...options,
          env: process.env
        })
    });
  };
}

async function inspect(runHelper, extra = {}) {
  const selectedPath = path.join(directory, 'Section.one');
  await fs.writeFile(selectedPath, 'one-data');
  const prepareInput = async () => {
    const rootPath = await fs.mkdtemp(path.join(directory, 'stage-'));
    await fs.copyFile(selectedPath, path.join(rootPath, 'Section.one'));
    const cleanup = () => fs.rm(rootPath, { recursive: true, force: true });
    return {
      format: 'section',
      rootPath,
      relativeInputPath: 'Section.one',
      fileCount: 1,
      totalBytes: 8,
      cleanup
    };
  };
  return inspectOneNoteFile({
    selectedPath,
    stagingParent: directory,
    helperPath: HELPER,
    prepareInput,
    runHelper,
    ...extra
  });
}

const exportOptions = async runHelper => ({
  helperPath: HELPER,
  stagingParent: directory,
  manifest: JSON.parse(await fs.readFile(FIXTURE, 'utf8')),
  readAttachmentBase64: async () => '',
  runHelper
});

for (const [name, program] of [
  ['crashes', CRASH],
  ['is ended by the computer', KILLED]
]) {
  test(`an import finishes when the helper ${name} once`, async () => {
    const result = await inspect(helperThatRuns(program, answer(SECTION)));

    assert.equal(result.response.result.title, 'S');
    assert.equal(roots.length, 2);
    assert.notEqual(roots[0], roots[1]);
    assert.deepEqual(await fs.readdir(directory), ['Section.one']);
  });
}

test('a helper that keeps crashing is started twice at most and gives a plain message', async () => {
  await assert.rejects(inspect(helperThatRuns(CRASH, CRASH)), PLAIN_MESSAGE);

  assert.equal(roots.length, 2);
  assert.deepEqual(await fs.readdir(directory), ['Section.one']);
});

test('a damaged section is refused at once with its own message', async () => {
  await assert.rejects(inspect(helperThatRuns(answer(REFUSED, 1))), /This section is damaged/);

  assert.equal(roots.length, 1);
});

test('a cancelled import is not started again', async () => {
  const controller = new AbortController();
  const crashThenCancel = async request => {
    try {
      return await helperThatRuns(CRASH)(request);
    } finally {
      controller.abort();
    }
  };

  await assert.rejects(inspect(crashThenCancel, { signal: controller.signal }));

  assert.equal(roots.length, 1);
});

test('the check before an export finishes when the helper crashes once', async () => {
  const result = {
    kind: 'export-manifest-validation',
    schemaVersion: 1,
    notebookTitle: 'Research notebook',
    sectionGroups: 1,
    sections: 1,
    pages: 2,
    attachments: 0,
    warnings: 0
  };
  const response = { protocolVersion: 2, status: 'ok', result, warnings: [] };

  const checked = await validateOneNoteExportManifest(await exportOptions(helperThatRuns(CRASH, answer(response))));

  assert.equal(checked.validated, true);
  assert.notEqual(roots[0], roots[1]);
  assert.deepEqual(await fs.readdir(directory), []);
});

test('an export that keeps crashing leaves the chosen folder empty', async () => {
  const selectedParentDirectory = path.join(directory, 'chosen');
  await fs.mkdir(selectedParentDirectory);
  const options = await exportOptions(helperThatRuns(CRASH, CRASH));

  await assert.rejects(writeOneNoteExportNotebook({ ...options, selectedParentDirectory }), PLAIN_MESSAGE);

  assert.equal(roots.length, 2);
  assert.deepEqual(await fs.readdir(selectedParentDirectory), []);
  assert.deepEqual(await fs.readdir(directory), ['chosen']);
});
