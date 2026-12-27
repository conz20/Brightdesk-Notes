'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const {
  PROTOCOL_VERSION,
  EXPORT_PROTOCOL_VERSION,
  EXPORT_MANIFEST_RELATIVE_PATH,
  resolveOneNoteHelperPath,
  validateOneNoteHelperRequest,
  validateHelperResponse,
  runOneNoteHelper
} = require('../src/notes-onenote-helper');

const validResponse = () => ({
  protocolVersion: PROTOCOL_VERSION,
  status: 'ok',
  result: {
    kind: 'section',
    title: 'My section',
    entries: [{
      kind: 'section',
      id: 'section-1',
      title: 'My section',
      pages: [{
        id: 'page-1',
        title: 'Welcome',
        level: 0,
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-02T11:00:00Z',
        author: null,
        blocks: [{
          kind: 'paragraph',
          text: 'Hello',
          alignment: 'left',
          runs: [{
            start: 0,
            end: 5,
            bold: false,
            italic: false,
            underline: false,
            strikethrough: false,
            superscript: false,
            subscript: false,
            link: null
          }],
          tags: []
        }]
      }]
    }],
    attachments: []
  },
  warnings: []
});

async function withStagedSection(callback) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-helper-test-'));
  const file = path.join(root, 'Section.one');
  await fs.writeFile(file, 'one-data');
  try { await callback(root, file); }
  finally { await fs.rm(root, { recursive: true, force: true }); }
}

function createFakeSpawn(options = {}) {
  const capture = { executable: null, args: null, spawnOptions: null, request: null, killed: false };
  const spawnProcess = (executable, args, spawnOptions) => {
    capture.executable = executable;
    capture.args = args;
    capture.spawnOptions = spawnOptions;
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    child.kill = signal => {
      capture.killed = true;
      queueMicrotask(() => child.emit('close', null, signal || 'SIGKILL'));
      return true;
    };
    child.stdin.on('data', chunk => { capture.request = (capture.request || '') + chunk.toString('utf8'); });
    child.stdin.on('finish', () => {
      const finish = () => {
        if (options.stdout !== undefined) child.stdout.end(options.stdout);
        else child.stdout.end(JSON.stringify(typeof options.response === 'function'
          ? options.response(JSON.parse(capture.request))
          : (options.response || validResponse())));
        if (options.stderr !== undefined) child.stderr.end(options.stderr);
        else child.stderr.end('');
        child.emit('close', options.code === undefined ? 0 : options.code, options.signal || null);
      };
      if (options.neverFinish) {
        if (options.stdout !== undefined) child.stdout.write(options.stdout);
        if (options.stderr !== undefined) child.stderr.write(options.stderr);
        return;
      }
      if (options.delayMs) setTimeout(finish, options.delayMs);
      else queueMicrotask(finish);
    });
    return child;
  };
  return { spawnProcess, capture };
}

async function withStagedManifest(callback) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-export-helper-test-'));
  const folder = path.join(root, '__brightdesk_export');
  await fs.mkdir(folder);
  await fs.writeFile(path.join(folder, 'request.json'), '{"schemaVersion":1}');
  try { await callback(root); }
  finally { await fs.rm(root, { recursive: true, force: true }); }
}

function validExportValidationResponse() {
  return {
    protocolVersion: EXPORT_PROTOCOL_VERSION,
    status: 'ok',
    result: {
      kind: 'export-manifest-validation',
      schemaVersion: 1,
      notebookTitle: 'Research notebook',
      sectionGroups: 1,
      sections: 1,
      pages: 2,
      attachments: 0,
      warnings: 0
    }
  };
}


test('validates the protocol-v2 export manifest at its fixed private path', async () => {
  await withStagedManifest(async root => {
    const request = await validateOneNoteHelperRequest({
      protocolVersion: 2,
      operation: 'validate-export-manifest',
      stagingRoot: root,
      inputPath: EXPORT_MANIFEST_RELATIVE_PATH
    });
    assert.deepEqual(request, {
      protocolVersion: 2,
      operation: 'validate-export-manifest',
      manifestPath: EXPORT_MANIFEST_RELATIVE_PATH
    });
    await assert.rejects(
      validateOneNoteHelperRequest({
        protocolVersion: 2,
        operation: 'validate-export-manifest',
        stagingRoot: root,
        inputPath: '../outside.json'
      }),
      /fixed private staging path/
    );
  });
});

