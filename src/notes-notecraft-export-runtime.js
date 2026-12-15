'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const PROFILE_ID = 'notecraft-folder-v0';
const MAX_PATH_LENGTH = 400;
const MAX_PAGE_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_PAGE_BYTES = 50 * 1024 * 1024;
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_ATTACHMENT_BYTES = 25 * 1024 * 1024;
const MAX_FILES = 50000;
const MAX_DIRECTORIES = 60000;
const MAX_TOTAL_METADATA_BYTES = 8 * 1024 * 1024;
const MAX_ATTACHMENTS = 20000;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_ATTACHMENT_NAME = /^[A-Za-z0-9._-]{1,80}$/;
const SUPPORTED_EXTENSIONS = new Set([
  'pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'txt', 'md',
  'docx', 'xlsx', 'pptx', 'csv', 'json', 'zip'
]);

function invalid(message) {
  throw new Error(message);
}

function validComponent(value, label) {
  if (typeof value !== 'string' || !value || value.length > 255 ||
      value === '.' || value === '..' || value !== value.trim() ||
      value.endsWith('.') || value.startsWith('~') ||
      /["*:?<>|/\\\x00-\x1f\x7f]/.test(value) ||
      /^(?:CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])(?:\..*)?$/i.test(value) ||
      value.toLowerCase() === 'desktop.ini' || value.toLowerCase() === '.lock' ||
      value.toLowerCase().includes('_vti_')) {
    invalid(label + ' is not a safe, portable NoteCraft folder name.');
  }
  return value;
}

function safeRelativePath(value, rootFolderName) {
  if (typeof value !== 'string' || !value || value.length > MAX_PATH_LENGTH ||
      value.startsWith('/') || value.includes('\\') || /^[A-Za-z]:/.test(value)) {
    invalid('A NoteCraft export contains an invalid relative path.');
  }
  const parts = value.split('/');
  if (parts.some(part => !part || part === '.' || part === '..')) {
    invalid('A NoteCraft export path contains an unsafe folder component.');
  }
  for (const part of parts) validComponent(part, 'Export path component');
  if (parts[0] !== rootFolderName) invalid('A NoteCraft export path leaves its notebook folder.');
  return parts;
}

function isInside(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative === '' || (!relative.startsWith('..' + path.sep) &&
    relative !== '..' && !path.isAbsolute(relative));
}

