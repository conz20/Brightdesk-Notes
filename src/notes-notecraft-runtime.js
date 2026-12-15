'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { createNoteCraftImportPlan } = require('./notes-notecraft-import');

const NOTECRAFT_FORMAT_PROFILE = Object.freeze({
  id: 'notecraft-folder-v0',
  version: 0,
  status: 'unstable',
  specStatus: 'draft',
  specReviewed: '2026-10-17',
  upstreamCommit: 'fd03158e08450f15862ede653af6d45a93780967',
  hasEmbeddedVersionMarker: false
});

const DEFAULT_LIMITS = Object.freeze({
  maxNodes: 10000,
  maxDepth: 32,
  maxPageBytes: 50 * 1024 * 1024,
  maxAttachmentBytes: 10 * 1024 * 1024,
  maxTotalBytes: 512 * 1024 * 1024,
  maxEntriesPerDirectory: 5000,
  maxMetadataBytes: 64 * 1024,
  maxWarnings: 100
});

const VALID_KINDS = new Set(['notebook', 'section-group', 'section']);
const VALID_FORMATS = new Map([
  ['html', 'html'],
  ['cmgfm', 'cmgfm'],
  ['markdown', 'cmgfm'],
  ['md', 'cmgfm'],
  ['gfm', 'cmgfm'],
  ['commonmark', 'cmgfm']
]);
const VALID_COLOURS = new Set(['purple', 'blue', 'teal', 'green', 'yellow', 'orange', 'red', 'magenta', 'gray']);
const ATTACHMENT_NAME = /^[A-Za-z0-9._-]{1,80}$/;
const NODE_ID = /^[a-f0-9]{20}$/i;
const WINDOWS_RESERVED = /^(?:CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])(?:\..*)?$/i;
const KNOWN_NODE_KEYS = new Set(['kind', 'title', 'id', 'order', 'format', 'color', 'protected', 'created', 'updated']);
const IMPORTABLE_ATTACHMENT_EXTENSIONS = new Set(['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'txt', 'md', 'docx', 'xlsx', 'pptx', 'csv', 'json', 'zip']);
const MAX_NOTECRAFT_IMPORT_PAGE_BYTES = 10 * 1024 * 1024;
const MAX_NOTECRAFT_IMPORT_MARKDOWN_BYTES = 2 * 1024 * 1024;
const MAX_NOTECRAFT_IMPORT_TOTAL_PAGE_BYTES = 50 * 1024 * 1024;
const MAX_NOTECRAFT_IMPORT_TOTAL_ATTACHMENT_BYTES = 25 * 1024 * 1024;

function abortError() {
  const error = new Error('NoteCraft inspection was cancelled.');
  error.name = 'AbortError';
  return error;
}

function throwIfAborted(signal) {
  if (signal?.aborted) throw abortError();
}

function fail(message) {
  throw new Error(message);
}

function validateComponent(name, label = 'NoteCraft folder name') {
  if (typeof name !== 'string' || !name || name.length > 255 ||
      name === '.' || name === '..' || name.startsWith('~') ||
      name !== name.trim() || name.endsWith('.') ||
      /["*:?<>|/\\\x00-\x1f\x7f]/.test(name) ||
      WINDOWS_RESERVED.test(name) ||
      name.toLowerCase() === 'desktop.ini' ||
      name.toLowerCase() === '.lock' ||
      name.toLowerCase().includes('_vti_')) {
    fail(label + ' is not portable across Windows, macOS and Linux.');
  }
  return name;
}

function relativePath(parent, child) {
  return parent ? parent + '/' + child : child;
}

function insideRoot(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
}

function assertSameFile(before, after, label) {
  if (!after.isFile() || before.size !== after.size ||
      (before.dev !== undefined && after.dev !== undefined && before.dev !== after.dev) ||
      (before.ino !== undefined && after.ino !== undefined && before.ino !== after.ino) ||
      (before.mtimeMs !== undefined && after.mtimeMs !== undefined && before.mtimeMs !== after.mtimeMs)) {
    fail(label + ' changed while NoteCraft was being inspected.');
  }
}

async function safeLstat(filePath, rootRealPath, relative, label) {
  const stat = await fs.lstat(filePath);
  if (stat.isSymbolicLink()) {
    fail('Symbolic links are not allowed in NoteCraft imports: ' + relative);
  }
  const resolved = await fs.realpath(filePath);
  if (!insideRoot(rootRealPath, resolved)) {
    fail('A NoteCraft path resolves outside the selected notebook: ' + relative);
  }
  if (stat.isDirectory() || stat.isFile()) return stat;
  fail('Unsupported filesystem entry in NoteCraft notebook: ' + relative + ' (' + label + ').');
}

function incompleteUtf8TailLength(buffer) {
  let start = buffer.length - 1;
  while (start >= 0 && (buffer[start] & 0xc0) === 0x80) start -= 1;
  if (start < 0) return 0;

  const lead = buffer[start];
  const expected = lead >= 0xc2 && lead <= 0xdf ? 2
    : lead >= 0xe0 && lead <= 0xef ? 3
      : lead >= 0xf0 && lead <= 0xf4 ? 4 : 0;
  if (!expected) return 0;

  const present = buffer.length - start;
  if (present >= expected) return 0;
  if (present > 1) {
    const second = buffer[start + 1];
    if ((lead === 0xe0 && second < 0xa0) ||
        (lead === 0xed && second >= 0xa0) ||
        (lead === 0xf0 && second < 0x90) ||
        (lead === 0xf4 && second > 0x8f)) return 0;
  }
  return present;
}

function decodeUtf8Prefix(buffer, truncated, relative) {
  const trim = truncated ? incompleteUtf8TailLength(buffer) : 0;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(
      trim ? buffer.subarray(0, buffer.length - trim) : buffer
    );
  } catch {
    fail('The NoteCraft metadata or page preview contains invalid UTF-8: ' + relative);
  }
}

async function readTextHead(filePath, stat, rootRealPath, relative, maxBytes) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    fail('The NoteCraft metadata read limit is invalid: ' + relative);
  }
  const resolved = await fs.realpath(filePath);
  if (!insideRoot(rootRealPath, resolved)) fail('A NoteCraft metadata path leaves the selected notebook.');
  const handle = await fs.open(filePath, 'r');
  try {
    const opened = await handle.stat();
    assertSameFile(stat, opened, relative);
    const length = Math.min(opened.size, maxBytes);
    const buffer = Buffer.alloc(length);
    if (length) await handle.read(buffer, 0, length, 0);
    assertSameFile(opened, await handle.stat(), relative);
    return decodeUtf8Prefix(buffer, opened.size > length, relative);
  } finally {
    await handle.close();
  }
}

