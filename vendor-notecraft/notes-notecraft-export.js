// Keeps this script's names out of the scope that all page scripts share.
(() => {
'use strict';
const markdownApi = typeof require === 'function'
  ? require('../src/notes-markdown')
  : (typeof window !== 'undefined' ? window.BrightdeskNotesMarkdown : null);

const NOTECRAFT_EXPORT_FORMAT_PROFILE = Object.freeze({
  id: 'notecraft-folder-v0',
  version: 0,
  status: 'unstable',
  specStatus: 'draft',
  specReviewed: '2026-10-17',
  upstreamRepository: 'https://github.com/AlienTechSoftware/notecraft',
  upstreamCommit: 'fd03158e08450f15862ede653af6d45a93780967',
  hasEmbeddedVersionMarker: false
});

const MAX_NOTECRAFT_EXPORT_PAGE_BYTES = 10 * 1024 * 1024;
const MAX_NOTECRAFT_EXPORT_TOTAL_PAGE_BYTES = 50 * 1024 * 1024;
const MAX_NOTECRAFT_EXPORT_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const MAX_NOTECRAFT_EXPORT_TOTAL_ATTACHMENT_BYTES = 25 * 1024 * 1024;
const MAX_NOTECRAFT_EXPORT_ATTACHMENTS_PER_PAGE = 20;
const MAX_NOTECRAFT_EXPORT_ATTACHMENTS = 20000;
const MAX_NOTECRAFT_EXPORT_PAGES = 20000;
const MAX_NOTECRAFT_EXPORT_SECTIONS = 500;
const MAX_NOTECRAFT_EXPORT_GROUPS = 500;
const MAX_NOTECRAFT_EXPORT_DEPTH = 32;
const MAX_NOTECRAFT_EXPORT_PATH_LENGTH = 400;
const MAX_NOTECRAFT_EXPORT_FILES = 50000;
const MAX_NOTECRAFT_EXPORT_DIRECTORIES = 60000;
const MAX_NOTECRAFT_EXPORT_TOTAL_METADATA_BYTES = 8 * 1024 * 1024;
const MAX_NOTECRAFT_NODE_ID = /^[a-f0-9]{20}$/i;
const MAX_NOTECRAFT_ATTACHMENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SUPPORTED_ATTACHMENT_EXTENSIONS = new Set([
  'pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'txt', 'md',
  'docx', 'xlsx', 'pptx', 'csv', 'json', 'zip'
]);
const NOTECRAFT_COLOURS = new Set([
  'purple', 'blue', 'teal', 'green', 'yellow', 'orange', 'red', 'magenta', 'gray'
]);
const BRIGHTDESK_COLOUR_TO_NOTECRAFT = Object.freeze({
  '#a45e8c': 'purple',
  '#287fa5': 'blue',
  '#3c9474': 'teal',
  '#b47a35': 'yellow',
  '#667085': 'gray'
});

function text(value, fallback = '') {
  if (typeof value !== 'string') return fallback;
  return value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim() || fallback;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function byteLength(value) {
  return new TextEncoder().encode(String(value)).length;
}

function normaliseTimestamp(value, fallback) {
  const date = value ? new Date(value) : new Date(fallback);
  if (!Number.isFinite(date.getTime())) return fallback;
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function defaultCreateId() {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi || typeof cryptoApi.getRandomValues !== 'function') {
    throw new Error('A secure random generator is required to export a source notebook.');
  }
  const bytes = new Uint8Array(10);
  cryptoApi.getRandomValues(bytes);
  return [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
}

function createNodeId(candidate, state, createId, warnings, relativePath) {
  let value = typeof candidate === 'string' ? candidate.toLowerCase() : '';
  if (!MAX_NOTECRAFT_NODE_ID.test(value) || state.ids.has(value)) {
    const original = value;
    let attempts = 0;
    do {
      value = String(createId() || '').toLowerCase();
      attempts += 1;
      if (attempts > 100) throw new Error('The source export could not generate a unique 20-character node ID.');
    } while (!MAX_NOTECRAFT_NODE_ID.test(value) || state.ids.has(value));
    if (original) {
      addWarning(warnings, 'node_identity_regenerated',
        'A missing, invalid or duplicate source ID was replaced with a new source ID.', relativePath);
    }
  }
  state.ids.add(value);
  return value;
}

function addWarning(warnings, code, message, relativePath = '') {
  const key = code + '\u001f' + relativePath;
  if (warnings.some(item => item.key === key)) return;
  if (warnings.length < 200) warnings.push({ code, message, path: relativePath });
  else warnings.omittedCount = Number(warnings.omittedCount || 0) + 1;
}

function noteCraftOrder(value, fallback, warnings, relativePath, label) {
  if (value === undefined || value === null) return fallback;
  if (Number.isSafeInteger(value) && value >= 0 && value <= 0xffffffff) return value;
  addWarning(warnings, 'order_normalized',
    'The ' + label + ' order is outside source folder format 0 limits; a stable fallback order was written.',
    relativePath);
  return fallback;
}

function safeFolderBase(value, fallback) {
  let name = text(value, fallback).normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  if (!name) name = fallback;
  if (/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])$/i.test(name)) name += '-page';
  return name.slice(0, 40);
}

function allocateFolderName(value, fallback, parentPath, state) {
  const base = safeFolderBase(value, fallback);
  const parentKey = parentPath.toLocaleLowerCase();
  if (!state.siblingNames.has(parentKey)) state.siblingNames.set(parentKey, new Set());
  const used = state.siblingNames.get(parentKey);
  const prefixLength = parentPath ? parentPath.length + 1 : 0;
  const maxSegment = Math.min(40, MAX_NOTECRAFT_EXPORT_PATH_LENGTH - prefixLength);
  if (maxSegment < 1) throw new Error('A source export path would exceed the 400-character folder-format limit.');

  let suffix = '';
  let attempt = 1;
  let candidate = base.slice(0, maxSegment);
  while (used.has(candidate.toLocaleLowerCase())) {
    attempt += 1;
    suffix = '-' + attempt;
    candidate = base.slice(0, Math.max(1, maxSegment - suffix.length)) + suffix;
  }
  used.add(candidate.toLocaleLowerCase());
  return candidate;
}

function createTomlNode({ kind, title, id, order, format, color, createdAt, updatedAt, extraMetadata = {} }) {
  const lines = [
    'kind = ' + JSON.stringify(kind),
    'title = ' + JSON.stringify(text(title, 'Untitled')),
    'id = ' + JSON.stringify(id),
    'order = ' + String(Number.isSafeInteger(order) ? order : 0)
  ];
  if (format) lines.push('format = ' + JSON.stringify(format));
  if (color && NOTECRAFT_COLOURS.has(color)) lines.push('color = ' + JSON.stringify(color));
  if (createdAt) lines.push('created = ' + JSON.stringify(createdAt));
  if (updatedAt) lines.push('updated = ' + JSON.stringify(updatedAt));
  for (const key of Object.keys(extraMetadata).sort()) {
    lines.push(key + ' = ' + JSON.stringify(extraMetadata[key]));
  }
  return lines.join('\n') + '\n';
}


const NODE_METADATA_RESERVED_KEYS = new Set([
  'kind', 'title', 'id', 'order', 'format', 'color', 'protected', 'created', 'updated'
]);
const PAGE_METADATA_RESERVED_KEYS = new Set(['id', 'title', 'order', 'created', 'updated']);
const MAX_OPAQUE_METADATA_KEYS = 64;
const MAX_OPAQUE_METADATA_VALUE_LENGTH = 4096;
const MAX_OPAQUE_METADATA_BYTES = 16 * 1024;

function safeOpaqueMetadata(source, reservedKeys, warnings, relativePath, label, nodeValues = false) {
  if (source === undefined || source === null) return {};
  if (typeof source !== 'object' || Array.isArray(source)) {
    addWarning(warnings, 'source_metadata_not_exported',
      'Opaque ' + label + ' metadata was not exported because its stored value is invalid.', relativePath);
    return {};
  }
  const result = {};
  let byteCount = 0;
  let omitted = 0;
  const usedKeys = new Set();
  for (const [originalKey, value] of Object.entries(source)) {
    const key = nodeValues ? String(originalKey) : String(originalKey).toLowerCase();
    const uniquenessKey = key.toLowerCase();
    const keyPattern = nodeValues ? /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/ : /^[a-z_][a-z0-9_.-]{0,63}$/;
    if (!keyPattern.test(key) || reservedKeys.has(uniquenessKey) || usedKeys.has(uniquenessKey)) {
      omitted += 1;
      continue;
    }
    const scalarValid = typeof value === 'string' || typeof value === 'boolean' ||
      (nodeValues && Number.isSafeInteger(value) && value >= 0 && value <= 0xffffffff);
    if (!scalarValid || (typeof value === 'string' &&
        (value.length > MAX_OPAQUE_METADATA_VALUE_LENGTH ||
         /[\x00-\x08\x0a-\x1f\x7f]/.test(value)))) {
      omitted += 1;
      continue;
    }
    byteCount += byteLength(key) + byteLength(String(value));
    if (Object.keys(result).length >= MAX_OPAQUE_METADATA_KEYS || byteCount > MAX_OPAQUE_METADATA_BYTES) {
      omitted += 1;
      continue;
    }
    result[key] = value;
    usedKeys.add(uniquenessKey);
  }
  if (omitted) {
    addWarning(warnings, 'source_metadata_not_exported',
      omitted + ' opaque ' + label + ' metadata field(s) were not exported because their names, values or combined size exceed the safe round-trip limits.',
      relativePath);
  }
  return result;
}

function serialiseBrightdeskSourceMetadata(sourceMetadata, warnings, relativePath, label) {
  if (!sourceMetadata || typeof sourceMetadata !== 'object' || Array.isArray(sourceMetadata) || sourceMetadata.provider === 'notecraft') return null;
  const source = {};
  const copyString = (key, maximum) => {
    if (typeof sourceMetadata[key] === 'string' && sourceMetadata[key].length <= maximum) {
      source[key] = sourceMetadata[key];
    }
  };
  copyString('provider', 64);
  copyString('sourceId', 128);
  copyString('sourceKind', 32);
  copyString('sourceTitle', 512);
  if (Number.isSafeInteger(sourceMetadata.formatVersion) &&
      sourceMetadata.formatVersion >= 0 && sourceMetadata.formatVersion <= 0xffffffff) {
    source.formatVersion = sourceMetadata.formatVersion;
  }
  if (Number.isSafeInteger(sourceMetadata.sourceLevel) &&
      sourceMetadata.sourceLevel >= 0 && sourceMetadata.sourceLevel <= 32) {
    source.sourceLevel = sourceMetadata.sourceLevel;
  }
  if (typeof sourceMetadata.generatedForEmptySection === 'boolean') {
    source.generatedForEmptySection = sourceMetadata.generatedForEmptySection;
  }
  if (sourceMetadata.sourceGroupPath !== undefined) {
    const validPath = Array.isArray(sourceMetadata.sourceGroupPath) &&
      sourceMetadata.sourceGroupPath.length <= MAX_NOTECRAFT_EXPORT_DEPTH &&
      sourceMetadata.sourceGroupPath.every(item => typeof item === 'string' && item.length <= 512);
    if (validPath) source.sourceGroupPath = sourceMetadata.sourceGroupPath.slice();
    else addWarning(warnings, 'source_metadata_not_exported',
      'The ' + label + ' source-group path was not exported because its structure exceeds the safe round-trip limits.', relativePath);
  }
  if (sourceMetadata.sourceGroups !== undefined) {
    const validGroups = Array.isArray(sourceMetadata.sourceGroups) &&
      sourceMetadata.sourceGroups.length <= MAX_NOTECRAFT_EXPORT_DEPTH &&
      sourceMetadata.sourceGroups.every(item => item && typeof item === 'object' && !Array.isArray(item) &&
        (item.id === null || typeof item.id === 'string' && item.id.length <= 128) &&
        typeof item.title === 'string' && item.title.length <= 512 &&
        Number.isSafeInteger(item.order) && item.order >= 0 && item.order <= 0xffffffff &&
        (item.identityKey === undefined || typeof item.identityKey === 'string' && item.identityKey.length <= 512));
    if (validGroups) {
      source.sourceGroups = sourceMetadata.sourceGroups.map(item => ({
        id: item.id,
        title: item.title,
        order: item.order,
        ...(typeof item.identityKey === 'string' ? { identityKey: item.identityKey } : {})
      }));
    } else addWarning(warnings, 'source_metadata_not_exported',
      'The ' + label + ' source-group records were not exported because their structure exceeds the safe round-trip limits.', relativePath);
  }
  if (!Object.keys(source).length) return null;
  let encoded;
  try {
    encoded = JSON.stringify(source);
  } catch {
    addWarning(warnings, 'source_metadata_not_exported',
      'The ' + label + ' source-provenance record could not be serialised safely.', relativePath);
    return null;
  }
  if (encoded.length > MAX_OPAQUE_METADATA_VALUE_LENGTH || byteLength(encoded) > MAX_OPAQUE_METADATA_BYTES) {
    addWarning(warnings, 'source_metadata_not_exported',
      'The ' + label + ' source-provenance record exceeded the bounded source metadata size and was not exported.', relativePath);
    return null;
  }
  return encoded;
}

function exportOpaqueMetadata(rawMetadata, sourceMetadata, reservedKeys, warnings, relativePath, label, nodeValues = false) {
  let source = rawMetadata;
  if (rawMetadata !== undefined && rawMetadata !== null &&
      (typeof rawMetadata !== 'object' || Array.isArray(rawMetadata))) {
    source = {};
    addWarning(warnings, 'source_metadata_not_exported',
      'Opaque ' + label + ' metadata was not exported because its stored value is invalid.', relativePath);
  } else {
    source = { ...(rawMetadata || {}) };
  }
  const provenance = serialiseBrightdeskSourceMetadata(sourceMetadata, warnings, relativePath, label);
  if (provenance !== null) source.brightdesk_source_metadata = provenance;
  return safeOpaqueMetadata(source, reservedKeys, warnings, relativePath, label, nodeValues);
}

function sourceNoteCraftId(record) {
  const metadata = record?.sourceMetadata;
  return metadata?.provider === 'notecraft' && metadata.formatVersion === 0
    ? metadata.sourceId
    : null;
}

function noteCraftColour(record, fallback = null) {
  const sourceColor = record?.sourceMetadata?.provider === 'notecraft'
    ? String(record.sourceMetadata.sourceColor || '').toLowerCase()
    : '';
  if (NOTECRAFT_COLOURS.has(sourceColor)) return sourceColor;
  const value = String(record?.color || '').toLowerCase();
  return BRIGHTDESK_COLOUR_TO_NOTECRAFT[value] || fallback;
}

// Lists the attributes of every HTML tag, following the order in which a browser reads them.
// Ordinary writing such as "one = 1" is not inside a tag, so it is never listed.
function tagAttributes(content) {
  const attributes = [];
  const tagStart = /<\/?[a-z][^\s/>]*/gi;
  const space = /[\s/]/;
  while (tagStart.exec(content)) {
    let at = tagStart.lastIndex;
    while (at < content.length && content[at] !== '>') {
      if (space.test(content[at])) { at += 1; continue; }
      let end = at + 1;
      while (end < content.length && !/[\s/>=]/.test(content[end])) end += 1;
      const name = content.slice(at, end).toLowerCase();
      at = end;
      while (at < content.length && /\s/.test(content[at])) at += 1;
      let value = '';
      if (content[at] === '=') {
        at += 1;
        while (at < content.length && /\s/.test(content[at])) at += 1;
        const quote = content[at] === '"' || content[at] === "'" ? content[at] : '';
        if (quote) {
          end = content.indexOf(quote, at + 1);
          if (end < 0) end = content.length;
          value = content.slice(at + 1, end);
          at = end + 1;
        } else {
          end = at;
          while (end < content.length && !/[\s>]/.test(content[end])) end += 1;
          value = content.slice(at, end);
          at = end;
        }
      }
      attributes.push({ name, value });
    }
    tagStart.lastIndex = at;
  }
  return attributes;
}

function decodedAddress(value) {
  return value
    .replace(/&#(?:x([0-9a-f]+)|([0-9]+));?/gi, (match, hex, decimal) => {
      const code = hex ? parseInt(hex, 16) : parseInt(decimal, 10);
      return code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&colon;/gi, ':')
    .replace(/&(?:tab|newline);/gi, '')
    .replace(/[\u0000-\u0020]+/g, '');
}

// Returns 'handler' or 'address' when a tag could run code or open an unsafe address, otherwise null.
// Tags hidden inside attribute values are checked too; deeper nesting than real pages have is refused.
function unsafeAttribute(content, depth = 0) {
  if (depth > 8) return 'handler';
  for (const { name, value } of tagAttributes(content)) {
    if (/^on[a-z]/.test(name)) return 'handler';
    const readableText = ['alt', 'title'].includes(name) || name.startsWith('aria-');
    const scheme = ['style', 'srcset'].includes(name)
      ? /(?:javascript|vbscript|data|file):/i
      : /^(?:javascript|vbscript|data|file):/i;
    if (!readableText && scheme.test(decodedAddress(value))) return 'address';
    if (/<\/?[a-z]/i.test(value)) {
      const nested = unsafeAttribute(value, depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}

function htmlBody(content, format, sanitizeHtml) {
  if (format === 'text') {
    return '<p>' + escapeHtml(String(content || '')).replace(/\r\n|\r|\n/g, '<br>') + '</p>';
  }
  const safe = sanitizeHtml(String(content || ''));
  if (typeof safe !== 'string') throw new Error('The Notes HTML sanitizer returned an invalid result.');
  if (/<\s*(?:script|style|iframe|object|embed|svg|math|template|noscript|form|input|button|video|audio|source|meta|link)\b/i.test(safe) || unsafeAttribute(safe)) {
    throw new Error('The Notes HTML sanitizer left active or unsafe markup in a source export page.');
  }
  const bodyMatch = safe.match(/<body\b[^>]*>([\s\S]*?)<\/body\s*>/i);
  return bodyMatch ? bodyMatch[1] : safe;
}

function safeAttachmentName(fileName, used) {
  const rawName = String(fileName || 'attachment').split(/[\\/]/).pop() || 'attachment';
  const extensionMatch = rawName.match(/\.([A-Za-z0-9]{1,12})$/);
  const extension = extensionMatch ? extensionMatch[1].toLowerCase() : '';
  let base = extensionMatch ? rawName.slice(0, -extensionMatch[0].length) : rawName;
  base = base.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[.-]+|[.-]+$/g, '').slice(0, 60);
  if (!base || base === '.' || base === '..') base = 'attachment';
  if (/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])$/i.test(base)) base += '-file';
  const suffix = extension ? '.' + extension : '';
  let candidate = (base + suffix).slice(0, 80);
  let counter = 1;
  while (used.has(candidate.toLocaleLowerCase())) {
    counter += 1;
    const disambiguator = '-' + counter;
    candidate = base.slice(0, Math.max(1, 80 - suffix.length - disambiguator.length)) + disambiguator + suffix;
  }
  used.add(candidate.toLocaleLowerCase());
  return { fileName: candidate, changed: candidate !== rawName };
}

// Returns the reason a page may not be exported, or null. Covers index.html and index.md.
function unsafePageContent(content, isMarkdown = false) {
  if (/<\s*(?:script|style|iframe|object|embed|svg|math|template|noscript|form|input|button|video|audio|source|link|base)\b|<meta\b[^>]*http-equiv\s*=/i.test(content)) {
    return 'A source page contains active or unsafe HTML.';
  }
  const attribute = unsafeAttribute(content);
  if (attribute === 'handler') return 'A source page contains active or unsafe HTML.';
  if (attribute === 'address') return 'A NoteCraft page contains an unsafe URL.';
  const urlAttributes = content.matchAll(/\b(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi);
  for (const attribute of urlAttributes) {
    const value = attribute[1] ?? attribute[2] ?? attribute[3] ?? '';
    if (/^\s*(?:javascript|vbscript|data|file):/i.test(value)) {
      return 'A NoteCraft page contains an unsafe URL.';
    }
  }
  const styleAttributes = content.matchAll(/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi);
  for (const attribute of styleAttributes) {
    const value = attribute[1] ?? attribute[2] ?? '';
    if (/(?:url\s*\(|expression\s*\(|@import|behavior\s*:)/i.test(value)) {
      return 'A source page contains unsafe CSS.';
    }
  }
  if (isMarkdown && /\]\(\s*<?\s*(?:javascript|vbscript|data|file):/i.test(content)) {
    return 'A NoteCraft page contains an unsafe URL.';
  }
  return null;
}

// Removes the attachment list that an earlier export appended, so that repeated round trips do not stack lists.
// A list is removed only when every entry names an attachment that is being exported now.
function withoutExportedAttachmentList(body, assetNames, isMarkdown) {
  const list = isMarkdown
    ? /(?:^|\r?\n)## Attachments\r?\n\r?\n((?:- \[[^\]\r\n]+\]\(assets\/[^)\r\n]+\)(?:\r?\n|$))+)\s*$/
    : /(?:<div>)?<h2>Attachments<\/h2><ul>((?:<li>(?:<a\b[^>]*>)?[^<]+(?:<\/a>)?<\/li>)+)<\/ul>(?:<\/div>)?\s*$/i;
  const entry = isMarkdown ? /- \[([^\]\r\n]+)\]/g : /<li>(?:<a\b[^>]*>)?([^<]+)/gi;
  let result = body;
  for (let match = list.exec(result); match; match = list.exec(result)) {
    const names = [...match[1].matchAll(entry)].map(item => item[1].trim().toLocaleLowerCase());
    if (!names.every(name => assetNames.has(name))) break;
    result = result.slice(0, match.index);
  }
  return result;
}

function markdownSourceBody(page) {
  const metadata = page?.sourceMetadata;
  if (page?.format !== 'html' ||
      metadata?.provider !== 'notecraft' ||
      metadata?.contentFile !== 'index.md' ||
      typeof metadata.originalMarkdownBody !== 'string' ||
      typeof metadata.markdownHtmlFingerprint !== 'string' ||
      typeof markdownApi?.contentFingerprint !== 'function') {
    return null;
  }
  if (byteLength(metadata.originalMarkdownBody) > 2 * 1024 * 1024) return null;
  if (unsafePageContent(metadata.originalMarkdownBody, true)) return null;
  return markdownApi.contentFingerprint(String(page.content || '')) === metadata.markdownHtmlFingerprint
    ? metadata.originalMarkdownBody
    : null;
}

function frontMatterValue(value) {
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
}

function pageMarkdown({ title, id, order, createdAt, updatedAt, body, extraMetadata = {} }) {
  const lines = [
    '---',
    'id: ' + id,
    'title: ' + JSON.stringify(title),
    'order: ' + String(order),
    'created: ' + JSON.stringify(createdAt),
    'updated: ' + JSON.stringify(updatedAt)
  ];
  const reserved = new Set(['id', 'title', 'order', 'created', 'updated']);
  for (const key of Object.keys(extraMetadata).sort()) {
    if (!/^[A-Za-z_][A-Za-z0-9_-]{0,63}$/.test(key) || reserved.has(key.toLowerCase())) continue;
    const value = frontMatterValue(extraMetadata[key]);
    if (value !== null) lines.push(key + ': ' + value);
  }
  lines.push('---');
  return lines.join('\n') + '\n' + String(body || '');
}

function pageHtml({ title, id, order, createdAt, updatedAt, body, extraMetadata = {} }) {
  const metadata = Object.keys(extraMetadata).sort().map(key =>
    '<meta name="notecraft:' + escapeHtml(key) + '" content="' + escapeHtml(String(extraMetadata[key])) + '">'
  );
  return [
    '<!doctype html>',
    '<html>',
    '<head>',
    '<meta charset="utf-8">',
    '<title>' + escapeHtml(title) + '</title>',
    '<meta name="notecraft:id" content="' + id + '">',
    '<meta name="notecraft:order" content="' + String(order) + '">',
    '<meta name="notecraft:created" content="' + createdAt + '">',
    '<meta name="notecraft:updated" content="' + updatedAt + '">',
    ...metadata,
    '</head>',
    '<body>',
    body,
    '</body>',
    '</html>',
    ''
  ].join('\n');
}

function createNoteCraftExportPlan(notebook, options = {}) {
  if (!notebook || typeof notebook !== 'object' || Array.isArray(notebook)) {
    throw new Error('A Brightdesk Notes notebook is required for source export.');
  }
  if (typeof options.sanitizeHtml !== 'function') {
    throw new Error('A Notes HTML sanitizer is required before exporting page content.');
  }
  if (!Array.isArray(notebook.sections) || notebook.sections.length > MAX_NOTECRAFT_EXPORT_SECTIONS) {
    throw new Error('The Brightdesk notebook has an invalid section collection or exceeds 500 sections.');
  }
  const groups = Array.isArray(notebook.sectionGroups) ? notebook.sectionGroups : [];
  if (groups.length > MAX_NOTECRAFT_EXPORT_GROUPS) {
    throw new Error('The Brightdesk notebook exceeds source’s 500 section-group limit.');
  }

  const createId = typeof options.createId === 'function' ? options.createId : defaultCreateId;
  const nowValue = typeof options.now === 'function' ? options.now() : options.now;
  const timestampNow = normaliseTimestamp(nowValue || new Date().toISOString(), new Date().toISOString());
  const warnings = [];
  const directories = new Set();
  const files = [];
  const attachments = [];
  const state = {
    ids: new Set(),
    siblingNames: new Map(),
    pageCount: 0,
    pageBytes: 0,
    attachmentBytes: 0,
    attachmentCount: 0,
    groupPaths: new Map()
  };

  const rootFolderName = allocateFolderName(notebook.title, 'notebook', '', state);
  directories.add(rootFolderName);
  const notebookPath = rootFolderName;
  const notebookNodeId = createNodeId(sourceNoteCraftId(notebook), state, createId, warnings, notebookPath);
  const notebookCreated = normaliseTimestamp(notebook.createdAt || notebook.sourceMetadata?.createdAt, timestampNow);
  const notebookUpdated = normaliseTimestamp(notebook.updatedAt || notebook.sourceMetadata?.updatedAt, notebookCreated);
  const notebookColor = noteCraftColour(notebook, null);
  if (notebook.color && !notebookColor) {
    addWarning(warnings, 'notebook_colour_not_supported',
      'The Brightdesk notebook colour has no direct source folder-format colour equivalent.', notebookPath);
  }
  files.push({
    kind: 'metadata',
    path: notebookPath + '/_node.toml',
    content: createTomlNode({
      kind: 'notebook',
      title: notebook.title,
      id: notebookNodeId,
      order: 10,
      format: ['html', 'cmgfm'].includes(notebook.sourceMetadata?.defaultPageFormat)
        ? notebook.sourceMetadata.defaultPageFormat : 'html',
      color: notebookColor,
      createdAt: notebookCreated,
      updatedAt: notebookUpdated,
      extraMetadata: exportOpaqueMetadata(
        notebook.sourceMetadata?.rawNodeMetadata, notebook.sourceMetadata,
        NODE_METADATA_RESERVED_KEYS, warnings, notebookPath, 'notebook node', true
      )
    })
  });

  function addGroupChain(group) {
    const metadata = group.sourceMetadata || {};
    let nodes = ['notecraft', 'onenote'].includes(metadata.provider) && Array.isArray(metadata.sourceGroups)
      ? metadata.sourceGroups
      : [];
    if (!nodes.length) {
      const pathTitles = Array.isArray(metadata.sourceGroupPath) ? metadata.sourceGroupPath : [];
      nodes = (pathTitles.length ? pathTitles : [group.title]).map((title, index) => ({
        id: null,
        title,
        order: index * 10 + 10
      }));
    }

    let parentPath = notebookPath;
    const identityChain = [];
    if (nodes.length > MAX_NOTECRAFT_EXPORT_DEPTH) {
      throw new Error('The source section-group hierarchy exceeds the 32-level export limit.');
    }
    const validNodes = nodes;
    for (let index = 0; index < validNodes.length; index += 1) {
      const source = validNodes[index] || {};
      const identity = MAX_NOTECRAFT_NODE_ID.test(String(source.id || ''))
        ? String(source.id).toLowerCase()
        : (typeof source.identityKey === 'string' && source.identityKey.trim()
          ? 'source:' + source.identityKey
          : String(group.id) + ':' + index);
      const existing = state.groupPaths.get(identity);
      if (existing) {
        parentPath = existing;
        identityChain.push(identity);
        continue;
      }
      const title = text(source.title, index === validNodes.length - 1 ? group.title : 'Section group');
      const folderName = allocateFolderName(title, 'section-group', parentPath, state);
      parentPath += '/' + folderName;
      if (parentPath.length > MAX_NOTECRAFT_EXPORT_PATH_LENGTH) {
        throw new Error('The source section-group path exceeds the 400-character folder-format limit.');
      }
      directories.add(parentPath);
      const nodeId = createNodeId(source.id, state, createId, warnings, parentPath);
      const createdAt = normaliseTimestamp(source.createdAt || group.createdAt, timestampNow);
      const updatedAt = normaliseTimestamp(source.updatedAt || group.updatedAt, createdAt);
      const colour = NOTECRAFT_COLOURS.has(String(source.color || '').toLowerCase())
        ? String(source.color).toLowerCase()
        : null;
      files.push({
        kind: 'metadata',
        path: parentPath + '/_node.toml',
        content: createTomlNode({
          kind: 'section-group',
          title,
          id: nodeId,
          order: noteCraftOrder(source.order, state.groupPaths.size * 10 + 10, warnings, parentPath, 'section-group'),
          format: ['html', 'cmgfm'].includes(source.format) ? source.format : null,
          color: colour,
          createdAt,
          updatedAt,
          extraMetadata: exportOpaqueMetadata(
            source.rawNodeMetadata,
            index === validNodes.length - 1 ? metadata : null,
            NODE_METADATA_RESERVED_KEYS, warnings, parentPath, 'section-group node', true
          )
        })
      });
      state.groupPaths.set(identity, parentPath);
      identityChain.push(identity);
    }
    return parentPath;
  }

  const groupFolderByBrightdeskId = new Map();
  for (const group of groups) {
    if (!group || typeof group.id !== 'string' || !group.id.trim()) {
      throw new Error('The Brightdesk notebook contains a section group with an invalid ID.');
    }
    groupFolderByBrightdeskId.set(group.id, addGroupChain(group));
  }

  const sectionIds = new Set();
  const allPageIds = new Set();
  const plannedSections = [];

  for (const section of notebook.sections) {
    if (!section || typeof section.id !== 'string' || !section.id.trim() || sectionIds.has(section.id)) {
      throw new Error('The Brightdesk notebook contains a missing or duplicate section ID.');
    }
    sectionIds.add(section.id);
    const parentPath = section.groupId
      ? groupFolderByBrightdeskId.get(section.groupId)
      : notebookPath;
    if (!parentPath) throw new Error('A section refers to a missing section group.');
    const sectionFolder = allocateFolderName(section.title, 'section', parentPath, state);
    const sectionPath = parentPath + '/' + sectionFolder;
    if (sectionPath.length > MAX_NOTECRAFT_EXPORT_PATH_LENGTH) {
      throw new Error('The source section path exceeds the 400-character folder-format limit.');
    }
    directories.add(sectionPath);
    const sourceSectionId = createNodeId(sourceNoteCraftId(section), state, createId, warnings, sectionPath);
    const sectionCreated = normaliseTimestamp(section.createdAt || section.sourceMetadata?.createdAt, notebookCreated);
    const sectionUpdated = normaliseTimestamp(section.updatedAt || section.sourceMetadata?.updatedAt, sectionCreated);
    const sectionColor = noteCraftColour(section, null);
    if (section.color && !sectionColor) {
      addWarning(warnings, 'section_colour_not_supported',
        'The Brightdesk section colour has no direct source folder-format colour equivalent.', sectionPath);
    }
    files.push({
      kind: 'metadata',
      path: sectionPath + '/_node.toml',
      content: createTomlNode({
        kind: 'section',
        title: section.title,
        id: sourceSectionId,
        order: noteCraftOrder(section.order, plannedSections.length * 10 + 10, warnings, sectionPath, 'section'),
        format: ['html', 'cmgfm'].includes(section.sourceMetadata?.sourceFormat)
          ? section.sourceMetadata.sourceFormat : 'html',
        color: sectionColor,
        createdAt: sectionCreated,
        updatedAt: sectionUpdated,
        extraMetadata: exportOpaqueMetadata(
          section.sourceMetadata?.rawNodeMetadata, section.sourceMetadata,
          NODE_METADATA_RESERVED_KEYS, warnings, sectionPath, 'section node', true
        )
      })
    });

    const pages = Array.isArray(section.pages) ? section.pages : [];
    const pagesById = new Map();
    const childrenByParent = new Map();
    for (const page of pages) {
      if (!page || typeof page.id !== 'string' || !page.id.trim() || allPageIds.has(page.id)) {
        throw new Error('The Brightdesk notebook contains a missing or duplicate page ID.');
      }
      allPageIds.add(page.id);
      pagesById.set(page.id, page);
      const parentId = page.parentPageId || null;
      if (parentId && !pages.some(candidate => candidate.id === parentId)) {
        throw new Error('A source export page refers to a missing parent page.');
      }
      const key = parentId || '';
      if (!childrenByParent.has(key)) childrenByParent.set(key, []);
      childrenByParent.get(key).push(page);
    }
    const effectivePageOrders = new Map();
    for (const siblings of childrenByParent.values()) {
      siblings.forEach((page, index) => {
        const value = page.order;
        const valid = Number.isSafeInteger(value) && value >= 0 && value <= 0xffffffff;
        effectivePageOrders.set(page.id, valid ? value : (index + 1) * 10);
      });
      siblings.sort((left, right) =>
        effectivePageOrders.get(left.id) - effectivePageOrders.get(right.id));
    }

    const visited = new Set();
    const visiting = new Set();
    function writePageTree(page, parentPath, depth) {
      if (visiting.has(page.id)) throw new Error('The Brightdesk page hierarchy contains a cycle.');
      if (visited.has(page.id)) throw new Error('The Brightdesk page is referenced more than once in its parent hierarchy.');
      if (depth > MAX_NOTECRAFT_EXPORT_DEPTH) throw new Error('The source export exceeds the 32-level Brightdesk page nesting limit.');
      visiting.add(page.id);
      state.pageCount += 1;
      if (state.pageCount > MAX_NOTECRAFT_EXPORT_PAGES) {
        throw new Error('The Brightdesk notebook exceeds source’s 20,000-page export limit.');
      }

      const pageFolder = allocateFolderName(page.title, 'untitled-page', parentPath, state);
      const pagePath = parentPath + '/' + pageFolder;
      if (pagePath.length > MAX_NOTECRAFT_EXPORT_PATH_LENGTH) {
        throw new Error('The source page path exceeds the 400-character folder-format limit.');
      }
      directories.add(pagePath);

      const sourceId = createNodeId(sourceNoteCraftId(page), state, createId, warnings, pagePath);
      const pageOrder = noteCraftOrder(
        page.order, effectivePageOrders.get(page.id), warnings, pagePath, 'page'
      );
      const createdAt = normaliseTimestamp(page.createdAt || page.sourceMetadata?.createdAt, sectionCreated);
      const updatedAt = normaliseTimestamp(page.updatedAt || page.sourceMetadata?.updatedAt, createdAt);
      const sourceContent = String(page.content || '');
      let preservedMarkdown = markdownSourceBody(page);
      if (page.format === 'html' && /<(?:img|picture|video|audio)\b/i.test(sourceContent)) {
        addWarning(warnings, 'inline_media_layout_not_preserved',
          'Inline image/audio/video placement is not represented by the current Brightdesk page attachment model; supported attachments are exported as page assets and links.',
          pagePath);
      }
      let body = preservedMarkdown !== null
        ? preservedMarkdown
        : htmlBody(sourceContent, page.format, options.sanitizeHtml);

      const pageAttachments = Array.isArray(page.attachments) ? page.attachments : [];
      if (pageAttachments.length > MAX_NOTECRAFT_EXPORT_ATTACHMENTS_PER_PAGE) {
        throw new Error('A Brightdesk page exceeds source export’s 20-attachment-per-page limit.');
      }
      const usedAssetNames = new Set();
      const pageAttachmentLinks = [];
      const pageAttachmentMarkdownLinks = [];
      let markdownAttachmentsSafe = true;
      for (const attachment of pageAttachments) {
        const extension = String(attachment?.fileName || '').split('.').pop().toLowerCase();
        const valid = attachment && MAX_NOTECRAFT_ATTACHMENT_ID.test(String(attachment.id || '')) &&
          SUPPORTED_ATTACHMENT_EXTENSIONS.has(extension) &&
          Number.isSafeInteger(attachment.sizeBytes) && attachment.sizeBytes >= 0 &&
          attachment.sizeBytes <= MAX_NOTECRAFT_EXPORT_ATTACHMENT_BYTES &&
          typeof attachment.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(attachment.sha256) &&
          typeof attachment.fileName === 'string' && attachment.fileName.trim();
        if (!valid) {
          markdownAttachmentsSafe = false;
          addWarning(warnings, 'unsupported_attachment',
            'An attachment was omitted because its type or integrity metadata is unsupported by the Brightdesk source adapter.', pagePath);
          continue;
        }
        if (state.attachmentCount >= MAX_NOTECRAFT_EXPORT_ATTACHMENTS) {
          markdownAttachmentsSafe = false;
          addWarning(warnings, 'attachment_count_budget_exceeded',
            'An attachment was omitted because the export reached Brightdesk’s 20,000-file attachment limit.',
            pagePath);
          continue;
        }
        if (state.attachmentBytes + attachment.sizeBytes > MAX_NOTECRAFT_EXPORT_TOTAL_ATTACHMENT_BYTES) {
          markdownAttachmentsSafe = false;
          addWarning(warnings, 'attachment_budget_exceeded',
            'An attachment was omitted because the export exceeds Brightdesk’s 25 MB total attachment budget.', pagePath);
          continue;
        }
        const named = safeAttachmentName(attachment.fileName, usedAssetNames);
        if (named.changed) markdownAttachmentsSafe = false;
        if (named.changed) {
          addWarning(warnings, 'attachment_filename_normalized',
            'An attachment filename was adjusted to meet source’s portable asset-name rules.', pagePath);
        }
        const relativePath = pagePath + '/assets/' + named.fileName;
        if (relativePath.length > MAX_NOTECRAFT_EXPORT_PATH_LENGTH) {
          markdownAttachmentsSafe = false;
          addWarning(warnings, 'attachment_path_too_long',
            'An attachment was omitted because its exported path would exceed 400 characters.', pagePath);
          continue;
        }
        state.attachmentBytes += attachment.sizeBytes;
        state.attachmentCount += 1;
        attachments.push({
          attachmentId: attachment.id,
          originalFileName: attachment.fileName,
          fileName: named.fileName,
          relativePath,
          sizeBytes: attachment.sizeBytes,
          sha256: attachment.sha256.toLowerCase(),
          pageId: page.id
        });
        pageAttachmentLinks.push('<li><a href="assets/' + escapeHtml(named.fileName) + '">' +
          escapeHtml(named.fileName) + '</a></li>');
        pageAttachmentMarkdownLinks.push('- [' + named.fileName + '](assets/' + named.fileName + ')');
      }

      if (preservedMarkdown !== null && !markdownAttachmentsSafe) {
        preservedMarkdown = null;
        body = htmlBody(sourceContent, page.format, options.sanitizeHtml);
      }
      if (pageAttachmentLinks.length) {
        body = withoutExportedAttachmentList(body, usedAssetNames, preservedMarkdown !== null);
        if (preservedMarkdown !== null) {
          body = body.replace(/[ \t]+$/g, '').replace(/\s*$/g, '') +
            '\n\n## Attachments\n\n' + pageAttachmentMarkdownLinks.join('\n') + '\n';
        } else {
          body += '<div><h2>Attachments</h2><ul>' + pageAttachmentLinks.join('') + '</ul></div>';
        }
        directories.add(pagePath + '/assets');
      }

      const exportedPageMetadata = exportOpaqueMetadata(
        page.sourceMetadata?.rawPageMetadata, page.sourceMetadata,
        PAGE_METADATA_RESERVED_KEYS, warnings, pagePath, 'page', false
      );
      const outputContent = preservedMarkdown !== null
        ? pageMarkdown({
          title: text(page.title, 'Untitled page'),
          id: sourceId,
          order: pageOrder,
          createdAt,
          updatedAt,
          body,
          extraMetadata: exportedPageMetadata
        })
        : pageHtml({
          title: text(page.title, 'Untitled page'),
          id: sourceId,
          order: pageOrder,
          createdAt,
          updatedAt,
          body,
          extraMetadata: exportedPageMetadata
        });
      const pageBytes = byteLength(outputContent);
      if (pageBytes > MAX_NOTECRAFT_EXPORT_PAGE_BYTES) {
        throw new Error('The exported source page exceeds Brightdesk’s 10 MB page limit.');
      }
      state.pageBytes += pageBytes;
      if (state.pageBytes > MAX_NOTECRAFT_EXPORT_TOTAL_PAGE_BYTES) {
        throw new Error('The exported source notebook exceeds the 50 MB total page-content limit.');
      }
      files.push({
        kind: 'page',
        path: pagePath + (preservedMarkdown !== null ? '/index.md' : '/index.html'),
        content: outputContent
      });

      if (page.sourceMetadata?.provider === 'notecraft' && page.sourceMetadata.contentFile === 'index.md' &&
          preservedMarkdown === null) {
        addWarning(warnings, 'source_markdown_written_as_html',
          'This source Markdown page is exported as index.html because its rendered Brightdesk content changed or its original Markdown source was not retained.',
          pagePath);
      }
      if (Array.isArray(page.tags) && page.tags.length) {
        addWarning(warnings, 'page_tags_not_supported',
          'Brightdesk page tags are not represented in the reviewed source folder-format 0 specification.', pagePath);
      }
      if (Array.isArray(page.inkStrokes) && page.inkStrokes.length) {
        addWarning(warnings, 'page_ink_not_supported',
          'Brightdesk drawing strokes are not represented in the reviewed source folder-format 0 specification.', pagePath);
      }
      if (Array.isArray(page.versions) && page.versions.length) {
        addWarning(warnings, 'page_versions_not_supported',
          'Brightdesk page version history is not represented in the source folder export.', pagePath);
      }
      if (Array.isArray(page.permissions) && page.permissions.length) {
        addWarning(warnings, 'permissions_not_exported',
          'Brightdesk page permissions are not exported as source folder-format 0 has no matching access-control model.', pagePath);
      }
      const pageBackground = String(page.backgroundColor || '').toLowerCase();
      if (page.reminderAt ||
          (pageBackground && pageBackground !== '#ffffff') ||
          (page.backgroundPattern && page.backgroundPattern !== 'none')) {
        addWarning(warnings, 'page_presentation_metadata_not_supported',
          'Brightdesk reminder or non-default page-background settings are not represented in the source folder-format 0 export.', pagePath);
      }
      if (page.sourceMetadata?.provider === 'notecraft' &&
          Array.isArray(page.sourceMetadata.unmappedMetadataKeys) &&
          page.sourceMetadata.unmappedMetadataKeys.length) {
        const preserved = new Set(Object.keys(exportedPageMetadata).map(key => key.toLowerCase()));
        const missing = page.sourceMetadata.unmappedMetadataKeys.filter(key => !preserved.has(String(key).toLowerCase()));
        if (missing.length) {
          addWarning(warnings, 'unknown_source_metadata_not_preserved',
            'The following source page metadata fields have no retained values and cannot be written back: ' + missing.join(', '),
            pagePath);
        }
      }
      if (/href=["']brightdesk-notes:/i.test(body)) {
        addWarning(warnings, 'internal_links_not_rewritten',
          'Brightdesk internal page links need a destination-aware NoteCraft link conversion before round-trip compatibility can be claimed.', pagePath);
      }

      for (const child of childrenByParent.get(page.id) || []) {
        writePageTree(child, pagePath, depth + 1);
      }
      visiting.delete(page.id);
      visited.add(page.id);
    }

    for (const rootPage of childrenByParent.get('') || []) {
      writePageTree(rootPage, sectionPath, 1);
    }
    if (visited.size !== pages.length) {
      throw new Error('The Brightdesk page hierarchy contains a cycle or an unreachable page.');
    }

    if (Array.isArray(section.permissions) && section.permissions.length) {
      addWarning(warnings, 'permissions_not_exported',
        'Brightdesk section permissions are not represented in the NoteCraft folder format.', sectionPath);
    }
    plannedSections.push(sectionPath);
  }

  if (Array.isArray(notebook.permissions) && notebook.permissions.length) {
    addWarning(warnings, 'permissions_not_exported',
      'Brightdesk notebook permissions are not represented in the NoteCraft folder format.', notebookPath);
  }
  if (warnings.omittedCount) {
    warnings.push({
      code: 'warnings_omitted',
      message: String(warnings.omittedCount) + ' additional compatibility warnings were omitted.',
      path: notebookPath
    });
  }

  if (directories.size > MAX_NOTECRAFT_EXPORT_DIRECTORIES) {
    throw new Error('The NoteCraft export exceeds the 60,000-folder safety limit.');
  }
  if (files.length + attachments.length > MAX_NOTECRAFT_EXPORT_FILES) {
    throw new Error('The NoteCraft export exceeds the 50,000-file safety limit.');
  }
  const metadataBytes = files.reduce((total, file) => file.kind === 'metadata'
    ? total + byteLength(file.content) : total, 0);
  if (metadataBytes > MAX_NOTECRAFT_EXPORT_TOTAL_METADATA_BYTES) {
    throw new Error('The NoteCraft export exceeds the 8 MB total metadata limit.');
  }

  directories.forEach(directory => {
    if (directory.length > MAX_NOTECRAFT_EXPORT_PATH_LENGTH) {
      throw new Error('A NoteCraft export path exceeds the 400-character folder-format limit.');
    }
  });
  files.forEach(file => {
    if (file.path.length > MAX_NOTECRAFT_EXPORT_PATH_LENGTH) {
      throw new Error('A NoteCraft export file path exceeds the 400-character folder-format limit.');
    }
  });
  attachments.forEach(attachment => {
    if (attachment.relativePath.length > MAX_NOTECRAFT_EXPORT_PATH_LENGTH) {
      throw new Error('A NoteCraft attachment path exceeds the 400-character folder-format limit.');
    }
  });

  return Object.freeze({
    formatProfile: NOTECRAFT_EXPORT_FORMAT_PROFILE,
    rootFolderName,
    directories: Object.freeze([...directories]),
    files: Object.freeze(files.map(file => Object.freeze(file))),
    attachments: Object.freeze(attachments.map(item => Object.freeze(item))),
    summary: Object.freeze({
      sectionGroups: state.groupPaths.size,
      sections: plannedSections.length,
      pages: state.pageCount,
      attachments: state.attachmentCount,
      attachmentBytes: state.attachmentBytes,
      warnings: warnings.length
    }),
    warnings: Object.freeze(warnings.map(item => Object.freeze(item)))
  });
}

const noteCraftExportApi = Object.freeze({
  NOTECRAFT_EXPORT_FORMAT_PROFILE,
  MAX_NOTECRAFT_EXPORT_PAGE_BYTES,
  MAX_NOTECRAFT_EXPORT_TOTAL_PAGE_BYTES,
  MAX_NOTECRAFT_EXPORT_ATTACHMENT_BYTES,
  MAX_NOTECRAFT_EXPORT_TOTAL_ATTACHMENT_BYTES,
  MAX_NOTECRAFT_EXPORT_ATTACHMENTS_PER_PAGE,
  MAX_NOTECRAFT_EXPORT_ATTACHMENTS,
  MAX_NOTECRAFT_EXPORT_PAGES,
  MAX_NOTECRAFT_EXPORT_SECTIONS,
  MAX_NOTECRAFT_EXPORT_GROUPS,
  createNoteCraftExportPlan,
  unsafePageContent
});

if (typeof module !== 'undefined' && module.exports) module.exports = noteCraftExportApi;
if (typeof window !== 'undefined') window.BrightdeskNoteCraftExport = noteCraftExportApi;
})();
