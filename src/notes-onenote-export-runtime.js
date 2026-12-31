'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { runOneNoteHelper, retryStoppedHelper } = require('./notes-onenote-helper');
const {
  serialiseOneNoteExportManifest,
  LIMITS: MANIFEST_LIMITS
} = require('./notes-onenote-export');

const EXPORT_ROOT_NAME = '__brightdesk_export';
const MANIFEST_RELATIVE_PATH = EXPORT_ROOT_NAME + '/request.json';
const OUTPUT_RELATIVE_PATH = EXPORT_ROOT_NAME + '/output';
const ASSETS_RELATIVE_PATH = EXPORT_ROOT_NAME + '/assets';
const MAX_FILES = 1 + MANIFEST_LIMITS.maxAttachments;
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_ATTACHMENT_BYTES = 20 * 1024 * 1024;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const SHA256 = /^[a-f0-9]{64}$/i;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;
const SAFE_EXTENSION = /^[a-z0-9]{1,10}$/;

function invalid(message) {
  throw new Error(message);
}

function isInside(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative === '' || (relative !== '..' &&
    !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative));
}

function abortIfRequested(signal) {
  if (signal?.aborted) {
    const error = new Error('OneNote export preparation was cancelled.');
    error.name = 'AbortError';
    throw error;
  }
}

function validateAttachmentEntry(attachment) {
  if (!attachment || typeof attachment !== 'object' || Array.isArray(attachment) ||
      typeof attachment.exportId !== 'string' || !UUID_V4.test(attachment.exportId) ||
      typeof attachment.sourceId !== 'string' || !UUID_V4.test(attachment.sourceId) ||
      typeof attachment.fileName !== 'string' || !attachment.fileName.trim() ||
      attachment.fileName.length > 255 || /[\\/\u0000-\u001f\u007f]/.test(attachment.fileName) ||
      attachment.fileName === '.' || attachment.fileName === '..' ||
      !Number.isSafeInteger(attachment.sizeBytes) || attachment.sizeBytes < 0 ||
      attachment.sizeBytes > MAX_ATTACHMENT_BYTES ||
      typeof attachment.sha256 !== 'string' || !SHA256.test(attachment.sha256) ||
      typeof attachment.relativePath !== 'string') {
    invalid('A OneNote export attachment has invalid identity, filename, size or checksum metadata.');
  }

  const match = /^assets\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.([a-z0-9]{1,10})$/.exec(attachment.relativePath);
  if (!match || match[1] !== attachment.exportId || !SAFE_EXTENSION.test(match[2])) {
    invalid('A OneNote export attachment contains an unsafe or unexpected relative path.');
  }
  return Object.freeze({
    ...attachment,
    extension: match[2],
    sha256: attachment.sha256.toLowerCase()
  });
}