test('runs protocol-v2 manifest validation without treating it as an import or reading attachment output', async () => {
  await withStagedManifest(async root => {
    const fake = createFakeSpawn({
      response: request => {
        assert.deepEqual(request, {
          protocolVersion: 2,
          operation: 'validate-export-manifest',
          manifestPath: EXPORT_MANIFEST_RELATIVE_PATH
        });
        return validExportValidationResponse();
      }
    });
    const result = await runOneNoteHelper({
      helperPath: path.join(root, 'brightdesk-onenote-helper'),
      protocolVersion: 2,
      operation: 'validate-export-manifest',
      stagingRoot: root,
      inputPath: EXPORT_MANIFEST_RELATIVE_PATH,
      spawnProcess: fake.spawnProcess
    });
    assert.equal(result.protocolVersion, 2);
    assert.equal(result.result.kind, 'export-manifest-validation');
    assert.equal(result.result.pages, 2);
    assert.equal(fake.capture.request.includes(root), false);
  });
});

test('validates the bounded protocol-v2 export manifest response summary', () => {
  const response = validateHelperResponse(validExportValidationResponse(), 'export-manifest-validation', 2);
  assert.equal(response.protocolVersion, 2);
  assert.equal(response.result.notebookTitle, 'Research notebook');
  assert.equal(response.result.sections, 1);
  const invalid = validExportValidationResponse();
  invalid.result.pages = -1;
  assert.throws(
    () => validateHelperResponse(invalid, 'export-manifest-validation', 2),
    /invalid export-manifest validation summary/
  );
});

test('validates a .one section request and a relative path below the staged root', async () => {
  await withStagedSection(async (root, file) => {
    const request = await validateOneNoteHelperRequest({
      operation: 'inspect-section',
      stagingRoot: root,
      inputPath: 'Section.one'
    });
    assert.equal(request.protocolVersion, 1);
    assert.equal(request.operation, 'inspect-section');
    assert.equal(request.inputPath, 'Section.one');
    assert.equal(path.resolve(root, request.inputPath), file);
  });
});

test('validates a .onetoc2 notebook request', async () => {
  await withStagedSection(async root => {
    await fs.writeFile(path.join(root, 'Notebook.onetoc2'), 'toc');
    const request = await validateOneNoteHelperRequest({
      operation: 'inspect-notebook',
      stagingRoot: root,
      inputPath: 'Notebook.onetoc2'
    });
    assert.equal(request.operation, 'inspect-notebook');
    assert.equal(request.inputPath, 'Notebook.onetoc2');
  });
});

test('validates a .onepkg package as a local OneNote notebook request', async () => {
  await withStagedSection(async root => {
    await fs.writeFile(path.join(root, 'Notebook.onepkg'), 'cab-data');
    const request = await validateOneNoteHelperRequest({
      operation: 'inspect-notebook',
      stagingRoot: root,
      inputPath: 'Notebook.onepkg'
    });
    assert.equal(request.operation, 'inspect-notebook');
    assert.equal(request.inputPath, 'Notebook.onepkg');
  });
});

test('rejects absolute paths, traversal, alternate separators and path fragments', async () => {
  await withStagedSection(async root => {
    const invalid = [
      '/etc/passwd',
      '../outside.one',
      'nested/../../outside.one',
      'C:/outside.one',
      'nested\\Section.one',
      './Section.one',
      'nested//Section.one'
    ];
    for (const inputPath of invalid) {
      await assert.rejects(
        validateOneNoteHelperRequest({ operation: 'inspect-section', stagingRoot: root, inputPath }),
        /relative path|path component|inside the staging root/i,
        inputPath
      );
    }
  });
});

test('rejects operation and extension mismatches', async () => {
  await withStagedSection(async root => {
    await assert.rejects(
      validateOneNoteHelperRequest({ operation: 'inspect-notebook', stagingRoot: root, inputPath: 'Section.one' }),
      /must point to a \.onetoc2 file/i
    );
    await assert.rejects(
      validateOneNoteHelperRequest({ operation: 'parse-everything', stagingRoot: root, inputPath: 'Section.one' }),
      /unsupported OneNote helper operation/i
    );
  });
});

