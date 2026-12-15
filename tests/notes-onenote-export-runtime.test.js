'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {
  MANIFEST_RELATIVE_PATH,
  OUTPUT_RELATIVE_PATH,
  createOneNoteExportStaging,
  validateOneNoteExportManifest
} = require('../src/notes-onenote-export-runtime');

const FIXTURE_PATH = path.join(__dirname, 'fixtures', 'onenote-export-manifest-v1.json');

async function withTempDirectory(callback) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-one-export-test-'));
  try {
    return await callback(root);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

function readFixture() {
  return JSON.parse(require('node:fs').readFileSync(FIXTURE_PATH, 'utf8'));
}

function withAttachment(manifest, bytes) {
  const attachmentId = '11111111-1111-4111-8111-111111111111';
  const exportId = '10000000-0000-4000-8000-000000000099';
  manifest.attachments.push({
    exportId,
    sourceId: attachmentId,
    pageSourceId: 'brightdesk-page-root',
    fileName: 'diagram.png',
    mimeType: 'image/png',
    sizeBytes: bytes.length,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    relativePath: 'assets/' + exportId + '.png'
  });
  manifest.sections[0].pages[0].attachmentIds.push(exportId);
  return manifest;
}


test('validates the staged export manifest through native protocol v2 and always cleans private staging', async () => {
  await withTempDirectory(async parent => {
    const manifest = readFixture();
    const result = await validateOneNoteExportManifest({
      helperPath: path.join(path.sep, 'test-bin', 'brightdesk-onenote-helper'),
      stagingParent: parent,
      manifest,
      readAttachmentBase64: async () => {
        throw new Error('No attachments should be read.');
      },
      runHelper: async request => {
        assert.equal(request.protocolVersion, 2);
        assert.equal(request.operation, 'validate-export-manifest');
        assert.equal(request.inputPath, MANIFEST_RELATIVE_PATH);
        const stagedText = await fs.readFile(
          path.join(request.stagingRoot, ...MANIFEST_RELATIVE_PATH.split('/')),
          'utf8'
        );
        assert.deepEqual(JSON.parse(stagedText), manifest);
        return {
          protocolVersion: 2,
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
          },
          warnings: []
        };
      }
    });

    assert.equal(result.validated, true);
    assert.equal(result.summary.pages, 2);
    assert.equal(result.summary.attachments, 0);
    assert.equal(result.manifestBytes > 0, true);
    assert.deepEqual(await fs.readdir(parent), []);
  });
});

test('rejects a native manifest-validation summary that differs from the staged data', async () => {
  await withTempDirectory(async parent => {
    await assert.rejects(
      validateOneNoteExportManifest({
        helperPath: path.join(path.sep, 'test-bin', 'brightdesk-onenote-helper'),
        stagingParent: parent,
        manifest: readFixture(),
        readAttachmentBase64: async () => '',
        runHelper: async () => ({
          protocolVersion: 2,
          status: 'ok',
          result: {
            kind: 'export-manifest-validation',
            schemaVersion: 1,
            notebookTitle: 'Wrong notebook',
            sectionGroups: 1,
            sections: 1,
            pages: 2,
            attachments: 0,
            warnings: 0
          },
          warnings: []
        })
      }),
      /does not match the staged manifest/i
    );
    assert.deepEqual(await fs.readdir(parent), []);
  });
});

test('creates a private helper workspace containing the bounded manifest and output directory', async () => {
  await withTempDirectory(async parent => {
    const staging = await createOneNoteExportStaging({
      stagingParent: parent,
      manifest: readFixture(),
      readAttachmentBase64: async () => {
        throw new Error('No attachments should be read.');
      }
    });

    try {
      assert.equal(staging.manifestPath, MANIFEST_RELATIVE_PATH);
      assert.equal(staging.outputPath, OUTPUT_RELATIVE_PATH);
      assert.equal(staging.attachmentCount, 0);

      const manifestPath = path.join(staging.stagingRoot, ...staging.manifestPath.split('/'));
      const outputPath = path.join(staging.stagingRoot, ...staging.outputPath.split('/'));
      const manifestText = await fs.readFile(manifestPath, 'utf8');
      const outputStat = await fs.stat(outputPath);
      assert.deepEqual(JSON.parse(manifestText).notebook.title, 'Research notebook');
      assert.equal(outputStat.isDirectory(), true);
    } finally {
      await staging.cleanup();
    }

    assert.deepEqual(await fs.readdir(parent), []);
  });
});