async function createOneNoteExportStaging(options = {}) {
  const stagingParent = options.stagingParent;
  const manifest = options.manifest;
  const readAttachmentBase64 = options.readAttachmentBase64;
  const signal = options.signal;

  if (typeof stagingParent !== 'string' || !stagingParent.trim() || !path.isAbsolute(stagingParent)) {
    throw new TypeError('An absolute private OneNote export staging parent is required.');
  }
  if (typeof readAttachmentBase64 !== 'function') {
    throw new TypeError('The trusted local Notes attachment reader is required for OneNote export.');
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest) ||
      manifest.schemaVersion !== 1 || manifest.formatProfile?.id !== 'microsoft-onenote-desktop' ||
      !manifest.notebook || !Array.isArray(manifest.attachments) ||
      manifest.attachments.length > MANIFEST_LIMITS.maxAttachments ||
      !Array.isArray(manifest.sections) || manifest.sections.length < 1) {
    invalid('The OneNote export manifest is missing required data or exceeds its supported limits.');
  }

  const manifestText = serialiseOneNoteExportManifest(manifest);
  const manifestBuffer = Buffer.from(manifestText, 'utf8');
  if (manifestBuffer.length > MANIFEST_LIMITS.maxManifestBytes) {
    invalid('The OneNote export manifest exceeds the 20 MiB staging limit.');
  }
  if (manifest.attachments.length + 1 > MAX_FILES) {
    invalid('The OneNote export exceeds its staging file-count limit.');
  }

  const attachments = manifest.attachments.map(validateAttachmentEntry);
  let declaredAttachmentBytes = 0;
  const sourceAttachmentIds = new Set();
  for (const attachment of attachments) {
    if (sourceAttachmentIds.has(attachment.sourceId)) {
      invalid('The OneNote export contains a duplicate attachment source ID.');
    }
    sourceAttachmentIds.add(attachment.sourceId);
    declaredAttachmentBytes += attachment.sizeBytes;
    if (declaredAttachmentBytes > MAX_TOTAL_ATTACHMENT_BYTES) {
      invalid('The OneNote export attachments exceed the 20 MiB total staging limit.');
    }
  }

  const parentRealPath = await fs.realpath(stagingParent);
  const parentStat = await fs.stat(parentRealPath);
  if (!parentStat.isDirectory()) invalid('The OneNote export staging parent is not a directory.');

  let stagingRoot = null;
  let published = false;
  try {
    abortIfRequested(signal);
    stagingRoot = await fs.mkdtemp(path.join(parentRealPath, 'brightdesk-onenote-export-'));
    await fs.chmod(stagingRoot, 0o700);
    const stagingRealPath = await fs.realpath(stagingRoot);
    if (!isInside(parentRealPath, stagingRealPath)) {
      invalid('The OneNote export staging directory resolves outside its approved parent.');
    }

    const exportRoot = path.join(stagingRealPath, EXPORT_ROOT_NAME);
    const assetsRoot = path.join(exportRoot, 'assets');
    const outputRoot = path.join(exportRoot, 'output');
    await fs.mkdir(exportRoot, { mode: 0o700 });
    await fs.mkdir(assetsRoot, { mode: 0o700 });
    await fs.mkdir(outputRoot, { mode: 0o700 });

    const manifestPath = path.join(exportRoot, 'request.json');
    await fs.writeFile(manifestPath, manifestBuffer, { flag: 'wx', mode: 0o600 });

    let actualAttachmentBytes = 0;
    for (const attachment of attachments) {
      abortIfRequested(signal);
      const base64 = await readAttachmentBase64({
        id: attachment.sourceId,
        fileName: attachment.fileName,
        sizeBytes: attachment.sizeBytes,
        sha256: attachment.sha256
      });
      abortIfRequested(signal);

      if (typeof base64 !== 'string' ||
          base64.length > Math.ceil(MAX_ATTACHMENT_BYTES / 3) * 4 + 4 ||
          base64.length % 4 !== 0 || !BASE64.test(base64)) {
        invalid('A Notes attachment could not be read as bounded base64 data.');
      }
      const bytes = Buffer.from(base64, 'base64');
      if (bytes.toString('base64') !== base64 ||
          bytes.length !== attachment.sizeBytes ||
          bytes.length > MAX_ATTACHMENT_BYTES ||
          crypto.createHash('sha256').update(bytes).digest('hex') !== attachment.sha256) {
        invalid('A Notes attachment failed its size or SHA-256 check during OneNote export.');
      }

      actualAttachmentBytes += bytes.length;
      if (actualAttachmentBytes > MAX_TOTAL_ATTACHMENT_BYTES) {
        invalid('The OneNote export attachments exceed the 20 MiB total staging limit.');
      }

      const destination = path.resolve(exportRoot, ...attachment.relativePath.split('/'));
      if (!isInside(assetsRoot, destination)) {
        invalid('A OneNote attachment resolves outside the private assets directory.');
      }
      await fs.writeFile(destination, bytes, { flag: 'wx', mode: 0o600 });
    }

    abortIfRequested(signal);
    const rootStat = await fs.lstat(exportRoot);
    if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) {
      invalid('The private OneNote export staging folder is not a regular directory.');
    }

    published = true;
    let cleaned = false;
    return Object.freeze({
      stagingRoot: stagingRealPath,
      manifestPath: MANIFEST_RELATIVE_PATH,
      outputPath: OUTPUT_RELATIVE_PATH,
      manifestBytes: manifestBuffer.length,
      attachmentCount: attachments.length,
      attachmentBytes: actualAttachmentBytes,
      cleanup: async () => {
        if (cleaned) return;
        cleaned = true;
        await fs.rm(stagingRealPath, { recursive: true, force: true });
      }
    });
  } finally {
    if (!published && stagingRoot) {
      await fs.rm(stagingRoot, { recursive: true, force: true }).catch(() => {});
    }
  }
}