test('rejects symbolic links even when they resolve inside the staging root', { skip: process.platform === 'win32' }, async () => {
  await withStagedSection(async root => {
    await fs.symlink(path.join(root, 'Section.one'), path.join(root, 'Link.one'));
    await assert.rejects(
      validateOneNoteHelperRequest({ operation: 'inspect-section', stagingRoot: root, inputPath: 'Link.one' }),
      /symbolic links are not allowed/i
    );
  });
});

test('rejects a symbolic-link parent directory within the staging root', { skip: process.platform === 'win32' }, async () => {
  await withStagedSection(async root => {
    const realDirectory = path.join(root, 'Real');
    const linkDirectory = path.join(root, 'Linked');
    await fs.mkdir(realDirectory);
    await fs.writeFile(path.join(realDirectory, 'Section.one'), 'section');
    await fs.symlink(realDirectory, linkDirectory);
    await assert.rejects(
      validateOneNoteHelperRequest({
        operation: 'inspect-section',
        stagingRoot: root,
        inputPath: 'Linked/Section.one'
      }),
      /symbolic links are not allowed/i
    );
  });
});

test('launches the helper without a shell and sends only a versioned relative-path request', async () => {
  await withStagedSection(async root => {
    const fake = createFakeSpawn({ response: request => ({ ...validResponse(), requestEcho: request }) });
    const result = await runOneNoteHelper({
      helperPath: path.join(root, 'brightdesk-onenote-helper'),
      operation: 'inspect-section',
      stagingRoot: root,
      inputPath: 'Section.one',
      spawnProcess: fake.spawnProcess
    });
    assert.equal(fake.capture.executable, path.join(root, 'brightdesk-onenote-helper'));
    assert.deepEqual(fake.capture.args, []);
    const realRoot = await fs.realpath(root);
    assert.equal(fake.capture.spawnOptions.shell, false);
    assert.equal(fake.capture.spawnOptions.cwd, realRoot);
    assert.equal(fake.capture.spawnOptions.windowsHide, true);
    assert.equal(fake.capture.request.includes(root), false);
    assert.equal(fake.capture.request.includes(realRoot), false);
    assert.equal(result.result.kind, 'section');
    assert.deepEqual(result.result.attachments, []);
    assert.deepEqual(result.result.entries.map(entry => entry.title), ['My section']);
    assert.deepEqual(result.result.entries[0].pages.map(page => page.title), ['Welcome']);
    assert.equal('requestEcho' in result, false, 'unknown helper fields must not be passed on');
  });
});

test('rejects non-absolute helper executable paths', async () => {
  await withStagedSection(async root => {
    await assert.rejects(
      runOneNoteHelper({
        helperPath: 'brightdesk-onenote-helper',
        operation: 'inspect-section',
        stagingRoot: root,
        inputPath: 'Section.one',
        spawnProcess: createFakeSpawn().spawnProcess
      }),
      /absolute OneNote helper path/i
    );
  });
});

test('rejects malformed JSON output', async () => {
  await withStagedSection(async root => {
    const fake = createFakeSpawn({ stdout: 'not json' });
    await assert.rejects(
      runOneNoteHelper({
        helperPath: path.join(root, 'helper'),
        operation: 'inspect-section',
        stagingRoot: root,
        inputPath: 'Section.one',
        spawnProcess: fake.spawnProcess
      }),
      /invalid JSON/i
    );
  });
});

test('validates and returns the bounded nested page result', () => {
  const response = validateHelperResponse(validResponse(), 'section');
  assert.equal(response.result.entries[0].pages[0].blocks[0].text, 'Hello');
  assert.equal(response.result.entries[0].pages[0].blocks[0].runs[0].end, 5);
});

test('preserves valid HTTP, HTTPS and mailto links in rich-text runs', () => {
  for (const link of [
    'https://example.com/notes',
    'http://example.com/notes',
    'mailto:notes@example.com'
  ]) {
    const response = validResponse();
    response.result.entries[0].pages[0].blocks[0].runs[0].link = link;
    assert.equal(
      validateHelperResponse(response, 'section').result.entries[0].pages[0].blocks[0].runs[0].link,
      link
    );
  }
});

test('removes unsafe schemes and credential-bearing links from rich-text runs', () => {
  for (const link of [
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'https://user:password@example.com/private'
  ]) {
    const response = validResponse();
    response.result.entries[0].pages[0].blocks[0].runs[0].link = link;
    assert.equal(
      validateHelperResponse(response, 'section').result.entries[0].pages[0].blocks[0].runs[0].link,
      null
    );
  }
});