function stripTomlComment(line) {
  let quoted = false, escaped = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (escaped) { escaped = false; continue; }
    if (quoted && char === '\\') { escaped = true; continue; }
    if (char === '"') { quoted = !quoted; continue; }
    if (!quoted && char === '#') return line.slice(0, index);
  }
  if (quoted) fail('A NoteCraft _node.toml line contains an unterminated string.');
  return line;
}

function parseTomlValue(source, key) {
  const value = source.trim();
  if (!value) fail('NoteCraft _node.toml has an empty value for ' + key + '.');
  if (value.startsWith('"')) {
    try {
      const parsed = JSON.parse(value);
      if (typeof parsed !== 'string') throw new Error('not a string');
      return parsed;
    } catch {
      fail('NoteCraft _node.toml has an invalid quoted value for ' + key + '.');
    }
  }
  if (/^(?:true|false)$/.test(value)) return value === 'true';
  if (/^(?:0|[1-9]\d*)$/.test(value)) return Number(value);
  fail('NoteCraft _node.toml uses an unsupported value for ' + key + '.');
}


function captureOpaqueMetadata(values, knownKeys, label) {
  const entries = Object.entries(values).filter(([key]) => !knownKeys.has(key));
  if (entries.length > MAX_OPAQUE_METADATA_KEYS) {
    fail('The NoteCraft ' + label + ' contains too many unrecognised metadata fields to preserve safely.');
  }
  const preserved = {};
  let byteCount = 0;
  for (const [key, value] of entries) {
    if (!/^[A-Za-z_][A-Za-z0-9_.-]{0,63}$/.test(key)) {
      fail('The NoteCraft ' + label + ' contains an unsupported metadata key.');
    }
    if (typeof value !== 'string' && typeof value !== 'boolean' &&
        !(Number.isSafeInteger(value) && value >= 0 && value <= 0xffffffff)) {
      fail('The NoteCraft ' + label + ' contains a metadata value that cannot be preserved safely: ' + key);
    }
    if (typeof value === 'string' &&
        (value.length > MAX_OPAQUE_METADATA_VALUE_LENGTH || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value))) {
      fail('The NoteCraft ' + label + ' metadata value is too large or contains control characters: ' + key);
    }
    byteCount += Buffer.byteLength(key, 'utf8') +
      Buffer.byteLength(String(value), 'utf8');
    if (byteCount > MAX_OPAQUE_METADATA_BYTES) {
      fail('The NoteCraft ' + label + ' metadata exceeds the 16 KB round-trip preservation limit.');
    }
    preserved[key] = value;
  }
  return preserved;
}