function validateOneNoteExportManifest(options = {}) {
  return retryStoppedHelper(() => validateOneNoteExportManifestOnce(options), options.signal);
}

async function validateOneNoteExportManifestOnce(options) {
  const helperPath = options.helperPath;
  const manifest = options.manifest;
  if (typeof helperPath !== 'string' || !path.isAbsolute(helperPath)) {
    throw new TypeError('An absolute OneNote helper path is required.');
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    invalid('A OneNote export manifest object is required for native validation.');
  }

  const staging = await createOneNoteExportStaging(options);
  const runHelper = options.runHelper || runOneNoteHelper;
  try {
    const response = await runHelper({
      helperPath,
      protocolVersion: 2,
      operation: 'validate-export-manifest',
      stagingRoot: staging.stagingRoot,
      inputPath: staging.manifestPath,
      signal: options.signal,
      timeoutMs: options.timeoutMs,
      spawnProcess: options.spawnProcess
    });
    const summary = response?.result;
    const expectedPages = manifest.sections.reduce((total, section) => total + section.pages.length, 0);
    if (response?.protocolVersion !== 2 || response?.status !== 'ok' ||
        summary?.kind !== 'export-manifest-validation' ||
        summary.schemaVersion !== manifest.schemaVersion ||
        summary.notebookTitle !== manifest.notebook.title ||
        summary.sectionGroups !== manifest.sectionGroups.length ||
        summary.sections !== manifest.sections.length ||
        summary.pages !== expectedPages ||
        summary.attachments !== manifest.attachments.length ||
        summary.warnings !== manifest.warnings.length) {
      invalid('The native OneNote manifest validation summary does not match the staged manifest.');
    }
    return Object.freeze({
      validated: true,
      summary,
      manifestBytes: staging.manifestBytes,
      attachmentCount: staging.attachmentCount,
      attachmentBytes: staging.attachmentBytes
    });
  } finally {
    await staging.cleanup();
  }
}



function hasUnsafePortableFilenameCharacter(value) {
  const forbidden = new Set(['<', '>', ':', '"', '/', '\\', '|', '?', '*']);
  for (const character of value) {
    const code = character.codePointAt(0);
    if (code < 32 || code === 127 || forbidden.has(character)) return true;
  }
  return false;
}

function hasWindowsReservedName(value) {
  const stem = value.split('.')[0].replace(/[ .]+$/g, '').toUpperCase();
  return /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/.test(stem);
}

function safeNotebookFolderName(value) {
  const forbidden = new Set(['<', '>', ':', '"', '/', '\\', '|', '?', '*']);
  let cleaned = '';
  for (const character of String(value || 'Brightdesk Notes notebook').normalize('NFC')) {
    const code = character.codePointAt(0);
    cleaned += code < 32 || code === 127 || forbidden.has(character) ? ' ' : character;
  }
  let name = cleaned.replace(/\s+/g, ' ').replace(/[ .]+$/g, '').trim();
  if (!name) name = 'Brightdesk Notes notebook';
  name = name.slice(0, 96).replace(/[ .]+$/g, '');
  if (hasWindowsReservedName(name)) name = '_' + name;
  return name || 'Brightdesk Notes notebook';
}

function validateGeneratedOutputPath(value) {
  if (typeof value !== 'string' || !value || value.length > 1_024 ||
      value.startsWith('/') || value.startsWith('\\') || value.includes('\\') || value.includes(':')) {
    invalid('The OneNote writer returned an invalid output path.');
  }
  const parts = value.split('/');
  if (parts.length > 18 || parts.some(part =>
    !part || part === '.' || part === '..' ||
    hasUnsafePortableFilenameCharacter(part) || /[ .]$/.test(part) ||
    hasWindowsReservedName(part)
  )) {
    invalid('The OneNote writer returned an unsafe or non-portable output path.');
  }
  return parts;
}