function hashBuffer(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function validateExportPlan(plan) {
  if (!plan || typeof plan !== 'object' || Array.isArray(plan) ||
      plan.formatProfile?.id !== PROFILE_ID || plan.formatProfile?.version !== 0 ||
      plan.formatProfile?.status !== 'unstable' ||
      typeof plan.rootFolderName !== 'string') {
    invalid('The NoteCraft export plan or format profile is not supported.');
  }
  const root = validComponent(plan.rootFolderName, 'Notebook folder name');
  const directories = Array.isArray(plan.directories) ? plan.directories : null;
  const files = Array.isArray(plan.files) ? plan.files : null;
  const attachments = Array.isArray(plan.attachments) ? plan.attachments : null;
  if (!directories || !files || !attachments ||
      directories.length < 1 || directories.length > MAX_DIRECTORIES ||
      files.length < 1 || files.length + attachments.length > MAX_FILES || attachments.length > MAX_ATTACHMENTS) {
    invalid('The NoteCraft export plan has invalid or excessive collections.');
  }

  const directoryKeys = new Set();
  const directorySet = new Set();
  for (const directory of directories) {
    safeRelativePath(directory, root);
    const key = directory.toLocaleLowerCase();
    if (directoryKeys.has(key)) invalid('The NoteCraft export plan contains duplicate folders.');
    directoryKeys.add(key);
    directorySet.add(directory);
  }
  if (!directorySet.has(root)) invalid('The NoteCraft export plan is missing its notebook folder.');
  for (const directory of directorySet) {
    const parent = directory.includes('/') ? directory.slice(0, directory.lastIndexOf('/')) : null;
    if (parent && !directorySet.has(parent)) {
      invalid('The NoteCraft export plan is missing a parent folder.');
    }
  }

  const fileKeys = new Set();
  let pageBytes = 0;
  let metadataBytes = 0;
  for (const file of files) {
    if (!file || !['metadata', 'page'].includes(file.kind) || typeof file.content !== 'string') {
      invalid('The NoteCraft export plan contains an invalid file record.');
    }
    const parts = safeRelativePath(file.path, root);
    const parent = parts.slice(0, -1).join('/');
    if (!directorySet.has(parent)) invalid('A NoteCraft export file has no declared parent folder.');
    const lowerPath = file.path.toLocaleLowerCase();
    if (fileKeys.has(lowerPath) || directoryKeys.has(lowerPath)) {
      invalid('The NoteCraft export plan contains a file/folder path collision.');
    }
    fileKeys.add(lowerPath);

    if (file.kind === 'metadata') {
      const size = Buffer.byteLength(file.content, 'utf8');
      if (parts[parts.length - 1] !== '_node.toml' || size > 64 * 1024) {
        invalid('A NoteCraft metadata file has an invalid name or size.');
      }
      metadataBytes += size;
      if (metadataBytes > MAX_TOTAL_METADATA_BYTES) {
        invalid('The NoteCraft export exceeds the 8 MB total metadata limit.');
      }
      if (!/^kind = "(?:notebook|section-group|section)"$/m.test(file.content) ||
          !/^id = "[a-f0-9]{20}"$/im.test(file.content)) {
        invalid('A NoteCraft metadata file has invalid node identity fields.');
      }
    } else {
      if (parts[parts.length - 1] !== 'index.html') {
        invalid('A NoteCraft page file has an unsupported filename.');
      }
      const size = Buffer.byteLength(file.content, 'utf8');
      if (size > MAX_PAGE_BYTES) invalid('A NoteCraft page exceeds the 10 MB export limit.');
      pageBytes += size;
      if (pageBytes > MAX_TOTAL_PAGE_BYTES) invalid('The NoteCraft export exceeds the 50 MB total page-content limit.');
      if (/<\s*(?:script|style|iframe|object|embed|svg|math|template|noscript|form|input|button|video|audio|source|link|base)\b|\s+on[a-z0-9_-]+\s*=|<meta\b[^>]*http-equiv\s*=/i.test(file.content)) {
        invalid('A NoteCraft page contains active or unsafe HTML.');
      }
      const urlAttributes = file.content.matchAll(/\b(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi);
      for (const attribute of urlAttributes) {
        const value = attribute[1] ?? attribute[2] ?? attribute[3] ?? '';
        if (/^\s*(?:javascript|vbscript|data|file):/i.test(value)) {
          invalid('A NoteCraft page contains an unsafe URL.');
        }
      }
      const styleAttributes = file.content.matchAll(/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi);
      for (const attribute of styleAttributes) {
        const value = attribute[1] ?? attribute[2] ?? '';
        if (/(?:url\s*\(|expression\s*\(|@import|behavior\s*:)/i.test(value)) {
          invalid('A NoteCraft page contains unsafe CSS.');
        }
      }
    }
  }

  const attachmentIds = new Set();
  let attachmentBytes = 0;
  const attachmentPaths = new Set();
  for (const attachment of attachments) {
    if (!attachment || !UUID_V4.test(String(attachment.attachmentId || '')) ||
        typeof attachment.fileName !== 'string' || !SAFE_ATTACHMENT_NAME.test(attachment.fileName) ||
        attachment.fileName === '.' || attachment.fileName === '..' ||
        !Number.isSafeInteger(attachment.sizeBytes) || attachment.sizeBytes < 0 ||
        attachment.sizeBytes > MAX_ATTACHMENT_BYTES ||
        typeof attachment.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(attachment.sha256)) {
      invalid('The NoteCraft export contains invalid attachment metadata.');
    }
    const extension = attachment.fileName.split('.').pop().toLowerCase();
    const baseName = attachment.fileName.split('.')[0];
    if (/^(?:CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])$/i.test(baseName) ||
        attachment.fileName.endsWith('.') || attachment.fileName.startsWith('~') ||
        attachment.fileName.toLowerCase().includes('_vti_')) {
      invalid('The NoteCraft export contains a non-portable attachment filename.');
    }
    if (!SUPPORTED_EXTENSIONS.has(extension)) invalid('The NoteCraft export contains an unsupported attachment type.');
    if (attachmentIds.has(attachment.attachmentId)) invalid('The NoteCraft export contains a duplicate attachment ID.');
    attachmentIds.add(attachment.attachmentId);
    safeRelativePath(attachment.relativePath, root);
    const parts = attachment.relativePath.split('/');
    if (parts.length < 4 || parts[parts.length - 2] !== 'assets' ||
        parts[parts.length - 1] !== attachment.fileName) {
      invalid('A NoteCraft attachment path must point to its page assets folder.');
    }
    const assetDirectory = parts.slice(0, -1).join('/');
    if (!directorySet.has(assetDirectory)) invalid('A NoteCraft attachment has no declared assets folder.');
    const pageDirectory = parts.slice(0, -2).join('/');
    const pageIndexPath = (pageDirectory + '/index.html').toLocaleLowerCase();
    if (!fileKeys.has(pageIndexPath)) invalid('A NoteCraft attachment does not belong to an exported page.');
    const attachmentPathKey = attachment.relativePath.toLocaleLowerCase();
    if (attachmentPaths.has(attachmentPathKey) || fileKeys.has(attachmentPathKey) ||
        directoryKeys.has(attachmentPathKey)) {
      invalid('The NoteCraft export contains duplicate file paths.');
    }
    attachmentPaths.add(attachmentPathKey);
    attachmentBytes += attachment.sizeBytes;
    if (attachmentBytes > MAX_TOTAL_ATTACHMENT_BYTES) {
      invalid('The NoteCraft export exceeds the 25 MB total attachment limit.');
    }
  }

  return {
    rootFolderName: root,
    directories: [...directorySet],
    files,
    attachments,
    pageBytes,
    attachmentBytes
  };
}

async function createStagingDirectory(parentDirectory) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const name = '.brightdesk-notecraft-' + crypto.randomBytes(8).toString('hex') + '.partial';
    const candidate = path.join(parentDirectory, name);
    try {
      await fs.mkdir(candidate, { mode: 0o700 });
      return candidate;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  invalid('A private NoteCraft export staging folder could not be created.');
}

async function writeNoteCraftExport(options = {}) {
  const selectedParent = options.selectedParentDirectory;
  if (typeof selectedParent !== 'string' || !selectedParent.trim()) {
    invalid('Choose a destination folder for the NoteCraft export.');
  }
  if (typeof options.readAttachmentBase64 !== 'function') {
    invalid('The trusted Notes attachment reader is required for NoteCraft export.');
  }
  const plan = validateExportPlan(options.plan);
  const selectedPath = path.resolve(selectedParent);
  const selectedStat = await fs.stat(selectedPath);
  if (!selectedStat.isDirectory()) invalid('The selected NoteCraft export destination is not a folder.');
  const parentDirectory = await fs.realpath(selectedPath);
  const targetDirectory = path.join(parentDirectory, plan.rootFolderName);
  if (!isInside(parentDirectory, targetDirectory)) invalid('The NoteCraft export destination is invalid.');

  try {
    await fs.lstat(targetDirectory);
    invalid('A folder named "' + plan.rootFolderName + '" already exists in the selected destination. Rename or move it before exporting; existing files are never overwritten.');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const stagingDirectory = await createStagingDirectory(parentDirectory);
  const stagingRoot = path.join(stagingDirectory, plan.rootFolderName);
  let committed = false;
  try {
    await fs.mkdir(stagingRoot, { mode: 0o700 });
    for (const directory of plan.directories.slice().sort((a, b) =>
      a.split('/').length - b.split('/').length || a.localeCompare(b))) {
      const destination = path.resolve(stagingDirectory, ...directory.split('/'));
      if (!isInside(stagingDirectory, destination) || !isInside(stagingRoot, destination)) {
        invalid('A NoteCraft export folder resolves outside the staging area.');
      }
      if (directory !== plan.rootFolderName) {
        await fs.mkdir(destination, { recursive: false, mode: 0o700 });
      }
    }

    for (const file of plan.files) {
      const destination = path.resolve(stagingDirectory, ...file.path.split('/'));
      if (!isInside(stagingRoot, destination)) invalid('A NoteCraft export file resolves outside the staging area.');
      await fs.writeFile(destination, file.content, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    }

    for (const attachment of plan.attachments) {
      const base64 = await options.readAttachmentBase64({
        id: attachment.attachmentId,
        fileName: attachment.originalFileName || attachment.fileName,
        sizeBytes: attachment.sizeBytes,
        sha256: attachment.sha256
      });
      if (typeof base64 !== 'string' ||
          base64.length > Math.ceil(MAX_ATTACHMENT_BYTES / 3) * 4 + 4 ||
          !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)) {
        invalid('A Notes attachment could not be read as bounded base64 data.');
      }
      const bytes = Buffer.from(base64, 'base64');
      if (bytes.length !== attachment.sizeBytes ||
          hashBuffer(bytes) !== attachment.sha256.toLowerCase()) {
        invalid('A Notes attachment failed its size or SHA-256 check during NoteCraft export.');
      }
      const destination = path.resolve(stagingDirectory, ...attachment.relativePath.split('/'));
      if (!isInside(stagingRoot, destination)) invalid('A NoteCraft attachment resolves outside the staging area.');
      await fs.writeFile(destination, bytes, { flag: 'wx', mode: 0o600 });
    }

    try {
      await fs.lstat(targetDirectory);
      invalid('A folder named "' + plan.rootFolderName + '" was created while exporting. No existing folder was overwritten.');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    await fs.rename(stagingRoot, targetDirectory);
    committed = true;
    return Object.freeze({
      folderName: plan.rootFolderName,
      summary: plan.summary || null,
      warnings: plan.warnings || []
    });
  } finally {
    await fs.rm(stagingDirectory, { recursive: true, force: true }).catch(() => {});
    if (!committed) {
      try { await fs.lstat(targetDirectory); }
      catch { /* No destination was committed. */ }
    }
  }
}

module.exports = {
  validateExportPlan,
  writeNoteCraftExport
};
