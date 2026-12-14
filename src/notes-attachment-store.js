'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const DEFAULT_MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const MAX_SEARCHABLE_TEXT_BYTES = 1024 * 1024;
const MAX_TEXT_PREVIEW_CHARS = 20_000;
const SEARCHABLE_TEXT_EXTENSIONS = new Set(['.txt', '.md', '.csv', '.json']);
const SAFE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MIME_TYPES = Object.freeze({
  '.txt': 'text/plain', '.md': 'text/markdown', '.html': 'text/html',
  '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.csv': 'text/csv', '.json': 'application/json'
});
const IMAGE_PREVIEW_MIME_TYPES = Object.freeze({
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp'
});

function hasValidImageSignature(buffer, extension) {
  if (!Buffer.isBuffer(buffer)) return false;
  if (extension === '.png') {
    return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (extension === '.jpg' || extension === '.jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (extension === '.gif') {
    const signature = buffer.subarray(0, 6).toString('ascii');
    return buffer.length >= 6 && (signature === 'GIF87a' || signature === 'GIF89a');
  }
  if (extension === '.webp') {
    return buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
}

function safeFileName(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 255) {
    throw new Error('The attachment filename is invalid.');
  }
  const name = value.trim();
  if (name === '.' || name === '..' || name.includes('/') || name.includes('\\') || /[\x00-\x1f\x7f]/.test(name)) {
    throw new Error('The attachment filename is invalid.');
  }
  return name;
}

function safeExtension(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  return /^\.[a-z0-9]{1,10}$/.test(ext) ? ext : '';
}

function hashBuffer(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function createNotesAttachmentStore({ baseDirectory, maxAttachmentBytes = DEFAULT_MAX_ATTACHMENT_BYTES } = {}) {
  if (typeof baseDirectory !== 'string' || !baseDirectory.trim()) {
    throw new Error('A local attachment storage directory is required.');
  }
  if (!Number.isSafeInteger(maxAttachmentBytes) || maxAttachmentBytes < 1 || maxAttachmentBytes > DEFAULT_MAX_ATTACHMENT_BYTES) {
    throw new Error('The attachment size limit is invalid.');
  }
  const root = path.resolve(baseDirectory);

  function attachmentPath(metadata) {
    if (!metadata || typeof metadata !== 'object' || !SAFE_ID.test(metadata.id || '')) {
      throw new Error('The attachment ID is invalid.');
    }
    const fileName = safeFileName(metadata.fileName);
    const extension = safeExtension(fileName);
    const target = path.resolve(root, `${metadata.id}${extension}`);
    if (!target.startsWith(root + path.sep)) throw new Error('The attachment path is invalid.');
    return target;
  }

  let rootInitialisation = null;

  async function ensureRoot() {
    if (!rootInitialisation) {
      rootInitialisation = (async () => {
        await fs.mkdir(root, { recursive: true, mode: 0o700 });
        await recoverPendingRemovals();
      })();
    }
    await rootInitialisation;
  }

  function stagedRemovalDirectory(transactionId) {
    if (typeof transactionId !== 'string' || !SAFE_ID.test(transactionId)) {
      throw new Error('The attachment removal transaction is invalid.');
    }
    return path.join(root, `.pending-delete-${transactionId}`);
  }

  async function recoverPendingRemovals() {
    const entries = await fs.readdir(root, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory() || !/^\.pending-delete-[0-9a-f-]{36}$/i.test(entry.name)) continue;
      const directory = path.join(root, entry.name);
      const transactionEntries = await fs.readdir(directory, { withFileTypes: true });
      if (transactionEntries.some(item => item.isFile() && item.name === 'COMMITTED')) {
        await fs.rm(directory, { recursive: true, force: true });
        continue;
      }

      // An interrupted, uncommitted removal must be rolled back before Notes reads
      // attachment files. File names are the exact original storage names.
      for (const staged of transactionEntries) {
        if (!staged.isFile() || staged.name === 'COMMITTED' ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}(?:\.[a-z0-9]{1,10})?$/i.test(staged.name)) {
          throw new Error('An interrupted Notes attachment removal contains an unexpected file; recovery was stopped to protect the stored data.');
        }
        const source = path.join(directory, staged.name);
        const destination = path.join(root, staged.name);
        try {
          await fs.access(destination);
          throw new Error('A Notes attachment recovery file already exists; recovery was stopped to avoid overwriting it.');
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
        await fs.rename(source, destination);
      }
      await fs.rm(directory, { recursive: true, force: true });
    }
  }

  async function addFile(sourcePath) {
    if (typeof sourcePath !== 'string' || !sourcePath.trim()) throw new Error('Choose a file to attach.');
    const source = path.resolve(sourcePath);
    const stat = await fs.stat(source);
    if (!stat.isFile()) throw new Error('The selected attachment is not a regular file.');
    if (stat.size > maxAttachmentBytes) throw new Error('The attachment exceeds the 10 MB attachment limit.');
    const fileName = safeFileName(path.basename(source));
    const extension = safeExtension(fileName);
    const id = crypto.randomUUID();
    const target = attachmentPath({ id, fileName });
    await ensureRoot();
    await fs.copyFile(source, target, fs.constants.COPYFILE_EXCL);
    await fs.chmod(target, 0o600);
    const buffer = await fs.readFile(target);
    return {
      id,
      fileName,
      mimeType: MIME_TYPES[extension] || 'application/octet-stream',
      sizeBytes: buffer.length,
      sha256: hashBuffer(buffer),
      createdAt: new Date().toISOString()
    };
  }

  async function resolvePath(metadata) {
    const target = attachmentPath(metadata);
    await ensureRoot();
    await fs.access(target);
    return target;
  }

  async function exportBase64(metadata) {
    const target = await resolvePath(metadata);
    const buffer = await fs.readFile(target);
    if (buffer.length !== metadata.sizeBytes || hashBuffer(buffer) !== metadata.sha256) {
      throw new Error('The stored attachment failed its integrity check.');
    }
    if (buffer.length > maxAttachmentBytes) throw new Error('The attachment exceeds the 10 MB attachment limit.');
    return buffer.toString('base64');
  }

  async function readTextForSearch(metadata) {
    const fileName = safeFileName(metadata?.fileName);
    const extension = safeExtension(fileName);
    if (!SEARCHABLE_TEXT_EXTENSIONS.has(extension)) {
      throw new Error('Attachment text search is available for TXT, Markdown, CSV and JSON files only.');
    }
    if (!Number.isSafeInteger(metadata?.sizeBytes) || metadata.sizeBytes < 0 || metadata.sizeBytes > MAX_SEARCHABLE_TEXT_BYTES) {
      throw new Error('The text attachment exceeds the 1 MB search limit or has invalid size metadata.');
    }
    if (typeof metadata?.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(metadata.sha256)) {
      throw new Error('The text attachment checksum metadata is invalid.');
    }

    const target = await resolvePath(metadata);
    const buffer = await fs.readFile(target);
    if (buffer.length !== metadata.sizeBytes || hashBuffer(buffer) !== metadata.sha256.toLowerCase()) {
      throw new Error('The stored attachment failed its integrity check.');
    }
    if (buffer.length > MAX_SEARCHABLE_TEXT_BYTES) {
      throw new Error('The text attachment exceeds the 1 MB search limit.');
    }

    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    } catch {
      throw new Error('The attachment is not valid UTF-8 text.');
    }
    return {
      fileName,
      text: text.replace(/^\uFEFF/, '').replace(/\u0000/g, ''),
      sizeBytes: buffer.length
    };
  }

  async function readTextPreview(metadata) {
    const result = await readTextForSearch(metadata);
    return {
      fileName: result.fileName,
      text: result.text.slice(0, MAX_TEXT_PREVIEW_CHARS),
      sizeBytes: result.sizeBytes,
      truncated: result.text.length > MAX_TEXT_PREVIEW_CHARS
    };
  }

  async function readImagePreview(metadata) {
    const fileName = safeFileName(metadata?.fileName);
    const extension = safeExtension(fileName);
    const mimeType = IMAGE_PREVIEW_MIME_TYPES[extension];
    if (!mimeType) {
      throw new Error('Previews are available for PNG, JPEG, GIF and WebP images only.');
    }
    if (!Number.isSafeInteger(metadata?.sizeBytes) || metadata.sizeBytes < 1 || metadata.sizeBytes > maxAttachmentBytes) {
      throw new Error('The image preview size metadata is invalid or exceeds the attachment limit.');
    }

    const target = await resolvePath(metadata);
    const buffer = await fs.readFile(target);
    if (buffer.length !== metadata.sizeBytes || hashBuffer(buffer) !== metadata.sha256) {
      throw new Error('The stored attachment failed its integrity check.');
    }
    if (!hasValidImageSignature(buffer, extension)) {
      throw new Error('The stored attachment does not match its supported image signature.');
    }

    return {
      mimeType,
      dataBase64: buffer.toString('base64'),
      sizeBytes: buffer.length
    };
  }

  async function importBytes(fileNameValue, inputBytes) {
    const fileName = safeFileName(fileNameValue);
    let buffer;
    if (Buffer.isBuffer(inputBytes)) buffer = Buffer.from(inputBytes);
    else if (inputBytes instanceof ArrayBuffer) buffer = Buffer.from(inputBytes);
    else if (ArrayBuffer.isView(inputBytes)) buffer = Buffer.from(inputBytes.buffer, inputBytes.byteOffset, inputBytes.byteLength);
    else throw new Error('The imported attachment data is invalid.');
    if (buffer.length > maxAttachmentBytes) throw new Error('The attachment exceeds the 10 MB attachment limit.');
    const extension = safeExtension(fileName);
    if (IMAGE_PREVIEW_MIME_TYPES[extension] && !hasValidImageSignature(buffer, extension)) {
      throw new Error('The imported image does not match its supported image signature.');
    }
    const id = crypto.randomUUID();
    const target = attachmentPath({ id, fileName });
    await ensureRoot();
    await fs.writeFile(target, buffer, { flag: 'wx', mode: 0o600 });
    return {
      id,
      fileName,
      mimeType: MIME_TYPES[extension] || 'application/octet-stream',
      sizeBytes: buffer.length,
      sha256: hashBuffer(buffer),
      createdAt: new Date().toISOString()
    };
  }

  async function importBase64(metadata, base64) {
    const fileName = safeFileName(metadata?.fileName);
    if (typeof base64 !== 'string' || !base64 || base64.length > Math.ceil(maxAttachmentBytes / 3) * 4 + 4 ||
        !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)) {
      throw new Error('The attachment backup is not valid base64 data.');
    }
    const buffer = Buffer.from(base64, 'base64');
    if (buffer.length > maxAttachmentBytes) throw new Error('The attachment exceeds the 10 MB attachment limit.');
    if (!Number.isSafeInteger(metadata.sizeBytes) || metadata.sizeBytes !== buffer.length) {
      throw new Error('The attachment backup size does not match its metadata.');
    }
    const digest = hashBuffer(buffer);
    if (typeof metadata.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(metadata.sha256) || digest !== metadata.sha256.toLowerCase()) {
      throw new Error('The attachment backup checksum does not match.');
    }
    const id = crypto.randomUUID();
    const target = attachmentPath({ id, fileName });
    await ensureRoot();
    await fs.writeFile(target, buffer, { flag: 'wx', mode: 0o600 });
    const extension = safeExtension(fileName);
    return {
      id,
      fileName,
      mimeType: typeof metadata.mimeType === 'string' && metadata.mimeType.length <= 127
        ? metadata.mimeType
        : (MIME_TYPES[extension] || 'application/octet-stream'),
      sizeBytes: buffer.length,
      sha256: digest,
      createdAt: new Date().toISOString()
    };
  }

  async function removeFile(metadata) {
    const target = attachmentPath(metadata);
    await ensureRoot();
    try { await fs.unlink(target); return true; }
    catch (error) {
      if (error.code === 'ENOENT') return false;
      throw error;
    }
  }

  async function stageRemoveFiles(metadataList) {
    if (!Array.isArray(metadataList) || metadataList.length > 20000) {
      throw new Error('The attachment removal list is invalid or exceeds the 20,000-file safety limit.');
    }
    const targets = metadataList.map(attachmentPath);
    if (new Set(targets).size !== targets.length) {
      throw new Error('The attachment removal list contains duplicate files.');
    }
    await ensureRoot();
    const transactionId = crypto.randomUUID();
    const directory = stagedRemovalDirectory(transactionId);
    await fs.mkdir(directory, { mode: 0o700 });
    const moved = [];
    try {
      for (const target of targets) {
        const stagedPath = path.join(directory, path.basename(target));
        try {
          await fs.rename(target, stagedPath);
          moved.push({ target, stagedPath });
        } catch (error) {
          if (error.code === 'ENOENT') continue;
          throw error;
        }
      }
      return transactionId;
    } catch (error) {
      const rollbackErrors = [];
      for (const entry of moved.reverse()) {
        try {
          await fs.rename(entry.stagedPath, entry.target);
        } catch (rollbackError) {
          rollbackErrors.push(rollbackError);
        }
      }
      if (!rollbackErrors.length) {
        await fs.rm(directory, { recursive: true, force: true }).catch(() => {});
      }
      if (rollbackErrors.length) {
        throw new Error(`Attachment removal failed and ${rollbackErrors.length} file(s) remain in a protected recovery folder. Keep the Recently deleted item; reopening Notes will retry recovery. Original error: ${error.message}`);
      }
      throw error;
    }
  }

  async function restoreStagedFiles(transactionId) {
    await ensureRoot();
    const directory = stagedRemovalDirectory(transactionId);
    let entries;
    try { entries = await fs.readdir(directory, { withFileTypes: true }); }
    catch (error) {
      if (error.code === 'ENOENT') return { restored: 0 };
      throw error;
    }
    if (entries.some(entry => entry.isFile() && entry.name === 'COMMITTED')) {
      throw new Error('This attachment removal has already been committed and cannot be rolled back.');
    }

    const restored = [];
    try {
      for (const entry of entries) {
        if (!entry.isFile()) throw new Error('The attachment recovery folder contains an unexpected entry.');
        const source = path.join(directory, entry.name);
        const destination = path.join(root, entry.name);
        try {
          await fs.access(destination);
          throw new Error('An attachment with the same storage name already exists; rollback stopped to avoid overwriting it.');
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
        await fs.rename(source, destination);
        restored.push({ source: destination, staged: source });
      }
    } catch (error) {
      const rollbackErrors = [];
      for (const entry of restored.reverse()) {
        try { await fs.rename(entry.source, entry.staged); }
        catch (rollbackError) { rollbackErrors.push(rollbackError); }
      }
      if (rollbackErrors.length) {
        throw new Error(`Attachment rollback was incomplete (${rollbackErrors.length} file(s) could not be restaged). Original error: ${error.message}`);
      }
      throw error;
    }

    await fs.rm(directory, { recursive: true, force: true });
    return { restored: restored.length };
  }

  async function commitStagedRemoval(transactionId) {
    await ensureRoot();
    const directory = stagedRemovalDirectory(transactionId);
    try { await fs.access(directory); }
    catch (error) {
      if (error.code === 'ENOENT') return { committed: true, cleanupPending: false };
      throw error;
    }

    // The marker makes interrupted cleanup safe: startup rolls back uncommitted
    // folders and only removes a folder that was committed after Notes saved.
    const marker = path.join(directory, 'COMMITTED');
    try { await fs.writeFile(marker, 'permanent deletion committed\\n', { flag: 'wx', mode: 0o600 }); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    try {
      await fs.rm(directory, { recursive: true, force: true });
      return { committed: true, cleanupPending: false };
    } catch {
      return { committed: true, cleanupPending: true };
    }
  }

  return Object.freeze({
    addFile, resolvePath, exportBase64, readImagePreview, readTextForSearch, readTextPreview,
    importBase64, importBytes, removeFile, stageRemoveFiles, restoreStagedFiles, commitStagedRemoval
  });
}

module.exports = { createNotesAttachmentStore, DEFAULT_MAX_ATTACHMENT_BYTES, MAX_TEXT_PREVIEW_CHARS };