test('removes control-character links from rich-text runs', () => {
  const response = validResponse();
  response.result.entries[0].pages[0].blocks[0].runs[0].link = 'https://example.com/\nunsafe';
  assert.equal(
    validateHelperResponse(response, 'section').result.entries[0].pages[0].blocks[0].runs[0].link,
    null
  );
});

test('preserves paragraph tabs and line breaks while neutralising other control characters', () => {
  const response = validResponse();
  response.result.entries[0].pages[0].blocks[0].text = 'First line\nSecond\tcolumn\u0000end';
  const validated = validateHelperResponse(response, 'section');
  assert.equal(
    validated.result.entries[0].pages[0].blocks[0].text,
    'First line\nSecond\tcolumn end'
  );
});

test('rejects invalid rich-text offsets and style metadata', () => {
  const response = validResponse();
  response.result.entries[0].pages[0].blocks[0].runs[0].end = 500;
  assert.throws(() => validateHelperResponse(response, 'section'), /invalid rich-text run/i);
});

test('rejects incomplete attachment records', () => {
  const response = validResponse();
  response.result.attachments = [{ id: 'attachment-1' }];
  assert.throws(() => validateHelperResponse(response, 'section'), /invalid attachment metadata or path/i);
});

test('rejects oversized table dimensions and invalid cells', () => {
  const response = validResponse();
  response.result.entries[0].pages[0].blocks = [{
    kind: 'table',
    rows: [Array(1001).fill('x')]
  }];
  assert.throws(() => validateHelperResponse(response, 'section'), /invalid table row/i);
});

test('rejects a section-group tree beyond the supported depth', () => {
  const response = validResponse();
  let entry = { kind: 'section', id: 'section-1', title: 'Section', pages: [] };
  for (let depth = 0; depth < 33; depth += 1) {
    entry = { kind: 'sectionGroup', id: 'group-' + depth, title: 'Group', entries: [entry] };
  }
  response.result.kind = 'notebook';
  response.result.entries = [entry];
  assert.throws(() => validateHelperResponse(response, 'notebook'), /invalid section group/i);
});

test('rejects unsupported page block kinds and malformed timestamps', () => {
  const unsupported = validResponse();
  unsupported.result.entries[0].pages[0].blocks = [{ kind: 'html', source: '<script>' }];
  assert.throws(() => validateHelperResponse(unsupported, 'section'), /unsupported content block type/i);

  const malformedTime = validResponse();
  malformedTime.result.entries[0].pages[0].createdAt = 'not-a-date';
  assert.throws(() => validateHelperResponse(malformedTime, 'section'), /page-created timestamp/i);
});

test('rejects responses with a mismatched protocol version', async () => {
  await withStagedSection(async root => {
    const fake = createFakeSpawn({ response: { ...validResponse(), protocolVersion: 99 } });
    await assert.rejects(
      runOneNoteHelper({
        helperPath: path.join(root, 'helper'),
        operation: 'inspect-section',
        stagingRoot: root,
        inputPath: 'Section.one',
        spawnProcess: fake.spawnProcess
      }),
      /protocol version/i
    );
  });
});

test('rejects a result kind that does not match the selected operation', async () => {
  await withStagedSection(async root => {
    const fake = createFakeSpawn({ response: { ...validResponse(), result: { ...validResponse().result, kind: 'notebook' } } });
    await assert.rejects(
      runOneNoteHelper({
        helperPath: path.join(root, 'helper'),
        operation: 'inspect-section',
        stagingRoot: root,
        inputPath: 'Section.one',
        spawnProcess: fake.spawnProcess
      }),
      /result type that does not match/i
    );
  });
});

test('rejects invalid warning metadata from the helper', async () => {
  await withStagedSection(async root => {
    const fake = createFakeSpawn({ response: { ...validResponse(), warnings: [{ message: 'ok' }, { message: 5 }] } });
    await assert.rejects(
      runOneNoteHelper({
        helperPath: path.join(root, 'helper'),
        operation: 'inspect-section',
        stagingRoot: root,
        inputPath: 'Section.one',
        spawnProcess: fake.spawnProcess
      }),
      /invalid warning/i
    );
  });
});