// The helper runs before anything is written to the chosen folder, so a second start cannot leave two notebooks.
function writeOneNoteExportNotebook(options = {}) {
  return retryStoppedHelper(() => writeOneNoteExportNotebookOnce(options), options.signal);
}

async function writeOneNoteExportNotebookOnce(options) {
  const helperPath = options.helperPath;
  const parentDirectory = options.selectedParentDirectory;
  const manifest = options.manifest;
  const signal = options.signal;
  if (typeof helperPath !== 'string' || !path.isAbsolute(helperPath)) {
    throw new TypeError('An absolute OneNote helper path is required.');
  }
  if (typeof parentDirectory !== 'string' || !path.isAbsolute(parentDirectory)) {
    throw new TypeError('Choose a valid parent folder for the exported notebook.');
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    invalid('A Brightdesk Notes OneNote export manifest is required.');
  }

  const parentRealPath = await fs.realpath(parentDirectory);
  const parentStat = await fs.stat(parentRealPath);
  if (!parentStat.isDirectory()) invalid('The selected export destination is not a folder.');

  const staging = await createOneNoteExportStaging(options);
  const runHelper = options.runHelper || runOneNoteHelper;
  let publicationPath = null;
  let lockPath = null;
  let lockHandle = null;
  let targetPath = null;
  let published = false;
  try {
    abortIfRequested(signal);
    const response = await runHelper({
      helperPath,
      protocolVersion: 2,
      operation: 'export-notebook',
      stagingRoot: staging.stagingRoot,
      inputPath: staging.manifestPath,
      signal,
      timeoutMs: options.timeoutMs,
      spawnProcess: options.spawnProcess
    });
    abortIfRequested(signal);
    const result = response?.result;
    if (response?.protocolVersion !== 2 || response?.status !== 'ok' ||
        result?.kind !== 'notebook' || result.microsoftOneNoteAcceptance !== 'not_verified' ||
        result.internalReadBack !== 'passed' || !Array.isArray(result.files) ||
        result.files.length < 2 || result.files.length > 2_000) {
      invalid('The native OneNote writer did not return a complete, internally validated notebook.');
    }

    const outputRoot = path.join(staging.stagingRoot, ...OUTPUT_RELATIVE_PATH.split('/'));
    const rootStat = await fs.lstat(outputRoot);
    if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) {
      invalid('The native OneNote writer output folder is not a regular directory.');
    }
    const outputRealPath = await fs.realpath(outputRoot);
    if (!isInside(staging.stagingRoot, outputRealPath)) {
      invalid('The native OneNote writer output folder resolves outside its private staging root.');
    }

    const seen = new Set();
    const validatedFiles = [];
    let totalBytes = 0;
    let hasSectionFile = false;
    let hasRootIndex = false;
    for (const item of result.files) {
      abortIfRequested(signal);
      if (!item || typeof item !== 'object' || Array.isArray(item) ||
          !Number.isSafeInteger(item.sizeBytes) || item.sizeBytes <= 0 ||
          item.sizeBytes > 32 * 1024 * 1024 ||
          typeof item.sha256 !== 'string' || !SHA256.test(item.sha256)) {
        invalid('The native OneNote writer returned invalid output file metadata.');
      }
      const parts = validateGeneratedOutputPath(item.relativePath);
      const key = item.relativePath.toLocaleLowerCase('en-US');
      if (seen.has(key)) invalid('The native OneNote writer returned duplicate output file names.');
      seen.add(key);
      totalBytes += item.sizeBytes;
      if (totalBytes > 64 * 1024 * 1024) invalid('The exported OneNote notebook exceeds 64 MiB.');

      let current = outputRealPath;
      for (let index = 0; index < parts.length; index += 1) {
        current = path.join(current, parts[index]);
        const stat = await fs.lstat(current);
        if (stat.isSymbolicLink()) invalid('The native OneNote writer created a symbolic link.');
        if (index === parts.length - 1) {
          if (!stat.isFile() || stat.size !== item.sizeBytes || stat.size > 32 * 1024 * 1024) {
            invalid('A generated OneNote file failed its file type or size check.');
          }
        } else if (!stat.isDirectory()) {
          invalid('A generated OneNote section-group path is not a directory.');
        }
      }
      const realFile = await fs.realpath(current);
      if (!isInside(outputRealPath, realFile)) invalid('A generated OneNote file resolved outside the output folder.');
      const bytes = await fs.readFile(realFile);
      const hash = crypto.createHash('sha256').update(bytes).digest('hex');
      if (hash !== item.sha256.toLowerCase()) invalid('A generated OneNote file failed its SHA-256 integrity check.');
      const lower = item.relativePath.toLowerCase();
      if (lower.endsWith('.one')) hasSectionFile = true;
      if (parts.length === 1 && lower.endsWith('.onetoc2')) hasRootIndex = true;
      validatedFiles.push({ relativePath: item.relativePath, parts, sizeBytes: item.sizeBytes, sha256: hash });
    }
    if (!hasSectionFile || !hasRootIndex) {
      invalid('The native OneNote writer did not produce both section files and a root .onetoc2 notebook index.');
    }

    abortIfRequested(signal);
    const folderName = safeNotebookFolderName(manifest.notebook.title);
    targetPath = path.join(parentRealPath, folderName);
    lockPath = path.join(parentRealPath, '.' + folderName + '.brightdesk-export.lock');
    try {
      lockHandle = await fs.open(lockPath, 'wx', 0o600);
    } catch (error) {
      if (error.code === 'EEXIST') {
        invalid('A OneNote export with this notebook name is already being created in the selected folder.');
      }
      throw error;
    }

    // Build the entire notebook as a hidden sibling so the final name is never
    // visible with only a subset of its files. The final rename is same-volume.
    publicationPath = await fs.mkdtemp(path.join(parentRealPath, '.brightdesk-onenote-export-'));
    await fs.chmod(publicationPath, 0o700);
    for (const file of validatedFiles) {
      abortIfRequested(signal);
      let destinationDirectory = publicationPath;
      for (const component of file.parts.slice(0, -1)) {
        destinationDirectory = path.join(destinationDirectory, component);
        try {
          await fs.mkdir(destinationDirectory, { mode: 0o700 });
        } catch (error) {
          if (error.code !== 'EEXIST') throw error;
          const stat = await fs.lstat(destinationDirectory);
          if (!stat.isDirectory() || stat.isSymbolicLink()) invalid('The destination contains an unsafe output directory.');
        }
      }
      const destination = path.join(destinationDirectory, file.parts[file.parts.length - 1]);
      const source = path.join(outputRealPath, ...file.parts);
      await fs.copyFile(source, destination, require('node:fs').constants.COPYFILE_EXCL);
      const copied = await fs.readFile(destination);
      if (copied.length !== file.sizeBytes ||
          crypto.createHash('sha256').update(copied).digest('hex') !== file.sha256) {
        invalid('A published OneNote file failed its final integrity check.');
      }
    }

    abortIfRequested(signal);
    try {
      await fs.lstat(targetPath);
      invalid('A folder with this notebook name already exists. Choose a different destination name.');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    await fs.rename(publicationPath, targetPath);
    publicationPath = null;
    published = true;

    return Object.freeze({
      folderName,
      summary: Object.freeze({
        notebookTitle: manifest.notebook.title,
        sections: result.sectionCount,
        pages: result.pageCount,
        files: validatedFiles.length,
        internalReadBack: result.internalReadBack,
        microsoftOneNoteAcceptance: result.microsoftOneNoteAcceptance,
        warnings: result.warnings,
        warningsTruncated: Boolean(result.warningsTruncated)
      })
    });
  } finally {
    if (publicationPath) {
      await fs.rm(publicationPath, { recursive: true, force: true }).catch(() => {});
    }
    if (lockHandle) await lockHandle.close().catch(() => {});
    if (lockPath) await fs.rm(lockPath, { force: true }).catch(() => {});
    await staging.cleanup();
  }
}

module.exports = {
  EXPORT_ROOT_NAME,
  MANIFEST_RELATIVE_PATH,
  OUTPUT_RELATIVE_PATH,
  ASSETS_RELATIVE_PATH,
  createOneNoteExportStaging,
  validateOneNoteExportManifest,
  writeOneNoteExportNotebook
};