function parseNodeToml(source, folderName) {
  const values = Object.create(null);
  for (const [index, original] of source.replace(/^\uFEFF/, '').split(/\r?\n/).entries()) {
    const line = stripTomlComment(original).trim();
    if (!line) continue;
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_-]*)\s*=\s*(.+)$/);
    if (!match) fail('NoteCraft _node.toml contains an unsupported line ' + (index + 1) + '.');
    if (Object.prototype.hasOwnProperty.call(values, match[1])) {
      fail('NoteCraft _node.toml repeats the key ' + match[1] + '.');
    }
    values[match[1]] = parseTomlValue(match[2], match[1]);
  }

  const kind = values.kind;
  if (!VALID_KINDS.has(kind)) fail('NoteCraft _node.toml is missing a supported kind.');
  const id = values.id;
  if (typeof id !== 'string' || !NODE_ID.test(id)) fail('A NoteCraft notebook, group or section has a missing or invalid ID: ' + folderName);
  const order = values.order === undefined ? 0 : values.order;
  if (!Number.isSafeInteger(order) || order < 0 || order > 0xffffffff) {
    fail('A NoteCraft node has an invalid order value: ' + folderName);
  }
  const title = values.title === undefined ? folderName : values.title;
  if (typeof title !== 'string' || !title.trim() || title.length > 200) {
    fail('A NoteCraft node has an invalid title: ' + folderName);
  }
  let format = null;
  if (values.format !== undefined) {
    if (typeof values.format !== 'string' || !VALID_FORMATS.has(values.format.toLowerCase())) {
      fail('A NoteCraft node uses an unsupported page format: ' + folderName);
    }
    format = VALID_FORMATS.get(values.format.toLowerCase());
  }
  if (values.protected !== undefined && typeof values.protected !== 'boolean') {
    fail('A NoteCraft protected-section flag is invalid: ' + folderName);
  }
  const rawNodeMetadata = captureOpaqueMetadata(values, KNOWN_NODE_KEYS, 'node metadata');
  return {
    kind, id: id.toLowerCase(), title: title.trim(), order, format,
    color: values.color || null,
    protected: values.protected === true,
    createdAt: typeof values.created === 'string' ? values.created : null,
    updatedAt: typeof values.updated === 'string' ? values.updated : null,
    rawNodeMetadata,
    unknownKeys: Object.keys(rawNodeMetadata)
  };
}

function decodeEntities(value) {
  return String(value || '').replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt);/gi, (_match, entity) => {
    const lower = entity.toLowerCase();
    if (lower === 'amp') return '&';
    if (lower === 'quot') return '"';
    if (lower === 'apos') return "'";
    if (lower === 'lt') return '<';
    if (lower === 'gt') return '>';
    const code = lower.startsWith('#x') ? parseInt(lower.slice(2), 16) : parseInt(lower.slice(1), 10);
    return Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : _match;
  });
}

function parseHtmlPageMetadata(source) {
  const metadata = Object.create(null);
  for (const match of source.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = Object.create(null);
    for (const attr of match[0].matchAll(/([A-Za-z_:][A-Za-z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>\x60]+))/g)) {
      attrs[attr[1].toLowerCase()] = decodeEntities(attr[2] ?? attr[3] ?? attr[4] ?? '');
    }
    const name = (attrs.name || '').toLowerCase();
    if (name.startsWith('notecraft:')) metadata[name.slice('notecraft:'.length)] = attrs.content || '';
  }
  const titleMatch = source.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i);
  if (titleMatch) metadata.title = decodeEntities(titleMatch[1].replace(/<[^>]*>/g, '').trim());
  return metadata;
}

