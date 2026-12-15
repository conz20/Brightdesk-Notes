'use strict';

const fs = require('node:fs/promises');
const fsConstants = require('node:fs').constants;
const path = require('node:path');

const DEFAULT_LIMITS = Object.freeze({
  maxFileBytes: 128 * 1024 * 1024,
  maxTotalBytes: 256 * 1024 * 1024,
  maxFiles: 10_000,
  maxEntries: 20_000,
  maxDepth: 32,
  copyBufferBytes: 64 * 1024
});

function nativePath(filePath) {
  const absolute = path.resolve(filePath);
  if (process.platform !== 'win32' || absolute.startsWith('\\\\?\\')) return absolute;
  if (absolute.startsWith('\\\\')) return '\\\\?\\UNC\\' + absolute.slice(2);
  return '\\\\?\\' + absolute;
}

function validatePortableSegment(segment) {
  if (typeof segment !== 'string' || !segment || segment === '.' || segment === '..') {
    throw new Error('The selected notebook contains an invalid path component.');
  }
  if (Buffer.byteLength(segment, 'utf8') > 255 ||
      /[\u0000-\u001f\u007f<>:"/\\|?*]/.test(segment) ||
      /[ .]$/.test(segment)) {
    throw new Error('A OneNote path is not portable across Windows, macOS and Linux.');
  }
  return segment;
}

function throwIfAborted(signal) {
  if (!signal?.aborted) return;
  const error = new Error('OneNote import staging was cancelled.');
  error.name = 'AbortError';
  throw error;
}

function getLimits(overrides = {}) {
  const limits = { ...DEFAULT_LIMITS, ...overrides };
  for (const key of Object.keys(DEFAULT_LIMITS)) {
    if (!Number.isSafeInteger(limits[key]) || limits[key] <= 0) {
      throw new TypeError('Invalid OneNote staging limit: ' + key);
    }
  }
  return limits;
}

async function openRegularFile(filePath, expectedStat) {
  const noFollow = typeof fsConstants.O_NOFOLLOW === 'number' ? fsConstants.O_NOFOLLOW : 0;
  const handle = await fs.open(nativePath(filePath), fsConstants.O_RDONLY | noFollow);
  try {
    const openedStat = await handle.stat();
    if (!openedStat.isFile()) throw new Error('Only regular OneNote files can be staged.');
    if (expectedStat &&
        ((expectedStat.dev && openedStat.dev !== expectedStat.dev) ||
         (expectedStat.ino && openedStat.ino !== expectedStat.ino))) {
      throw new Error('A selected OneNote file changed while it was being staged.');
    }
    return { handle, stat: openedStat };
  } catch (error) {
    await handle.close().catch(() => {});
    throw error;
  }
}

async function copyBoundedFile(sourcePath, destinationPath, expectedStat, limits, state, signal) {
  throwIfAborted(signal);
  const { handle: source, stat } = await openRegularFile(sourcePath, expectedStat);
  let destination;
  try {
    if (state.fileCount >= limits.maxFiles) {
      throw new Error('The selected notebook exceeds the file-count limit.');
    }
    if (stat.size > limits.maxFileBytes) {
      throw new Error('A OneNote section exceeds the per-file size limit.');
    }
    if (state.totalBytes + stat.size > limits.maxTotalBytes) {
      throw new Error('The selected notebook exceeds the aggregate size limit.');
    }

    await fs.mkdir(path.dirname(destinationPath), { recursive: true });
    destination = await fs.open(nativePath(destinationPath), 'wx', 0o600);
    const buffer = Buffer.allocUnsafe(limits.copyBufferBytes);
    let position = 0;

    while (true) {
      throwIfAborted(signal);
      const { bytesRead } = await source.read(buffer, 0, buffer.length, position);
      if (!bytesRead) break;
      position += bytesRead;
      if (position > limits.maxFileBytes || state.totalBytes + position > limits.maxTotalBytes) {
        throw new Error('The selected OneNote data exceeded its configured size limit while copying.');
      }
      let written = 0;
      while (written < bytesRead) {
        const result = await destination.write(buffer, written, bytesRead - written, position - bytesRead + written);
        if (!result.bytesWritten) throw new Error('A staged OneNote file could not be written completely.');
        written += result.bytesWritten;
      }
    }

    const finalStat = await source.stat();
    if (position !== stat.size || finalStat.size !== stat.size ||
        (stat.mtimeMs && finalStat.mtimeMs !== stat.mtimeMs)) {
      throw new Error('A OneNote file changed while it was being staged.');
    }
    state.totalBytes += position;
    state.fileCount += 1;
  } finally {
    await source.close().catch(() => {});
    if (destination) await destination.close().catch(() => {});
  }
}

async function prepareOneNoteInput(selectedPath, stagingParent, options = {}) {
  if (typeof selectedPath !== 'string' || !selectedPath.trim()) {
    throw new TypeError('Choose a local OneNote file first.');
  }
  if (typeof stagingParent !== 'string' || !stagingParent.trim()) {
    throw new TypeError('A private staging directory is required.');
  }
  throwIfAborted(options.signal);
  const limits = getLimits(options);
  const originalSelectedStat = await fs.lstat(nativePath(selectedPath));
  if (originalSelectedStat.isSymbolicLink() || !originalSelectedStat.isFile()) {
    throw new Error('The selected OneNote input must be a regular file; symbolic links are not allowed.');
  }
  const canonicalSelected = await fs.realpath(nativePath(selectedPath));
  const selectedStat = await fs.stat(canonicalSelected);

  const extension = path.extname(canonicalSelected).toLowerCase();
  if (!['.one', '.onetoc2', '.onepkg'].includes(extension)) {
    throw new Error('Choose a OneNote .one section, .onetoc2 notebook index or .onepkg notebook package.');
  }
  if (selectedStat.size > limits.maxFileBytes) {
    throw new Error('The selected OneNote file exceeds the per-file size limit.');
  }

  await fs.mkdir(stagingParent, { recursive: true, mode: 0o700 });
  const stagingRoot = await fs.mkdtemp(path.join(stagingParent, 'brightdesk-onenote-'));
  const state = { totalBytes: 0, fileCount: 0, sectionCount: 0, entryCount: 0 };
  let cleaned = false;
  const cleanup = async () => {
    if (cleaned) return;
    cleaned = true;
    await fs.rm(nativePath(stagingRoot), { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  };

  try {
    let relativeInputPath;
    if (extension === '.one' || extension === '.onepkg') {
      const fileName = validatePortableSegment(path.basename(canonicalSelected));
      relativeInputPath = fileName;
      await copyBoundedFile(
        canonicalSelected,
        path.join(stagingRoot, fileName),
        selectedStat,
        limits,
        state,
        options.signal
      );
      state.sectionCount = extension === '.one' ? 1 : 0;
    } else {
      const sourceRoot = await fs.realpath(path.dirname(canonicalSelected));
      const rootStat = await fs.lstat(sourceRoot);
      if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
        throw new Error('The selected OneNote notebook folder must be a real directory.');
      }
      relativeInputPath = path.relative(sourceRoot, canonicalSelected).split(path.sep).map(validatePortableSegment).join('/');
      const collisionKeys = new Set();

      async function walkDirectory(sourceDirectory, destinationDirectory, relativeDirectory, depth) {
        throwIfAborted(options.signal);
        if (depth > limits.maxDepth) {
          throw new Error('The selected notebook exceeds the directory-depth limit.');
        }
        const entries = await fs.readdir(nativePath(sourceDirectory), { withFileTypes: true });
        throwIfAborted(options.signal);
        entries.sort((left, right) => left.name.localeCompare(right.name, 'en'));
        for (const entry of entries) {
          throwIfAborted(options.signal);
          state.entryCount += 1;
          if (state.entryCount > limits.maxEntries) {
            throw new Error('The selected notebook exceeds the directory-entry limit.');
          }
          const name = validatePortableSegment(entry.name);
          const sourceEntryPath = path.join(sourceDirectory, name);
          const relativePath = relativeDirectory ? relativeDirectory + '/' + name : name;
          const destinationEntryPath = path.join(destinationDirectory, name);
          const collisionKey = relativePath.toLowerCase();
          if (collisionKeys.has(collisionKey)) {
            throw new Error('The selected notebook contains a case-insensitive path collision.');
          }
          collisionKeys.add(collisionKey);

          const entryStat = await fs.lstat(nativePath(sourceEntryPath));
          if (entryStat.isSymbolicLink()) {
            throw new Error('OneNote notebook folders containing symbolic links are not allowed.');
          }
          if (entryStat.isDirectory()) {
            await fs.mkdir(nativePath(destinationEntryPath), { recursive: true, mode: 0o700 });
            await walkDirectory(sourceEntryPath, destinationEntryPath, relativePath, depth + 1);
            continue;
          }
          if (!entryStat.isFile()) {
            throw new Error('OneNote notebook folders may contain only regular files and directories.');
          }

          const fileExtension = path.extname(name).toLowerCase();
          if (!['.one', '.onetoc2'].includes(fileExtension)) continue;
          await copyBoundedFile(sourceEntryPath, destinationEntryPath, entryStat, limits, state, options.signal);
          if (fileExtension === '.one') state.sectionCount += 1;
        }
      }

      await walkDirectory(sourceRoot, stagingRoot, '', 0);
      const stagedToc = path.join(stagingRoot, ...relativeInputPath.split('/'));
      try {
        const stagedTocStat = await fs.stat(nativePath(stagedToc));
        if (!stagedTocStat.isFile()) throw new Error('invalid table of contents file');
      } catch {
        throw new Error('The selected .onetoc2 file could not be staged.');
      }
      if (state.sectionCount < 1) {
        throw new Error('The selected notebook does not contain any .one section files.');
      }
    }

    return Object.freeze({
      format: extension === '.one' ? 'section' : 'notebook',
      rootPath: stagingRoot,
      relativeInputPath,
      inputPath: path.join(stagingRoot, ...relativeInputPath.split('/')),
      fileCount: state.fileCount,
      totalBytes: state.totalBytes,
      cleanup
    });
  } catch (error) {
    await cleanup().catch(() => {});
    throw error;
  }
}

module.exports = { DEFAULT_LIMITS, prepareOneNoteInput, validatePortableSegment };