test('copies attachment bytes only after rechecking base64, length and SHA-256', async () => {
  await withTempDirectory(async parent => {
    const bytes = Buffer.from('trusted local image bytes');
    const staging = await createOneNoteExportStaging({
      stagingParent: parent,
      manifest: withAttachment(readFixture(), bytes),
      readAttachmentBase64: async request => {
        assert.equal(request.id, '11111111-1111-4111-8111-111111111111');
        assert.equal(request.fileName, 'diagram.png');
        assert.equal(request.sizeBytes, bytes.length);
        return bytes.toString('base64');
      }
    });

    try {
      const assetPath = path.join(
        staging.stagingRoot,
        '__brightdesk_export',
        'assets',
        '10000000-0000-4000-8000-000000000099.png'
      );
      assert.deepEqual(await fs.readFile(assetPath), bytes);
      assert.equal(staging.attachmentCount, 1);
      assert.equal(staging.attachmentBytes, bytes.length);
    } finally {
      await staging.cleanup();
    }
  });
});

test('removes the entire private staging folder when an attachment fails integrity validation', async () => {
  await withTempDirectory(async parent => {
    const bytes = Buffer.from('actual payload');
    const manifest = withAttachment(readFixture(), bytes);
    manifest.attachments[0].sha256 = 'a'.repeat(64);

    await assert.rejects(
      createOneNoteExportStaging({
        stagingParent: parent,
        manifest,
        readAttachmentBase64: async () => bytes.toString('base64')
      }),
      /failed its size or SHA-256 check/i
    );

    assert.deepEqual(await fs.readdir(parent), []);
  });
});

test('rejects traversal, unexpected asset names and non-canonical source paths before staging', async () => {
  await withTempDirectory(async parent => {
    const manifest = withAttachment(readFixture(), Buffer.from('x'));
    manifest.attachments[0].relativePath = '../../outside.png';

    await assert.rejects(
      createOneNoteExportStaging({
        stagingParent: parent,
        manifest,
        readAttachmentBase64: async () => Buffer.from('x').toString('base64')
      }),
      /does not match the supported bounded schema/i
    );
    assert.deepEqual(await fs.readdir(parent), []);
  });
});

test('honours an already-aborted export before creating any temporary data', async () => {
  await withTempDirectory(async parent => {
    const controller = new AbortController();
    controller.abort();

    await assert.rejects(
      createOneNoteExportStaging({
        stagingParent: parent,
        manifest: readFixture(),
        readAttachmentBase64: async () => '',
        signal: controller.signal
      }),
      error => error.name === 'AbortError'
    );
    assert.deepEqual(await fs.readdir(parent), []);
  });
});


function writerResponse(files, overrides = {}) {
  return {
    protocolVersion: 2,
    status: 'ok',
    result: {
      kind: 'notebook',
      writer: 'Brightdesk Notes',
      writerVersion: '0.1.0',
      sectionCount: 1,
      pageCount: 2,
      internalReadBack: 'passed',
      microsoftOneNoteAcceptance: 'not_verified',
      files,
      warnings: [],
      warningsTruncated: false,
      ...overrides
    }
  };
}

async function fakeWriter({ stagingRoot }) {
  const output = path.join(stagingRoot, '__brightdesk_export', 'output');
  const files = [
    { relativePath: 'Planning.one', bytes: Buffer.from('test-section-file') },
    { relativePath: 'Open Notebook.onetoc2', bytes: Buffer.from('test-notebook-index') }
  ];
  const manifest = [];
  for (const file of files) {
    await fs.writeFile(path.join(output, file.relativePath), file.bytes, { flag: 'wx' });
    manifest.push({
      relativePath: file.relativePath,
      sizeBytes: file.bytes.length,
      sha256: crypto.createHash('sha256').update(file.bytes).digest('hex')
    });
  }
  return writerResponse(manifest);
}