function parseFrontMatter(source) {
  const text = source.replace(/^\uFEFF/, '');
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) return Object.create(null);
  const values = Object.create(null);
  for (const line of match[1].split(/\r?\n/)) {
    const entry = line.match(/^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$/);
    if (!entry) continue;
    let value = entry[2].trim();
    if (value.startsWith('"') && value.endsWith('"')) {
      try { value = JSON.parse(value); }
      catch { fail('A NoteCraft Markdown page has invalid quoted front matter.'); }
    } else if (value.startsWith("'") && value.endsWith("'")) {
      value = value.slice(1, -1).replace(/''/g, "'");
    }
    values[entry[1]] = value;
  }
  return values;
}

function parsePageMetadata(source, contentFile, folderName) {
  const raw = contentFile === 'index.html' ? parseHtmlPageMetadata(source) : parseFrontMatter(source);
  const id = raw.id;
  if (typeof id !== 'string' || !NODE_ID.test(id)) fail('A NoteCraft page has a missing or invalid ID: ' + folderName);
  const order = raw.order === undefined || raw.order === '' ? 0 : Number(raw.order);
  if (!Number.isSafeInteger(order) || order < 0 || order > 0xffffffff) {
    fail('A NoteCraft page has an invalid order value: ' + folderName);
  }
  const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Untitled page';
  if (title.length > 200) fail('A NoteCraft page title is too long: ' + folderName);
  const knownMetadata = new Set(['id', 'title', 'order', 'created', 'updated']);
  const rawPageMetadata = captureOpaqueMetadata(raw, knownMetadata, 'page metadata');
  const unmappedMetadataKeys = Object.keys(rawPageMetadata);
  return {
    kind: 'page',
    id: id.toLowerCase(),
    title,
    order,
    format: contentFile === 'index.html' ? 'html' : 'cmgfm',
    contentFile,
    createdAt: raw.created || null,
    updatedAt: raw.updated || null,
    rawPageMetadata,
    unmappedMetadataKeys
  };
}

function allowedChild(parentKind, childKind) {
  if (parentKind === 'notebook') return ['section-group', 'section', 'page'].includes(childKind);
  if (parentKind === 'section-group') return ['section-group', 'section', 'page'].includes(childKind);
  if (parentKind === 'section') return childKind === 'page';
  if (parentKind === 'page') return childKind === 'page';
  return false;
}

function hiddenName(name) {
  return name.startsWith('.');
}