test('surfaces bounded helper error responses', async () => {
  await withStagedSection(async root => {
    const fake = createFakeSpawn({ response: {
      protocolVersion: 1,
      status: 'error',
      error: { code: 'invalid_one_file', message: 'This file is not a valid OneNote section.' }
    } });
    await assert.rejects(
      runOneNoteHelper({
        helperPath: path.join(root, 'helper'),
        operation: 'inspect-section',
        stagingRoot: root,
        inputPath: 'Section.one',
        spawnProcess: fake.spawnProcess
      }),
      error => error.code === 'invalid_one_file' && /not a valid OneNote/.test(error.message)
    );
  });
});

test('preserves structured parser error details when the helper exits non-zero', async () => {
  await withStagedSection(async root => {
    const fake = createFakeSpawn({
      code: 2,
      response: {
        protocolVersion: 1,
        status: 'error',
        error: { code: 'invalid_one_file', message: 'The OneNote section could not be parsed.' }
      }
    });
    await assert.rejects(
      runOneNoteHelper({
        helperPath: path.join(root, 'helper'),
        operation: 'inspect-section',
        stagingRoot: root,
        inputPath: 'Section.one',
        spawnProcess: fake.spawnProcess
      }),
      error => error.code === 'invalid_one_file' && /could not be parsed/i.test(error.message)
    );
  });
});

test('rejects non-zero helper exit codes even when stdout contains a response', async () => {
  await withStagedSection(async root => {
    const fake = createFakeSpawn({ code: 2 });
    await assert.rejects(
      runOneNoteHelper({
        helperPath: path.join(root, 'helper'),
        operation: 'inspect-section',
        stagingRoot: root,
        inputPath: 'Section.one',
        spawnProcess: fake.spawnProcess
      }),
      /exited with code 2/i
    );
  });
});

test('enforces the stdout byte limit and terminates the helper', async () => {
  await withStagedSection(async root => {
    const fake = createFakeSpawn({ stdout: 'x'.repeat(5000), neverFinish: true });
    await assert.rejects(
      runOneNoteHelper({
        helperPath: path.join(root, 'helper'),
        operation: 'inspect-section',
        stagingRoot: root,
        inputPath: 'Section.one',
        maxStdoutBytes: 100,
        spawnProcess: fake.spawnProcess
      }),
      /stdout size limit/i
    );
    assert.equal(fake.capture.killed, true);
  });
});

test('enforces the helper timeout', async () => {
  await withStagedSection(async root => {
    const fake = createFakeSpawn({ neverFinish: true });
    await assert.rejects(
      runOneNoteHelper({
        helperPath: path.join(root, 'helper'),
        operation: 'inspect-section',
        stagingRoot: root,
        inputPath: 'Section.one',
        timeoutMs: 20,
        spawnProcess: fake.spawnProcess
      }),
      /timed out/i
    );
    assert.equal(fake.capture.killed, true);
  });
});