test('publishes verified OneNote section and notebook-index files into a new folder', async () => {
  const { writeOneNoteExportNotebook } = require('../src/notes-onenote-export-runtime');
  await withTempDirectory(async root => {
    const parent = path.join(root, 'exports');
    const staging = path.join(root, 'staging');
    await fs.mkdir(parent);
    await fs.mkdir(staging);
    const result = await writeOneNoteExportNotebook({
      helperPath: path.join(root, 'brightdesk-onenote-helper'),
      selectedParentDirectory: parent,
      stagingParent: staging,
      manifest: readFixture(),
      readAttachmentBase64: async () => '',
      runHelper: fakeWriter
    });

    assert.equal(result.folderName, 'Research notebook');
    assert.equal(result.summary.sections, 1);
    assert.equal(result.summary.pages, 2);
    assert.equal(result.summary.files, 2);
    assert.equal(result.summary.microsoftOneNoteAcceptance, 'not_verified');
    assert.deepEqual(
      (await fs.readdir(path.join(parent, result.folderName))).sort(),
      ['Open Notebook.onetoc2', 'Planning.one']
    );
    assert.deepEqual(await fs.readdir(staging), []);
  });
});

test('refuses an existing destination and preserves its contents', async () => {
  const { writeOneNoteExportNotebook } = require('../src/notes-onenote-export-runtime');
  await withTempDirectory(async root => {
    const parent = path.join(root, 'exports');
    const staging = path.join(root, 'staging');
    await fs.mkdir(parent);
    await fs.mkdir(staging);
    const target = path.join(parent, 'Research notebook');
    await fs.mkdir(target);
    await fs.writeFile(path.join(target, 'keep.txt'), 'original');

    await assert.rejects(
      writeOneNoteExportNotebook({
        helperPath: path.join(root, 'brightdesk-onenote-helper'),
        selectedParentDirectory: parent,
        stagingParent: staging,
        manifest: readFixture(),
        readAttachmentBase64: async () => '',
        runHelper: fakeWriter
      })
    );
    assert.equal(await fs.readFile(path.join(target, 'keep.txt'), 'utf8'), 'original');
    assert.deepEqual(await fs.readdir(staging), []);
  });
});

test('rolls back the destination folder when a writer output fails its SHA-256 check', async () => {
  const { writeOneNoteExportNotebook } = require('../src/notes-onenote-export-runtime');
  await withTempDirectory(async root => {
    const parent = path.join(root, 'exports');
    const staging = path.join(root, 'staging');
    await fs.mkdir(parent);
    await fs.mkdir(staging);
    const runHelper = async options => {
      const response = await fakeWriter(options);
      response.result.files[0].sha256 = 'a'.repeat(64);
      return response;
    };

    await assert.rejects(
      writeOneNoteExportNotebook({
        helperPath: path.join(root, 'brightdesk-onenote-helper'),
        selectedParentDirectory: parent,
        stagingParent: staging,
        manifest: readFixture(),
        readAttachmentBase64: async () => '',
        runHelper
      }),
      /SHA-256 integrity check/i
    );
    assert.deepEqual(await fs.readdir(parent), []);
    assert.deepEqual(await fs.readdir(staging), []);
  });
});

test('rejects a native result without a root notebook index before publishing', async () => {
  const { writeOneNoteExportNotebook } = require('../src/notes-onenote-export-runtime');
  await withTempDirectory(async root => {
    const parent = path.join(root, 'exports');
    const staging = path.join(root, 'staging');
    await fs.mkdir(parent);
    await fs.mkdir(staging);
    const runHelper = async options => {
      const response = await fakeWriter(options);
      response.result.files = response.result.files.filter(file => file.relativePath.endsWith('.one'));
      return response;
    };

    await assert.rejects(
      writeOneNoteExportNotebook({
        helperPath: path.join(root, 'brightdesk-onenote-helper'),
        selectedParentDirectory: parent,
        stagingParent: staging,
        manifest: readFixture(),
        readAttachmentBase64: async () => '',
        runHelper
      }),
      /did not return a complete, internally validated notebook/i
    );
    assert.deepEqual(await fs.readdir(parent), []);
    assert.deepEqual(await fs.readdir(staging), []);
  });
});