async function inspectNoteCraftNotebook(options = {}) {
  const selectedPath = options.selectedPath;
  if (typeof selectedPath !== 'string' || !selectedPath.trim() || !path.isAbsolute(selectedPath)) {
    throw new TypeError('An absolute NoteCraft notebook folder path is required.');
  }
  throwIfAborted(options.signal);

  const limits = { ...DEFAULT_LIMITS, ...(options.limits || {}) };
  for (const [key, value] of Object.entries(limits)) {
    if (!Number.isSafeInteger(value) || value < 1 || value > 1024 * 1024 * 1024) {
      throw new TypeError('The NoteCraft preview limit ' + key + ' is invalid.');
    }
  }

  const rootStat = await fs.lstat(selectedPath);
  if (rootStat.isSymbolicLink()) fail('The selected NoteCraft notebook folder cannot be a symbolic link.');
  if (!rootStat.isDirectory()) fail('Choose a NoteCraft notebook folder.');
  const rootRealPath = await fs.realpath(selectedPath);
  const rootName = path.basename(rootRealPath);
  const warnings = [];
  let truncatedWarnings = 0;
  const addWarning = (code, message, relative = '') => {
    if (warnings.length < limits.maxWarnings) warnings.push({ code, message, path: relative });
    else truncatedWarnings += 1;
  };
  addWarning(
    'unstable_format',
    'NoteCraft folder format 0 is an unstable draft. The folder has no embedded format-version marker; this preview uses the reviewed draft specification.'
  );

  const state = {
    nodes: 0,
    sections: 0,
    sectionGroups: 0,
    pages: 0,
    nestedPages: 0,
    attachments: 0,
    attachmentBytes: 0,
    oversizedAttachments: 0,
    totalBytes: 0,
    hiddenEntries: 0,
    unknownFiles: 0,
    ids: new Map()
  };

  const accountBytes = (bytes, label) => {
    if (!Number.isSafeInteger(bytes) || bytes < 0) fail('A NoteCraft file has an invalid size: ' + label);
    state.totalBytes += bytes;
    if (state.totalBytes > limits.maxTotalBytes) fail('The NoteCraft notebook exceeds the configured total inspection size limit.');
  };

  async function inspectFile(directory, name, relative, maxBytes, label) {
    const target = path.join(directory, name);
    const stat = await safeLstat(target, rootRealPath, relative, label);
    if (!stat.isFile()) fail('A NoteCraft ' + label + ' is not a regular file: ' + relative);
    accountBytes(stat.size, relative);
    if (stat.size > maxBytes) fail('The ' + label + ' exceeds the NoteCraft preview limit: ' + relative);
    const source = await readTextHead(target, stat, rootRealPath, relative, Math.min(maxBytes, limits.maxMetadataBytes));
    return { stat, source };
  }

  async function listDirectory(directory, relative) {
    const entries = await fs.readdir(directory, { withFileTypes: true });
    if (entries.length > limits.maxEntriesPerDirectory) {
      fail('A NoteCraft folder has too many entries: ' + (relative || '.'));
    }
    const seen = new Map();
    for (const entry of entries) {
      const normalised = entry.name.normalize('NFC').toLowerCase();
      if (seen.has(normalised)) {
        fail('Two NoteCraft entries differ only by case or Unicode normalisation: ' + relativePath(relative, entry.name));
      }
      seen.set(normalised, entry.name);
    }
    return entries;
  }

  function registerNode(node, relative, parentKind) {
    state.nodes += 1;
    if (state.nodes > limits.maxNodes) fail('The NoteCraft notebook exceeds the configured node limit.');
    if (state.ids.has(node.id)) {
      fail('Duplicate NoteCraft ID ' + node.id + ' is used at both ' + state.ids.get(node.id) + ' and ' + relative + '.');
    }
    state.ids.set(node.id, relative);
    if (node.kind === 'section') state.sections += 1;
    else if (node.kind === 'section-group') state.sectionGroups += 1;
    else if (node.kind === 'page') {
      state.pages += 1;
      if (parentKind === 'page') state.nestedPages += 1;
    }
  }

  async function inspectAttachments(directory, pageRelative) {
    const assetsDirectory = path.join(directory, 'assets');
    let stat;
    try { stat = await fs.lstat(assetsDirectory); }
    catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
    if (stat.isSymbolicLink()) fail('Symbolic-link attachment folders are not allowed: ' + relativePath(pageRelative, 'assets'));
    if (!stat.isDirectory()) fail('A NoteCraft assets entry is not a folder: ' + relativePath(pageRelative, 'assets'));
    const assets = await listDirectory(assetsDirectory, relativePath(pageRelative, 'assets'));
    const result = [];
    for (const entry of assets) {
      throwIfAborted(options.signal);
      if (hiddenName(entry.name)) {
        state.hiddenEntries += 1;
        continue;
      }
      validateComponent(entry.name, 'NoteCraft attachment filename');
      if (!ATTACHMENT_NAME.test(entry.name)) {
        fail('A NoteCraft attachment filename contains unsupported characters: ' + relativePath(pageRelative, 'assets/' + entry.name));
      }
      const relative = relativePath(pageRelative, 'assets/' + entry.name);
      const filePath = path.join(assetsDirectory, entry.name);
      const fileStat = await safeLstat(filePath, rootRealPath, relative, 'attachment');
      if (!fileStat.isFile()) fail('Subfolders are not allowed inside a NoteCraft page assets folder: ' + relative);
      accountBytes(fileStat.size, relative);
      state.attachments += 1;
      state.attachmentBytes += fileStat.size;
      const extension = path.extname(entry.name).slice(1).toLowerCase();
      const supportedType = IMPORTABLE_ATTACHMENT_EXTENSIONS.has(extension);
      const supportedSize = fileStat.size <= limits.maxAttachmentBytes;
      const supported = supportedType && supportedSize;
      if (!supportedSize) {
        state.oversizedAttachments += 1;
        addWarning('attachment_too_large',
          'This attachment exceeds Brightdesk Notes’ current 10 MB per-file limit and cannot be imported.',
          relative);
      } else if (!supportedType) {
        addWarning('attachment_unsupported_type',
          'This attachment type is not currently supported by the Brightdesk Notes attachment importer.',
          relative);
      }
      result.push({
        fileName: entry.name,
        relativePath: relative,
        sizeBytes: fileStat.size,
        sourceMtimeMs: fileStat.mtimeMs,
        supportedByBrightdesk: supported
      });
    }
    return result;
  }

  async function inspectNode(directory, relative, parentKind, depth, isRoot = false) {
    throwIfAborted(options.signal);
    if (depth > limits.maxDepth) fail('The NoteCraft notebook exceeds Brightdesk Notes’ 32-level hierarchy limit: ' + relative);
    const folderName = path.basename(directory);
    if (!isRoot) validateComponent(folderName);
    const entries = await listDirectory(directory, relative);
    const names = new Set(entries.map(entry => entry.name));
    const mdExists = names.has('index.md');
    const htmlExists = names.has('index.html');
    const hasPageContent = mdExists || htmlExists;
    const tomlExists = names.has('_node.toml');
    let node;

    if (hasPageContent) {
      const contentFile = htmlExists ? 'index.html' : 'index.md';
      if (mdExists && htmlExists) {
        const alternatePath = path.join(directory, 'index.md');
        const alternateRelative = relativePath(relative, 'index.md');
        const alternateStat = await safeLstat(alternatePath, rootRealPath, alternateRelative, 'alternate page file');
        if (!alternateStat.isFile()) fail('The alternate NoteCraft Markdown page is not a regular file: ' + alternateRelative);
        if (alternateStat.size > limits.maxPageBytes) {
          fail('The alternate NoteCraft page file exceeds the preview limit: ' + alternateRelative);
        }
        accountBytes(alternateStat.size, alternateRelative);
        addWarning('ambiguous_page_format', 'Both index.html and index.md exist; NoteCraft itself uses index.html for this page.', relative);
      }
      const item = await inspectFile(directory, contentFile, relativePath(relative, contentFile), limits.maxPageBytes, 'page file');
      node = parsePageMetadata(item.source, contentFile, folderName);
      if (node.unmappedMetadataKeys.length) {
        addWarning('unmapped_page_metadata',
          'This page contains NoteCraft metadata fields that are not mapped into the Brightdesk Notes page model: ' +
          node.unmappedMetadataKeys.join(', ') + '. The original source file remains unchanged.',
          relative);
      }
      node.contentBytes = item.stat.size;
      node.sourceMtimeMs = item.stat.mtimeMs;
      node.attachments = await inspectAttachments(directory, relative);
      if (tomlExists) {
        await inspectFile(directory, '_node.toml', relativePath(relative, '_node.toml'), 16 * 1024, 'page metadata file');
        addWarning('page_has_node_toml', 'This page also contains _node.toml; NoteCraft identifies the folder as a page from index.html or index.md.', relative);
      }
    } else {
      if (!tomlExists) {
        if (isRoot) fail('The root folder must contain a notebook _node.toml.');
        addWarning('ignored_folder', 'This folder has no NoteCraft node file and is not imported.', relative);
        return null;
      }
      const item = await inspectFile(directory, '_node.toml', relativePath(relative, '_node.toml'), 16 * 1024, 'node metadata file');
      node = parseNodeToml(item.source, folderName);
      if (node.protected || names.has('_protected.ncsafe') || names.has('_protected.open')) {
        fail('Password-protected NoteCraft sections are not supported by this import adapter: ' + relative);
      }
      if (node.unknownKeys.length) {
        addWarning('unknown_node_metadata', 'Unknown NoteCraft node metadata is carried through as opaque values and is not interpreted by Brightdesk.', relative);
      }
    }

    if (isRoot && node.kind !== 'notebook') {
      fail('The root folder must contain a notebook _node.toml with kind = "notebook".');
    }
    if (!isRoot && parentKind && !allowedChild(parentKind, node.kind)) {
      fail('A NoteCraft ' + node.kind + ' is not allowed below a ' + parentKind + ': ' + relative);
    }
    registerNode(node, relative, parentKind);

    const childDirectories = [];
    for (const entry of entries) {
      throwIfAborted(options.signal);
      if (hiddenName(entry.name)) {
        state.hiddenEntries += 1;
        continue;
      }
      if (entry.name === 'assets') {
        if (!hasPageContent) addWarning('assets_outside_page', 'An assets folder outside a page is not included in this preview.', relativePath(relative, 'assets'));
        continue;
      }
      const childPath = path.join(directory, entry.name);
      const childRelative = relativePath(relative, entry.name);
      const childStat = await safeLstat(childPath, rootRealPath, childRelative, 'notebook entry');
      if (childStat.isDirectory()) {
        childDirectories.push({ name: entry.name, path: childPath, relative: childRelative });
      } else if (childStat.isFile()) {
        const known = hasPageContent
          ? ['index.html', 'index.md', '_node.toml'].includes(entry.name)
          : ['_node.toml'].includes(entry.name);
        if (entry.name === '_protected.ncsafe' || entry.name === '_protected.open') {
          fail('Password-protected NoteCraft sections are not supported by this import adapter: ' + relative);
        }
        if (!known) {
          accountBytes(childStat.size, childRelative);
          state.unknownFiles += 1;
          addWarning('unknown_file', 'This extra file is not imported by the current NoteCraft adapter preview.', childRelative);
        }
      }
    }

    const children = [];
    for (const child of childDirectories) {
      const result = await inspectNode(child.path, child.relative, node.kind, depth + 1, false);
      if (result) children.push(result);
    }
    children.sort((left, right) => left.order - right.order || left.folderName.localeCompare(right.folderName, 'en'));
    node.folderName = folderName;
    node.relativePath = relative;
    node.children = children;
    return node;
  }

  const rootEntries = await listDirectory(rootRealPath, '');
  const rootNames = new Set(rootEntries.map(entry => entry.name));
  if (!rootNames.has('_node.toml')) fail('The root folder must contain a notebook _node.toml.');
  const rootNode = await inspectNode(rootRealPath, '', null, 0, true);
  if (!rootNode || rootNode.kind !== 'notebook') fail('The selected folder is not a NoteCraft notebook.');

  if (state.hiddenEntries) {
    addWarning(
      'hidden_metadata_not_included',
      'Hidden NoteCraft metadata (including version history, recycle-bin data, templates and saved pen preferences) is outside this preview and import stage.'
    );
  }

  const warningCount = warnings.length + truncatedWarnings;
  return Object.freeze({
    format: 'notecraft-folder',
    formatVersion: NOTECRAFT_FORMAT_PROFILE.version,
    formatStatus: NOTECRAFT_FORMAT_PROFILE.status,
    folderName: rootName,
    notebook: {
      id: rootNode.id,
      title: rootNode.title,
      color: rootNode.color,
      createdAt: rootNode.createdAt,
      updatedAt: rootNode.updatedAt,
      defaultPageFormat: rootNode.format || 'html',
      rawNodeMetadata: rootNode.rawNodeMetadata || {}
    },
    nodes: rootNode.children,
    summary: Object.freeze({
      notebooks: 1,
      sectionGroups: state.sectionGroups,
      sections: state.sections,
      pages: state.pages,
      nestedPages: state.nestedPages,
      attachments: state.attachments,
      attachmentBytes: state.attachmentBytes,
      oversizedAttachments: state.oversizedAttachments,
      totalBytes: state.totalBytes,
      hiddenEntries: state.hiddenEntries,
      unknownFiles: state.unknownFiles,
      warnings: warningCount
    }),
    warnings,
    warningsTruncated: truncatedWarnings,
    readOnlyInspection: true
  });
}


