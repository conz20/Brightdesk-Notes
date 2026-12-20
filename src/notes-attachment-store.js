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
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.html': 'text/html',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.csv': 'text/csv',
  '.json': 'application/json',
  '.webm': 'audio/webm',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg'
});
const SOUND_MIME_TYPES = Object.freeze({
  '.mp4': 'video/mp4',
  '.webm': 'audio/webm',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg'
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
    return buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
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

// Recordings share one kind of file. Only those with pictures name a picture format near the start.
function kindOf(extension, bytes) {
  if (extension === '.webm' && /V_(?:VP8|VP9|AV1)/.test(bytes.subarray(0, 4096).toString('latin1'))) return 'video/webm';
  return MIME_TYPES[extension] || SOUND_MIME_TYPES[extension] || 'application/octet-stream';
}

function hashBuffer(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

// Without a vault every file is an ordinary file.
const OPEN_VAULT = { openBytes: bytes => bytes, isSealed: () => false };

function createNotesAttachmentStore({ baseDirectory, maxAttachmentBytes = DEFAULT_MAX_ATTACHMENT_BYTES, vault = OPEN_VAULT } = {}) {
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

  async function ensureRoot() {
    await fs.mkdir(root, { recursive: true, mode: 0o700 });
  }

  async function addFile(sourcePath) {
    if (typeof sourcePath !== 'string' || !sourcePath.trim()) throw new Error('Choose a file to attach.');
    const source = path.resolve(sourcePath);
    const stat = await fs.stat(source);
    if (!stat.isFile()) throw new Error('The selected attachment is not a regular file.');
    if (stat.size > maxAttachmentBytes) throw new Error('The attachment exceeds the 10 MB attachment limit.');
    const fileName = safeFileName(path.basename(source));
    const id = crypto.randomUUID();
    const target = attachmentPath({ id, fileName });
    await ensureRoot();
    await fs.copyFile(source, target, fs.constants.COPYFILE_EXCL);
    await fs.chmod(target, 0o600);
    const buffer = await fs.readFile(target);
    return {
      id,
      fileName,
      mimeType: MIME_TYPES[safeExtension(fileName)] || 'application/octet-stream',
      sizeBytes: buffer.length,
      sha256: hashBuffer(buffer),
      createdAt: new Date().toISOString()
    };
  }

  async function resolvePath(metadata) {
    const target = attachmentPath(metadata);
    await fs.access(target);
    return target;
  }

  // A file in a protected section is locked on the disk and opened only in memory.
  async function readStored(metadata) {
    return vault.openBytes(await fs.readFile(await resolvePath(metadata)));
  }

  // The new form is written beside the old one first, so a sudden stop never leaves half a file.
  async function replaceFile(target, bytes) {
    const beside = `${target}.new`;
    await fs.writeFile(beside, bytes, { mode: 0o600 });
    await fs.rename(beside, target);
  }

  async function sealFile(metadata, protection) {
    const target = await resolvePath(metadata);
    const bytes = await fs.readFile(target);
    if (!vault.isSealed(bytes)) await replaceFile(target, vault.sealBytes(protection, bytes));
  }

  async function releaseFile(metadata) {
    const target = await resolvePath(metadata);
    const bytes = await fs.readFile(target);
    if (vault.isSealed(bytes)) await replaceFile(target, vault.openBytes(bytes));
  }

  async function exportSealed(metadata, protection) {
    const bytes = await fs.readFile(await resolvePath(metadata));
    return (vault.isSealed(bytes) ? bytes : vault.sealBytes(protection, bytes)).toString('base64');
  }

  // A locked file keeps its number, because the locked pages point to it. A file that is already here stays as it is.
  async function importSealed(metadata, base64) {
    const bytes = Buffer.from(String(base64 || ''), 'base64');
    if (!vault.isSealed(bytes) || bytes.length > maxAttachmentBytes + 1024) throw new Error('A locked attachment in this project is damaged.');
    await ensureRoot();
    try {
      await fs.writeFile(attachmentPath(metadata), bytes, { flag: 'wx', mode: 0o600 });
      return true;
    } catch (error) {
      if (error.code === 'EEXIST') return false;
      throw error;
    }
  }

  async function exportBase64(metadata) {
    const buffer = await readStored(metadata);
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

    const buffer = await readStored(metadata);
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

    const buffer = await readStored(metadata);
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

  // A backup gives its files back under the numbers the pages know them by.
  async function putBack(name, bytes) {
    const id = name.slice(0, 36);
    const target = attachmentPath({ id, fileName: `file${name.slice(36)}` });
    await ensureRoot();
    await replaceFile(target, bytes);
  }

  async function readSound(metadata) {
    const extension = safeExtension(safeFileName(metadata?.fileName));
    if (!SOUND_MIME_TYPES[extension]) throw new Error('This file is not a sound that Notes can play.');
    const dataBase64 = await exportBase64(metadata);
    return { mimeType: kindOf(extension, Buffer.from(dataBase64.slice(0, 8192), 'base64')), dataBase64 };
  }

  async function readPdf(metadata) {
    const dataBase64 = await exportBase64(metadata);
    const starts = Buffer.from(dataBase64.slice(0, 1368), 'base64').toString('latin1');
    if (safeExtension(safeFileName(metadata?.fileName)) !== '.pdf' || !starts.includes('%PDF-')) throw new Error('This file is not a PDF that Notes can show.');
    return { dataBase64 };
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
      mimeType: kindOf(extension, buffer),
      sizeBytes: buffer.length,
      sha256: hashBuffer(buffer),
      createdAt: new Date().toISOString()
    };
  }

  async function importBase64(metadata, base64) {
    const fileName = safeFileName(metadata?.fileName);
    if (
      typeof base64 !== 'string' ||
      !base64 ||
      base64.length > Math.ceil(maxAttachmentBytes / 3) * 4 + 4 ||
      base64.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(base64)
    ) {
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
      mimeType:
        typeof metadata.mimeType === 'string' && metadata.mimeType.length <= 127 ? metadata.mimeType : MIME_TYPES[extension] || 'application/octet-stream',
      sizeBytes: buffer.length,
      sha256: digest,
      createdAt: new Date().toISOString()
    };
  }

  async function removeFile(metadata) {
    const target = attachmentPath(metadata);
    try {
      await fs.unlink(target);
      return true;
    } catch (error) {
      if (error.code === 'ENOENT') return false;
      throw error;
    }
  }

  return Object.freeze({
    addFile,
    resolvePath,
    sealFile,
    releaseFile,
    exportSealed,
    importSealed,
    putBack,
    readSound,
    readPdf,
    exportBase64,
    readImagePreview,
    readTextForSearch,
    readTextPreview,
    importBase64,
    importBytes,
    removeFile
  });
}

module.exports = { createNotesAttachmentStore, DEFAULT_MAX_ATTACHMENT_BYTES, MAX_TEXT_PREVIEW_CHARS };
