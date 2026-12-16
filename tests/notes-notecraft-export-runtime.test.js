'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { writeNoteCraftExport, validateExportPlan } = require('../vendor/notecraft/notes-notecraft-export-runtime');

const attachmentBytes = Buffer.from('PDF');

function createPlan() {
  return {
    formatProfile: { id: 'notecraft-folder-v0', version: 0, status: 'unstable' },
    rootFolderName: 'my-notebook',
    directories: [
      'my-notebook',
      'my-notebook/General',
      'my-notebook/General/meeting-notes',
      'my-notebook/General/meeting-notes/assets'
    ],
    files: [
      {
        kind: 'metadata',
        path: 'my-notebook/_node.toml',
        content: 'kind = "notebook"\ntitle = "My notebook"\nid = "11111111111111111111"\norder = 10\n'
      },
      {
        kind: 'metadata',
        path: 'my-notebook/General/_node.toml',
        content: 'kind = "section"\ntitle = "General"\nid = "22222222222222222222"\norder = 10\n'
      },
      {
        kind: 'page',
        path: 'my-notebook/General/meeting-notes/index.html',
        content: '<!doctype html>\n<html><head><meta charset="utf-8"><title>Meeting</title></head><body><p>Safe note.</p></body></html>\n'
      }
    ],
    attachments: [{
      attachmentId: '11111111-1111-4111-8111-111111111111',
      originalFileName: 'agenda.pdf',
      fileName: 'agenda.pdf',
      relativePath: 'my-notebook/General/meeting-notes/assets/agenda.pdf',
      sizeBytes: attachmentBytes.length,
      sha256: crypto.createHash('sha256').update(attachmentBytes).digest('hex'),
      pageId: 'brightdesk-page'
    }],
    summary: { sections: 1, pages: 1, attachments: 1 },
    warnings: []
  };
}

async function withTempDirectory(callback) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-notecraft-export-'));
  try {
    return await callback(root);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

test('writes a staged NoteCraft folder and verifies local attachment bytes', async () => {
  await withTempDirectory(async parent => {
    const plan = createPlan();
    const result = await writeNoteCraftExport({
      selectedParentDirectory: parent,
      plan,
      readAttachmentBase64: async metadata => {
        assert.equal(metadata.id, plan.attachments[0].attachmentId);
        assert.equal(metadata.fileName, 'agenda.pdf');
        return attachmentBytes.toString('base64');
      }
    });

    const notebookPath = path.join(parent, 'my-notebook');
    assert.equal(result.folderName, 'my-notebook');
    assert.equal(await fs.readFile(path.join(notebookPath, '_node.toml'), 'utf8'), plan.files[0].content);
    assert.equal(await fs.readFile(path.join(notebookPath, 'General', 'meeting-notes', 'index.html'), 'utf8'), plan.files[2].content);
    assert.deepEqual(await fs.readFile(path.join(notebookPath, 'General', 'meeting-notes', 'assets', 'agenda.pdf')), attachmentBytes);
    assert.deepEqual((await fs.readdir(parent)).sort(), ['my-notebook']);
  });
});

test('refuses to overwrite an existing NoteCraft notebook folder', async () => {
  await withTempDirectory(async parent => {
    const existing = path.join(parent, 'my-notebook');
    await fs.mkdir(existing);
    await fs.writeFile(path.join(existing, 'keep.txt'), 'keep me');
    await assert.rejects(
      writeNoteCraftExport({
        selectedParentDirectory: parent,
        plan: createPlan(),
        readAttachmentBase64: async () => attachmentBytes.toString('base64')
      }),
      /already exists/
    );
    assert.equal(await fs.readFile(path.join(existing, 'keep.txt'), 'utf8'), 'keep me');
    assert.deepEqual((await fs.readdir(parent)).sort(), ['my-notebook']);
  });
});

test('rejects traversal paths before creating output', async () => {
  await withTempDirectory(async parent => {
    const plan = createPlan();
    plan.directories.push('my-notebook/../outside');
    assert.throws(() => validateExportPlan(plan), /unsafe folder component|invalid relative path/i);
    await assert.rejects(
      writeNoteCraftExport({
        selectedParentDirectory: parent,
        plan,
        readAttachmentBase64: async () => attachmentBytes.toString('base64')
      }),
      /unsafe folder component|invalid relative path/i
    );
    assert.deepEqual(await fs.readdir(parent), []);
  });
});

test('removes staging data and leaves no destination when attachment integrity fails', async () => {
  await withTempDirectory(async parent => {
    await assert.rejects(
      writeNoteCraftExport({
        selectedParentDirectory: parent,
        plan: createPlan(),
        readAttachmentBase64: async () => Buffer.from('wrong').toString('base64')
      }),
      /size or SHA-256/
    );
    assert.deepEqual(await fs.readdir(parent), []);
  });
});

test('rejects active markup in exported page bodies while allowing generated document metadata', () => {
  const plan = createPlan();
  plan.files[2].content = '<html><head><meta charset="utf-8"></head><body><img src=x onerror="alert(1)"></body></html>';
  assert.throws(() => validateExportPlan(plan), /active or unsafe HTML/);
});

test('accepts zero-byte attachments without treating an empty base64 payload as an error', async () => {
  await withTempDirectory(async parent => {
    const plan = createPlan();
    plan.attachments[0] = {
      ...plan.attachments[0],
      sizeBytes: 0,
      sha256: crypto.createHash('sha256').update(Buffer.alloc(0)).digest('hex')
    };
    const result = await writeNoteCraftExport({
      selectedParentDirectory: parent,
      plan,
      readAttachmentBase64: async () => ''
    });
    const output = path.join(parent, 'my-notebook', 'General', 'meeting-notes', 'assets', 'agenda.pdf');
    assert.equal((await fs.stat(output)).size, 0);
    assert.equal(result.folderName, 'my-notebook');
  });
});

test('rejects active scripts in the document head as well as in the page body', () => {
  const plan = createPlan();
  plan.files[2].content = '<html><head><script>alert(1)</script></head><body><p>Safe</p></body></html>';
  assert.throws(() => validateExportPlan(plan), /active or unsafe HTML/);
});

test('rejects unsafe URL and CSS attributes but allows javascript text in code blocks', () => {
  const plan = createPlan();
  plan.files[2].content = '<html><head><meta charset="utf-8"></head><body><p><a href="javascript:alert(1)">Click</a></p></body></html>';
  assert.throws(() => validateExportPlan(plan), /unsafe URL/);

  const cssPlan = createPlan();
  cssPlan.files[2].content = '<html><head><meta charset="utf-8"></head><body><p style="background:url(https://bad.example/x)">Unsafe</p></body></html>';
  assert.throws(() => validateExportPlan(cssPlan), /unsafe CSS/);

  const sourcePlan = createPlan();
  sourcePlan.files[2].content = '<html><head><meta charset="utf-8"></head><body><pre><code>javascript: is a language label</code></pre></body></html>';
  assert.doesNotThrow(() => validateExportPlan(sourcePlan));
});

test('rejects reserved and NoteCraft-incompatible attachment names', () => {
  const plan = createPlan();
  plan.attachments[0] = {
    ...plan.attachments[0],
    fileName: 'CON.pdf',
    relativePath: 'my-notebook/General/meeting-notes/assets/CON.pdf'
  };
  assert.throws(() => validateExportPlan(plan), /non-portable attachment filename/);
});