async function readNoteCraftSourceFile(rootPath, rootRealPath, relative, expectedSize, expectedMtimeMs, maxBytes, label, signal) {
  const target = path.resolve(rootPath, ...String(relative).split('/'));
  if (!insideRoot(rootRealPath, target)) fail('The NoteCraft ' + label + ' path leaves the selected notebook: ' + relative);
  const stat = await safeLstat(target, rootRealPath, relative, label);
  if (!stat.isFile()) fail('The NoteCraft ' + label + ' is not a regular file: ' + relative);
  if (expectedSize !== undefined && stat.size !== expectedSize) {
    fail('The NoteCraft ' + label + ' changed after inspection: ' + relative);
  }
  if (expectedMtimeMs !== undefined && stat.mtimeMs !== expectedMtimeMs) {
    fail('The NoteCraft ' + label + ' changed after inspection: ' + relative);
  }
  if (stat.size > maxBytes) fail('The NoteCraft ' + label + ' exceeds the Brightdesk import limit: ' + relative);

  const handle = await fs.open(target, 'r');
  try {
    const opened = await handle.stat();
    assertSameFile(stat, opened, relative);
    const buffer = Buffer.alloc(opened.size);
    let offset = 0;
    while (offset < buffer.length) {
      throwIfAborted(signal);
      const read = await handle.read(buffer, offset, buffer.length - offset, offset);
      if (!read.bytesRead) fail('The NoteCraft ' + label + ' was truncated while being read: ' + relative);
      offset += read.bytesRead;
    }
    assertSameFile(opened, await handle.stat(), relative);
    return buffer;
  } finally {
    await handle.close();
  }
}


