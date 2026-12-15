'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { inspectOneNoteFile } = require('../src/notes-onenote-runtime');

test('stages a .one file, inspects it as a section and always cleans the temporary copy', async () => {
  const calls = [];
  const result = await inspectOneNoteFile({
    selectedPath: path.join(path.sep, 'imports', 'General.one'),
    stagingParent: path.join(path.sep, 'tmp', 'brightdesk'),
    helperPath: path.join(path.sep, 'app', 'brightdesk-onenote-helper'),
    prepareInput: async (selectedPath, stagingParent) => {
      calls.push(['stage', selectedPath, stagingParent]);
      return { format: 'section', rootPath: path.join(path.sep, 'tmp', 'stage'), relativeInputPath: 'General.one', fileCount: 1, totalBytes: 200, cleanup: async () => calls.push(['cleanup']) };
    },
    runHelper: async request => {
      calls.push(['run', request.operation, request.inputPath, request.shell]);
      return { protocolVersion: 1, status: 'ok', result: { kind: 'section' }, warnings: [] };
    }
  });

  assert.equal(result.format, 'section');
  assert.equal(result.fileCount, 1);
  assert.equal(result.totalBytes, 200);
  assert.deepEqual(calls.map(call => call[0]), ['stage', 'run', 'cleanup']);
  assert.equal(calls[1][1], 'inspect-section');
  assert.equal(calls[1][2], 'General.one');
  assert.equal(calls[1][3], undefined);
});

test('stages an .onetoc2 tree and inspects the selected notebook index', async () => {
  const calls = [];
  const result = await inspectOneNoteFile({
    selectedPath: path.join(path.sep, 'imports', 'Research', 'Notebook.onetoc2'),
    stagingParent: path.join(path.sep, 'tmp'),
    helperPath: path.join(path.sep, 'app', 'brightdesk-onenote-helper'),
    prepareInput: async () => ({
      format: 'notebook', rootPath: path.join(path.sep, 'tmp', 'stage'),
      relativeInputPath: 'Notebook.onetoc2', fileCount: 8, totalBytes: 900,
      cleanup: async () => calls.push('cleanup')
    }),
    runHelper: async request => {
      calls.push(request);
      return { protocolVersion: 1, status: 'ok', result: { kind: 'notebook' }, warnings: [] };
    }
  });
  assert.equal(result.format, 'notebook');
  assert.equal(calls[0].operation, 'inspect-notebook');
  assert.equal(calls[0].inputPath, 'Notebook.onetoc2');
  assert.equal(calls[0].shell, undefined);
  assert.equal(calls[1], 'cleanup');
});

test('routes a staged .onepkg archive through the notebook parser path and cleans it', async () => {
  const calls = [];
  const result = await inspectOneNoteFile({
    selectedPath: path.join(path.sep, 'imports', 'Research.onepkg'),
    stagingParent: path.join(path.sep, 'tmp'),
    helperPath: path.join(path.sep, 'app', 'brightdesk-onenote-helper'),
    prepareInput: async () => ({
      format: 'notebook',
      rootPath: path.join(path.sep, 'tmp', 'stage'),
      relativeInputPath: 'Research.onepkg',
      fileCount: 1,
      totalBytes: 500,
      cleanup: async () => calls.push('cleanup')
    }),
    runHelper: async request => {
      calls.push(request);
      return { protocolVersion: 1, status: 'ok', result: { kind: 'notebook' }, warnings: [] };
    }
  });
  assert.equal(result.format, 'notebook');
  assert.equal(calls[0].operation, 'inspect-notebook');
  assert.equal(calls[0].inputPath, 'Research.onepkg');
  assert.equal(calls[1], 'cleanup');
});

test('cleans staged files when the native parser fails', async () => {
  let cleaned = false;
  await assert.rejects(() => inspectOneNoteFile({
    selectedPath: path.join(path.sep, 'imports', 'Bad.one'),
    stagingParent: path.join(path.sep, 'tmp'),
    helperPath: path.join(path.sep, 'app', 'helper'),
    prepareInput: async () => ({
      format: 'section', rootPath: path.join(path.sep, 'tmp', 'stage'),
      relativeInputPath: 'Bad.one', fileCount: 1, totalBytes: 10,
      cleanup: async () => { cleaned = true; }
    }),
    runHelper: async () => { throw new Error('invalid OneNote section'); }
  }), /invalid OneNote section/);
  assert.equal(cleaned, true);
});

test('does not run the parser when the staging operation fails', async () => {
  let ran = false;
  await assert.rejects(() => inspectOneNoteFile({
    selectedPath: path.join(path.sep, 'imports', 'Bad.one'),
    stagingParent: path.join(path.sep, 'tmp'),
    helperPath: path.join(path.sep, 'app', 'helper'),
    prepareInput: async () => { throw new Error('symbolic links are not allowed'); },
    runHelper: async () => { ran = true; }
  }), /symbolic links/i);
  assert.equal(ran, false);
});

test('rejects invalid staged paths and invalid helper response envelopes and still cleans up', async () => {
  let cleaned = false;
  await assert.rejects(() => inspectOneNoteFile({
    selectedPath: path.join(path.sep, 'imports', 'Bad.one'),
    stagingParent: path.join(path.sep, 'tmp'),
    helperPath: path.join(path.sep, 'app', 'helper'),
    prepareInput: async () => ({
      format: 'other', rootPath: path.join(path.sep, 'tmp', 'stage'),
      relativeInputPath: 'Bad.one', fileCount: 1, totalBytes: 10,
      cleanup: async () => { cleaned = true; }
    }),
    runHelper: async () => ({ protocolVersion: 1, status: 'ok', result: {}, warnings: [] })
  }), /invalid staged OneNote input/);
  assert.equal(cleaned, true);
});

test('passes caller cancellation through staging and the helper and still cleans staged files', async () => {
  const controller = new AbortController();
  let stagedSignal = null;
  let helperSignal = null;
  let cleaned = false;
  const abortError = new Error('OneNote import helper was cancelled.');
  abortError.name = 'AbortError';
  await assert.rejects(() => inspectOneNoteFile({
    selectedPath: path.join(path.sep, 'imports', 'General.one'),
    stagingParent: path.join(path.sep, 'tmp'),
    helperPath: path.join(path.sep, 'app', 'helper'),
    signal: controller.signal,
    prepareInput: async (_selected, _parent, options) => {
      stagedSignal = options.signal;
      return {
        format: 'section',
        rootPath: path.join(path.sep, 'tmp', 'stage'),
        relativeInputPath: 'General.one',
        fileCount: 1,
        totalBytes: 10,
        cleanup: async () => { cleaned = true; }
      };
    },
    runHelper: async request => {
      helperSignal = request.signal;
      throw abortError;
    }
  }), error => error.name === 'AbortError');
  assert.equal(stagedSignal, controller.signal);
  assert.equal(helperSignal, controller.signal);
  assert.equal(cleaned, true);
});

test('requires absolute source, staging and executable paths before doing work', async () => {
  let staged = false;
  await assert.rejects(() => inspectOneNoteFile({
    selectedPath: 'relative/General.one',
    stagingParent: path.join(path.sep, 'tmp'),
    helperPath: path.join(path.sep, 'app', 'helper'),
    prepareInput: async () => { staged = true; }
  }), /absolute/i);
  assert.equal(staged, false);
});
