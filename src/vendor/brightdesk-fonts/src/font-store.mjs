import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { validateDownloadIndex } from './download-index.mjs';
import { officialSourceFor } from './official-sources.mjs';

const RECORD = 'brightdesk-font.json';
const LICENCE = 'LICENSE.txt';
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_LICENCE_BYTES = 1024 * 1024;
const MAX_INDEX_BYTES = 32 * 1024 * 1024;

export function fontError(message, code, cause) {
  return Object.assign(new Error('Brightdesk Fonts: ' + message, { cause }), { code });
}

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const faceFileName = file => `${file.face.id}.${file.format}`;

/** Download bytes with no redirects, a hard size limit and a time limit. */
async function fetchBytes(fetchImpl, url, { maxBytes, signal, timeoutMs, onBytes }) {
  const timeout = AbortSignal.timeout(timeoutMs);
  const unreachable = error => signal?.aborted
    ? fontError('the download was cancelled.', 'FONT_DOWNLOAD_CANCELLED', error)
    : fontError('the official font source could not be reached. Fonts already on this computer still work.', 'FONT_OFFLINE', error);
  let response;
  try {
    response = await fetchImpl(url, { redirect: 'error', credentials: 'omit', signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
  } catch (error) {
    throw unreachable(error);
  }
  if (!response.ok || !response.body) throw fontError(`the official source answered with status ${response.status}.`, 'FONT_DOWNLOAD_FAILED');
  const chunks = [];
  let total = 0;
  try {
    for await (const chunk of response.body) {
      total += chunk.length;
      if (total > maxBytes) throw fontError('the download is larger than expected and was rejected.', 'FONT_INTEGRITY');
      chunks.push(chunk);
      onBytes?.(chunk.length);
    }
  } catch (error) {
    throw error.code === 'FONT_INTEGRITY' ? error : unreachable(error);
  }
  return Buffer.concat(chunks);
}

/**
 * A folder on this computer holding verified, downloaded fonts. Reading from it
 * never uses the network. A family appears only once every file and its licence
 * have passed their checksums.
 */
export function createFontStore({ rootDir, fetchImpl = globalThis.fetch, timeoutMs = 120_000 } = {}) {
  if (typeof rootDir !== 'string' || !path.isAbsolute(rootDir)) throw new TypeError('Brightdesk Fonts: rootDir must be an absolute path.');
  const familiesDir = path.join(rootDir, 'families');
  const indexPath = path.join(rootDir, 'catalogue', 'download-index.json');
  const pending = new Map();

  function familyDir(id) {
    if (!ID.test(id ?? '')) throw fontError('invalid font family ID.', 'FONT_UNKNOWN');
    return path.join(familiesDir, id);
  }

  /** Read a family's record, or null when it is missing or incomplete. */
  async function get(id) {
    const directory = familyDir(id);
    try {
      const record = JSON.parse(await fs.readFile(path.join(directory, RECORD), 'utf8'));
      if (record?.schemaVersion !== 1 || record.id !== id || !Array.isArray(record.files) || record.files.length === 0) return null;
      for (const file of record.files) {
        if (!ID.test(file.face?.id ?? '') || !['ttf', 'otf'].includes(file.format)) return null;
        const info = await fs.lstat(path.join(directory, faceFileName(file)));
        if (!info.isFile() || info.size !== file.size) return null;
      }
      return (await fs.lstat(path.join(directory, LICENCE))).isFile() ? record : null;
    } catch {
      return null;
    }
  }

  /** Fetch one font file from its official source and check it before anyone can use it. */
  async function fetchFile(family, file, { signal, onBytes } = {}) {
    officialSourceFor(file.url);
    const bytes = await fetchBytes(fetchImpl, file.url, { maxBytes: file.size, signal, timeoutMs, onBytes });
    if (bytes.length !== file.size || sha256(bytes) !== file.sha256) {
      throw fontError(`${family.family} did not match its checksum and was rejected.`, 'FONT_INTEGRITY');
    }
    return bytes;
  }

  async function writeFamily(family, { signal, onProgress }) {
    const totalBytes = family.files.reduce((sum, file) => sum + file.size, 0);
    let receivedBytes = 0;
    const target = familyDir(family.id);
    const staging = path.join(familiesDir, `.staging-${randomUUID()}`);
    await fs.mkdir(staging, { recursive: true });
    try {
      officialSourceFor(family.license.textUrl);
      const licence = await fetchBytes(fetchImpl, family.license.textUrl, { maxBytes: MAX_LICENCE_BYTES, signal, timeoutMs });
      if (sha256(licence) !== family.license.textSha256) {
        throw fontError(`the licence for ${family.family} does not match the reviewed text.`, 'FONT_INTEGRITY');
      }
      await fs.writeFile(path.join(staging, LICENCE), licence);

      for (const file of family.files) {
        const bytes = await fetchFile(family, file, {
          signal, onBytes: count => { receivedBytes += count; onProgress?.({ id: family.id, receivedBytes, totalBytes }); }
        });
        await fs.writeFile(path.join(staging, faceFileName(file)), bytes);
      }
      const record = { ...structuredClone(family), schemaVersion: 1, downloadedAt: new Date().toISOString() };
      await fs.writeFile(path.join(staging, RECORD), JSON.stringify(record, null, 2) + '\n');

      const previous = path.join(familiesDir, `.previous-${randomUUID()}`);
      const replaced = await fs.rename(target, previous).then(() => true, error => {
        if (error.code === 'ENOENT') return false;
        throw error;
      });
      try {
        await fs.rename(staging, target);
      } catch (error) {
        if (replaced) await fs.rename(previous, target);
        throw error;
      }
      if (replaced) await fs.rm(previous, { recursive: true, force: true });
      return record;
    } finally {
      await fs.rm(staging, { recursive: true, force: true });
    }
  }

  /** Read one face, re-checking its SHA-256 so damaged files are never used. */
  async function readFace(id, faceId) {
    const record = await get(id);
    const file = record?.files.find(item => item.face.id === faceId);
    if (!file) throw fontError('that font is not downloaded on this computer.', 'FONT_NOT_READY');
    const bytes = await fs.readFile(path.join(familyDir(id), faceFileName(file)));
    if (sha256(bytes) !== file.sha256) throw fontError(`${record.family} is damaged. Download it again to repair it.`, 'FONT_INTEGRITY');
    return bytes;
  }

  return {
    rootDir,
    get,
    readFace,
    fetchFile,

    /** List complete downloaded families. Works offline. */
    async list() {
      const entries = await fs.readdir(familiesDir, { withFileTypes: true }).catch(error => {
        if (error.code === 'ENOENT') return [];
        throw error;
      });
      const ids = entries.filter(entry => entry.isDirectory() && ID.test(entry.name)).map(entry => entry.name).sort();
      return (await Promise.all(ids.map(get))).filter(Boolean);
    },

    /** Download one family from its official source, verify it, then add it. */
    download(family, options = {}) {
      const active = pending.get(family.id);
      if (active) return active;
      const task = writeFamily(family, options).finally(() => pending.delete(family.id));
      pending.set(family.id, task);
      return task;
    },

    async remove(id) {
      const directory = familyDir(id);
      if (!(await get(id))) return false;
      await fs.rm(directory, { recursive: true, force: true });
      return true;
    },

    /** Verified file paths, for the operating-system installer only. */
    async facePaths(id) {
      const record = await get(id);
      if (!record) throw fontError('that font is not downloaded on this computer.', 'FONT_NOT_READY');
      return Promise.all(record.files.map(async file => {
        await readFace(id, file.face.id);
        return { path: path.join(familyDir(id), faceFileName(file)), format: file.format, faceId: file.face.id, fullName: file.fullName || record.family };
      }));
    },

    async licenseText(id) {
      if (!(await get(id))) throw fontError('that font is not downloaded on this computer.', 'FONT_NOT_READY');
      return fs.readFile(path.join(familyDir(id), LICENCE), 'utf8');
    },

    /** The last valid downloaded catalogue, or null. Works offline. */
    async readCachedIndex() {
      try { return validateDownloadIndex(JSON.parse(await fs.readFile(indexPath, 'utf8'))); } catch { return null; }
    },

    /** Fetch a newer catalogue. Any failure leaves the current one in place. */
    async refreshIndex(url, { currentVersion = 0, signal } = {}) {
      const bytes = await fetchBytes(fetchImpl, url, { maxBytes: MAX_INDEX_BYTES, signal, timeoutMs });
      let index;
      try { index = validateDownloadIndex(JSON.parse(bytes.toString('utf8'))); } catch (error) {
        throw fontError('the updated catalogue failed its checks, so the current one was kept.', 'FONT_CATALOGUE_INVALID', error);
      }
      if (index.catalogueVersion <= currentVersion) return { updated: false, catalogueVersion: currentVersion };
      await fs.mkdir(path.dirname(indexPath), { recursive: true });
      const temporary = `${indexPath}.${randomUUID()}`;
      await fs.writeFile(temporary, bytes);
      await fs.rename(temporary, indexPath);
      return { updated: true, catalogueVersion: index.catalogueVersion };
    }
  };
}