async function prepareNoteCraftImport(options = {}) {
  const preview = await inspectNoteCraftNotebook(options);
  throwIfAborted(options.signal);
  const selectedPath = options.selectedPath;
  const rootPath = await fs.realpath(path.resolve(selectedPath));
  const rootRealPath = rootPath;
  let totalPageBytes = 0;
  let totalAttachmentBytes = 0;
  let importedAttachmentFiles = 0;

  async function enrichNode(node) {
    throwIfAborted(options.signal);
    if (node.kind === 'page') {
      const isMarkdown = node.contentFile === 'index.md';
      const maxBytes = isMarkdown ? MAX_NOTECRAFT_IMPORT_MARKDOWN_BYTES : MAX_NOTECRAFT_IMPORT_PAGE_BYTES;
      if (node.contentBytes > maxBytes) {
        fail('The NoteCraft page "' + node.title + '" exceeds the ' +
          (isMarkdown ? '2 MB Markdown' : '10 MB HTML') + ' Brightdesk import limit.');
      }
      totalPageBytes += node.contentBytes;
      if (totalPageBytes > MAX_NOTECRAFT_IMPORT_TOTAL_PAGE_BYTES) {
        fail('The NoteCraft notebook exceeds Brightdesk’s 50 MB total page-content import limit.');
      }
      const sourceRelative = relativePath(node.relativePath, node.contentFile);
      const pageBytes = await readNoteCraftSourceFile(
        rootPath, rootRealPath, sourceRelative,
        node.contentBytes, node.sourceMtimeMs, maxBytes, 'page file', options.signal
      );
      try {
        node.sourceContent = new TextDecoder('utf-8', { fatal: true }).decode(pageBytes);
      } catch {
        fail('The NoteCraft page "' + node.title + '" contains invalid UTF-8 content.');
      }

      const enrichedAttachments = [];
      for (const attachment of node.attachments || []) {
        throwIfAborted(options.signal);
        const extension = path.extname(attachment.fileName).slice(1).toLowerCase();
        if (!IMPORTABLE_ATTACHMENT_EXTENSIONS.has(extension) ||
            !attachment.supportedByBrightdesk ||
            attachment.sizeBytes > MAX_NOTECRAFT_IMPORT_ATTACHMENT_BYTES) {
          enrichedAttachments.push(attachment);
          continue;
        }
        if (totalAttachmentBytes + attachment.sizeBytes > MAX_NOTECRAFT_IMPORT_TOTAL_ATTACHMENT_BYTES) {
          fail('The NoteCraft notebook exceeds Brightdesk’s 25 MB total attachment import limit.');
        }
        const bytes = await readNoteCraftSourceFile(
          rootPath, rootRealPath, attachment.relativePath,
          attachment.sizeBytes, attachment.sourceMtimeMs,
          MAX_NOTECRAFT_IMPORT_ATTACHMENT_BYTES, 'attachment', options.signal
        );
        totalAttachmentBytes += bytes.length;
        importedAttachmentFiles += 1;
        enrichedAttachments.push({
          ...attachment,
          dataBase64: bytes.toString('base64'),
          sha256: crypto.createHash('sha256').update(bytes).digest('hex')
        });
      }
      node.attachments = enrichedAttachments;
    }
    for (const child of node.children || []) await enrichNode(child);
  }

  for (const node of preview.nodes) await enrichNode(node);
  throwIfAborted(options.signal);
  const plan = createNoteCraftImportPlan(preview, options);
  if (plan.summary.attachmentBytes !== totalAttachmentBytes ||
      plan.summary.attachments !== importedAttachmentFiles) {
    fail('The NoteCraft import plan attachment totals do not match the bytes read from the selected source.');
  }
  const previewSummary = Object.freeze({
    format: preview.format,
    formatVersion: preview.formatVersion,
    formatStatus: preview.formatStatus,
    folderName: preview.folderName,
    notebook: preview.notebook,
    summary: preview.summary,
    warnings: preview.warnings,
    warningsTruncated: preview.warningsTruncated,
    readOnlyInspection: preview.readOnlyInspection
  });
  return Object.freeze({ preview: previewSummary, plan });
}

module.exports = {
  inspectNoteCraftNotebook,
  prepareNoteCraftImport,
  NOTECRAFT_FORMAT_PROFILE,
  DEFAULT_LIMITS
};