test('supports caller cancellation', async () => {
  await withStagedSection(async root => {
    const controller = new AbortController();
    const fake = createFakeSpawn({ neverFinish: true });
    const promise = runOneNoteHelper({
      helperPath: path.join(root, 'helper'),
      operation: 'inspect-section',
      stagingRoot: root,
      inputPath: 'Section.one',
      signal: controller.signal,
      spawnProcess: fake.spawnProcess
    });
    for (let attempt = 0; attempt < 20 && !fake.capture.executable; attempt += 1) {
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    assert.ok(fake.capture.executable, 'helper process should start before cancellation');
    controller.abort();
    await assert.rejects(promise, error => error.name === 'AbortError' && /cancelled/i.test(error.message));
    assert.equal(fake.capture.killed, true);
  });
});

test('enforces the stderr diagnostic limit and terminates the helper', async () => {
  await withStagedSection(async root => {
    const fake = createFakeSpawn({ stderr: 'x'.repeat(5000), neverFinish: true });
    await assert.rejects(
      runOneNoteHelper({
        helperPath: path.join(root, 'helper'),
        operation: 'inspect-section',
        stagingRoot: root,
        inputPath: 'Section.one',
        maxStderrBytes: 100,
        spawnProcess: fake.spawnProcess
      }),
      /stderr size limit/i
    );
    assert.equal(fake.capture.killed, true);
  });
});

test('resolves packaged and development helper paths for all desktop platforms', () => {
  for (const platform of ['win32', 'darwin', 'linux']) {
    const packaged = resolveOneNoteHelperPath({
      isPackaged: true,
      resourcesPath: '/opt/brightdesk/resources',
      platform
    });
    const development = resolveOneNoteHelperPath({
      isPackaged: false,
      appPath: '/work/Brightdesk-Notes',
      platform
    });
    assert.equal(path.basename(packaged), platform === 'win32' ? 'brightdesk-onenote-helper.exe' : 'brightdesk-onenote-helper');
    assert.equal(development.includes(path.join('vendor-onenote', 'target', 'release')), true);
  }
});

test('rejects unknown operating systems and non-absolute helper base paths', () => {
  assert.throws(() => resolveOneNoteHelperPath({ isPackaged: true, resourcesPath: '/resources', platform: 'aix' }), /not supported/i);
  assert.throws(() => resolveOneNoteHelperPath({ isPackaged: false, appPath: 'relative/path', platform: 'linux' }), /absolute OneNote helper base path/i);
});


const validImageAttachment = () => {
  const id = '12345678-1234-4234-8234-123456789012';
  return {
    id,
    relativePath: '__brightdesk_output/' + id + '.png',
    kind: 'image',
    fileName: 'onenote-image-1.png',
    displayName: 'Diagram.png',
    extension: 'png',
    sizeBytes: 8
  };
};

test('validates typed OneNote image references and bounded attachment metadata', () => {
  const response = validResponse();
  const attachment = validImageAttachment();
  response.result.attachments = [attachment];
  response.result.entries[0].pages[0].blocks = [{
    kind: 'image',
    attachmentId: attachment.id,
    altText: 'Diagram'
  }];

  const validated = validateHelperResponse(response, 'section');
  assert.equal(validated.result.attachments.length, 1);
  assert.equal(validated.result.attachments[0].relativePath, attachment.relativePath);
  assert.equal(validated.result.entries[0].pages[0].blocks[0].attachmentId, attachment.id);
});

test('rejects OneNote attachment paths that escape the private output directory', () => {
  for (const relativePath of [
    '../outside.png',
    '__brightdesk_output/../../outside.png',
    '/tmp/escape.png',
    '__brightdesk_output\\\\escape.png',
    '__brightdesk_output/12345678-1234-4234-8234-123456789012.jpg'
  ]) {
    const response = validResponse();
    const attachment = { ...validImageAttachment(), relativePath };
    response.result.attachments = [attachment];
    response.result.entries[0].pages[0].blocks = [{
      kind: 'image', attachmentId: attachment.id, altText: ''
    }];
    assert.throws(() => validateHelperResponse(response, 'section'), /attachment path|attachment metadata/i);
  }
});

test('rejects oversized, unsupported and unreferenced OneNote attachment payloads', () => {
  const oversized = validResponse();
  oversized.result.attachments = [{ ...validImageAttachment(), sizeBytes: 10 * 1024 * 1024 + 1 }];
  oversized.result.entries[0].pages[0].blocks = [{ kind: 'image', attachmentId: validImageAttachment().id, altText: '' }];
  assert.throws(() => validateHelperResponse(oversized, 'section'), /attachment size/i);

  const unsupported = validResponse();
  unsupported.result.attachments = [{ ...validImageAttachment(), extension: 'exe', fileName: 'payload.exe', relativePath: '__brightdesk_output/12345678-1234-4234-8234-123456789012.exe' }];
  unsupported.result.entries[0].pages[0].blocks = [{ kind: 'image', attachmentId: validImageAttachment().id, altText: '' }];
  assert.throws(() => validateHelperResponse(unsupported, 'section'), /image attachment|extension/i);

  const unreferenced = validResponse();
  unreferenced.result.attachments = [validImageAttachment()];
  assert.throws(() => validateHelperResponse(unreferenced, 'section'), /not referenced/i);
});

test('reads helper-extracted image bytes only from the private output folder', async () => {
  await withStagedSection(async root => {
    const outputDirectory = path.join(root, '__brightdesk_output');
    await fs.mkdir(outputDirectory);
    const attachment = validImageAttachment();
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    await fs.writeFile(path.join(outputDirectory, attachment.id + '.png'), png);
    const response = validResponse();
    response.result.attachments = [attachment];
    response.result.entries[0].pages[0].blocks = [{
      kind: 'image', attachmentId: attachment.id, altText: 'Diagram'
    }];
    const fake = createFakeSpawn({ response });
    const result = await runOneNoteHelper({
      helperPath: path.join(root, 'brightdesk-onenote-helper'),
      operation: 'inspect-section',
      stagingRoot: root,
      inputPath: 'Section.one',
      spawnProcess: fake.spawnProcess
    });
    assert.deepEqual(Buffer.from(result.result.attachments[0].data), png);
    assert.equal(result.result.attachments[0].sha256, require('node:crypto').createHash('sha256').update(png).digest('hex'));
    assert.equal('relativePath' in result.result.attachments[0], false);
  });
});

test('rejects helper attachments missing from staging and attachments with invalid image signatures', async () => {
  await withStagedSection(async root => {
    const attachment = validImageAttachment();
    const response = validResponse();
    response.result.attachments = [attachment];
    response.result.entries[0].pages[0].blocks = [{ kind: 'image', attachmentId: attachment.id, altText: '' }];
    const missing = createFakeSpawn({ response });
    await assert.rejects(() => runOneNoteHelper({
      helperPath: path.join(root, 'helper'), operation: 'inspect-section', stagingRoot: root,
      inputPath: 'Section.one', spawnProcess: missing.spawnProcess
    }), /attachment file.*not found|attachment output/i);

    const outputDirectory = path.join(root, '__brightdesk_output');
    await fs.mkdir(outputDirectory);
    await fs.writeFile(path.join(outputDirectory, attachment.id + '.png'), Buffer.from('not PNG!'));
    const invalid = createFakeSpawn({ response });
    await assert.rejects(() => runOneNoteHelper({
      helperPath: path.join(root, 'helper'), operation: 'inspect-section', stagingRoot: root,
      inputPath: 'Section.one', spawnProcess: invalid.spawnProcess
    }), /image signature/i);
  });
});


test('validates bounded OneNote ink strokes and preserves their editable paths', () => {
  const response = validResponse();
  response.result.entries[0].pages[0].blocks = [{
    kind: 'ink',
    strokes: [
      { color: '#123456', width: 2.5, points: [[10, 20], [30, 40]] },
      { color: '#ABCDEF', width: 4, points: [[50, 60], [70, 80], [90, 100]] }
    ]
  }];
  const result = validateHelperResponse(response, 'section');
  assert.equal(result.result.entries[0].pages[0].blocks[0].strokes.length, 2);
  assert.equal(result.result.entries[0].pages[0].blocks[0].strokes[0].color, '#123456');
  assert.equal(result.result.entries[0].pages[0].blocks[0].strokes[1].color, '#abcdef');
  assert.deepEqual(result.result.entries[0].pages[0].blocks[0].strokes[1].points, [[50, 60], [70, 80], [90, 100]]);
});

test('rejects malformed OneNote ink coordinates and unsupported stroke metadata', () => {
  const malformedCoordinates = validResponse();
  malformedCoordinates.result.entries[0].pages[0].blocks = [{
    kind: 'ink', strokes: [{ color: '#123456', width: 2, points: [[0, 0], [Infinity, 1]] }]
  }];
  assert.throws(() => validateHelperResponse(malformedCoordinates, 'section'), /invalid ink coordinates/i);

  const invalidColor = validResponse();
  invalidColor.result.entries[0].pages[0].blocks = [{
    kind: 'ink', strokes: [{ color: 'red', width: 2, points: [[0, 0], [1, 1]] }]
  }];
  assert.throws(() => validateHelperResponse(invalidColor, 'section'), /invalid ink stroke metadata/i);
});

test('enforces per-page OneNote ink stroke, point and total point budgets', () => {
  const tooManyStrokes = validResponse();
  tooManyStrokes.result.entries[0].pages[0].blocks = [{
    kind: 'ink',
    strokes: Array.from({ length: 501 }, () => ({
      color: '#123456', width: 2, points: [[0, 0], [1, 1]]
    }))
  }];
  assert.throws(() => validateHelperResponse(tooManyStrokes, 'section'), /ink stroke collection/i);

  const tooManyPointsPerStroke = validResponse();
  tooManyPointsPerStroke.result.entries[0].pages[0].blocks = [{
    kind: 'ink',
    strokes: [{
      color: '#123456', width: 2,
      points: Array.from({ length: 5001 }, () => [0.5, 0.5])
    }]
  }];
  assert.throws(() => validateHelperResponse(tooManyPointsPerStroke, 'section'), /invalid ink stroke metadata/i);

  const tooManyTotalPoints = validResponse();
  tooManyTotalPoints.result.entries[0].pages[0].blocks = [{
    kind: 'ink',
    strokes: Array.from({ length: 21 }, () => ({
      color: '#123456', width: 2,
      points: Array.from({ length: 5000 }, () => [0.5, 0.5])
    }))
  }];
  assert.throws(() => validateHelperResponse(tooManyTotalPoints, 'section'), /too many ink points/i);
});


function validNotebookExportResponse() {
  return {
    protocolVersion: EXPORT_PROTOCOL_VERSION,
    status: 'ok',
    result: {
      kind: 'notebook',
      writer: 'Brightdesk Notes',
      writerVersion: '0.1.0',
      sectionCount: 1,
      pageCount: 2,
      internalReadBack: 'passed',
      microsoftOneNoteAcceptance: 'not_verified',
      files: [
        { relativePath: 'General.one', sizeBytes: 8, sha256: 'a'.repeat(64) },
        { relativePath: 'Open Notebook.onetoc2', sizeBytes: 8, sha256: 'b'.repeat(64) }
      ],
      warnings: [],
      warningsTruncated: false
    }
  };
}

test('accepts and runs the protocol-v2 OneNote notebook export request', async () => {
  await withStagedManifest(async root => {
    const request = await validateOneNoteHelperRequest({
      protocolVersion: 2,
      operation: 'export-notebook',
      stagingRoot: root,
      inputPath: EXPORT_MANIFEST_RELATIVE_PATH
    });
    assert.deepEqual(request, {
      protocolVersion: 2,
      operation: 'export-notebook',
      manifestPath: EXPORT_MANIFEST_RELATIVE_PATH
    });

    const fake = createFakeSpawn({
      response: value => {
        assert.deepEqual(value, request);
        return validNotebookExportResponse();
      }
    });
    const result = await runOneNoteHelper({
      helperPath: path.join(root, 'brightdesk-onenote-helper'),
      protocolVersion: 2,
      operation: 'export-notebook',
      stagingRoot: root,
      inputPath: EXPORT_MANIFEST_RELATIVE_PATH,
      spawnProcess: fake.spawnProcess
    });
    assert.equal(result.result.kind, 'notebook');
    assert.equal(result.result.files.length, 2);
    assert.equal(result.result.microsoftOneNoteAcceptance, 'not_verified');
    assert.equal(fake.capture.request.includes(root), false);
  });
});

test('rejects unsafe, duplicate or incomplete OneNote writer output manifests', () => {
  const unsafe = validNotebookExportResponse();
  unsafe.result.files[0].relativePath = '../outside.one';
  assert.throws(() => validateHelperResponse(unsafe, 'notebook', 2), /unsafe or duplicate output path/i);

  const duplicate = validNotebookExportResponse();
  duplicate.result.files[1].relativePath = 'general.ONE';
  assert.throws(() => validateHelperResponse(duplicate, 'notebook', 2), /unsafe or duplicate output path/i);

  const missingIndex = validNotebookExportResponse();
  missingIndex.result.files[1].relativePath = 'Second.one';
  assert.throws(() => validateHelperResponse(missingIndex, 'notebook', 2), /both section files and a root notebook index/i);

  for (const path of ['General\\\\Section.one', 'CON.one', 'nested/NUL.one']) {
    const invalidPath = validNotebookExportResponse();
    invalidPath.result.files[0].relativePath = path;
    assert.throws(
      () => validateHelperResponse(invalidPath, 'notebook', 2),
      /unsafe or duplicate output path/i,
      path
    );
  }
});

test('a missing OneNote helper gives a clear OneNote error instead of crashing', async () => {
  await withStagedSection(async root => {
    const missingHelper = path.join(root, 'not-installed', 'brightdesk-onenote-helper');
    await assert.rejects(
      runOneNoteHelper({
        helperPath: missingHelper,
        operation: 'inspect-section',
        stagingRoot: root,
        inputPath: 'Section.one'
      }),
      error => error instanceof Error && /^The OneNote helper failed: /.test(error.message)
    );
    assert.equal(await fs.readFile(path.join(root, 'Section.one'), 'utf8'), 'one-data');
  });
});
