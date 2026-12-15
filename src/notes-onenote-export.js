// Keeps this script's names out of the scope that all page scripts share.
(() => {
'use strict';

const ONENOTE_EXPORT_MANIFEST_SCHEMA_VERSION = 1;
const ONENOTE_EXPORT_FORMAT_PROFILE = Object.freeze({
  id: 'microsoft-onenote-desktop',
  msOnestoreRevision: '13.3',
  msOneRevision: '3.4'
});

const LIMITS = Object.freeze({
  maxNotebookTitleLength: 200,
  maxGroupTitleLength: 200,
  maxSectionTitleLength: 200,
  maxPageTitleLength: 200,
  maxSectionGroups: 500,
  maxSections: 500,
  maxPages: 20_000,
  maxPageContentBytes: 1_048_576,
  maxTotalTextBytes: 4 * 1024 * 1024,
  maxBlocks: 250_000,
  maxRunsPerParagraph: 10_000,
  maxWarnings: 5_000,
  maxAttachments: 100,
  maxAttachmentsPerPage: 20,
  maxAttachmentBytes: 10 * 1024 * 1024,
  maxTotalAttachmentBytes: 20 * 1024 * 1024,
  maxGroupDepth: 16,
  maxManifestBytes: 20 * 1024 * 1024
});

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA256 = /^[a-f0-9]{64}$/i;
const MIME_TYPE = /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i;
const ACTIVE_HTML_TAG = /<\s*(?:script|style|iframe|frame|object|embed|svg|math|form|input|button|video|audio|link|meta)\b/i;

class OneNoteExportPlanningError extends Error {
  constructor(code, message, affectedPaths = []) {
    super(message);
    this.name = 'OneNoteExportPlanningError';
    this.code = code;
    this.affectedPaths = Object.freeze([...affectedPaths]);
  }
}

function fail(code, message, affectedPaths = []) {
  throw new OneNoteExportPlanningError(code, message, affectedPaths);
}

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function utf8Bytes(value) {
  return new TextEncoder().encode(String(value ?? '')).length;
}

function boundedText(value, label, limit, allowEmpty = false) {
  if (typeof value !== 'string' || value.length > limit ||
      (!allowEmpty && !value.trim()) || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) {
    fail('invalid_export_manifest', 'The ' + label + ' is missing, invalid or exceeds its limit.');
  }
  return value;
}

function makeExportId(createId) {
  const id = createId();
  if (typeof id !== 'string' || !UUID_V4.test(id)) {
    fail('invalid_export_id', 'The OneNote export ID generator must return UUID v4 identifiers.');
  }
  return id.toLowerCase();
}

function sourceIdentifier(value, label) {
  return boundedText(value, label + ' source ID', 128);
}

function normaliseTimestamp(value, label) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) {
    fail('invalid_export_timestamp', 'The ' + label + ' timestamp is invalid.');
  }
  return new Date(value).toISOString();
}

function safeLink(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 2_048) return null;
  try {
    const url = new URL(value);
    if (!['http:', 'https:', 'mailto:'].includes(url.protocol)) return null;
    return url.href;
  } catch {
    return null;
  }
}

function decodeHtmlEntities(value) {
  const named = {
    amp: '&', apos: "'", gt: '>', lt: '<', quot: '"',
    nbsp: '\u00a0', copy: '\u00a9', reg: '\u00ae',
    ndash: '\u2013', mdash: '\u2014', hellip: '\u2026'
  };
  return String(value).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity) => {
    if (entity[0] !== '#') return named[entity.toLowerCase()] ?? whole;
    const hexadecimal = entity[1]?.toLowerCase() === 'x';
    const number = Number.parseInt(entity.slice(hexadecimal ? 2 : 1), hexadecimal ? 16 : 10);
    if (!Number.isInteger(number) || number < 0 || number > 0x10ffff ||
        (number >= 0xd800 && number <= 0xdfff)) return '\ufffd';
    try { return String.fromCodePoint(number); } catch { return '\ufffd'; }
  });
}

function createParagraph() {
  return { kind: 'paragraph', text: '', alignment: 'left', runs: [] };
}

function styleIsDefault(style) {
  return !style.bold && !style.italic && !style.underline &&
    !style.strikethrough && !style.superscript && !style.subscript && !style.link;
}

function sameStyle(left, right) {
  return left.bold === right.bold && left.italic === right.italic &&
    left.underline === right.underline && left.strikethrough === right.strikethrough &&
    left.superscript === right.superscript && left.subscript === right.subscript &&
    left.link === right.link;
}

function appendText(paragraph, value, style) {
  let text = decodeHtmlEntities(value).replace(/\u0000/g, '').replace(/\r\n|\r|\n/g, ' ');
  if (!text) return;
  if (!paragraph.text) text = text.replace(/^\s+/, '');
  if (!text) return;
  const start = paragraph.text.length;
  paragraph.text += text;
  if (styleIsDefault(style)) return;
  const end = paragraph.text.length;
  const last = paragraph.runs[paragraph.runs.length - 1];
  if (last && last.end === start && sameStyle(last, style)) {
    last.end = end;
  } else {
    paragraph.runs.push({
      start,
      end,
      bold: Boolean(style.bold),
      italic: Boolean(style.italic),
      underline: Boolean(style.underline),
      strikethrough: Boolean(style.strikethrough),
      superscript: Boolean(style.superscript),
      subscript: Boolean(style.subscript),
      link: style.link || null
    });
  }
}

function finishParagraph(paragraph, blocks) {
  paragraph.text = paragraph.text.replace(/[ \t\r\n]+$/g, '');
  if (!paragraph.text) return;
  const end = paragraph.text.length;
  paragraph.runs = paragraph.runs
    .filter(run => run.start < end)
    .map(run => ({ ...run, end: Math.min(run.end, end) }))
    .filter(run => run.end > run.start);
  blocks.push(paragraph);
}

function htmlToParagraphBlocks(html, page, warnings) {
  if (ACTIVE_HTML_TAG.test(html)) {
    fail('unsafe_html_content', 'The Notes HTML sanitizer left unsafe active content in page "' + page.title + '".');
  }

  const blocks = [];
  const style = {
    bold: false, italic: false, underline: false,
    strikethrough: false, superscript: false, subscript: false, link: null
  };
  const stack = [];
  let paragraph = createParagraph();
  let tokenCount = 0;
  let listDepth = 0;
  let tableDepth = 0;

  const warn = (code, message) => {
    addWarning(warnings, { scope: 'page', pageId: page.id, pageTitle: page.title, code, message });
  };
  const newParagraph = () => {
    finishParagraph(paragraph, blocks);
    paragraph = createParagraph();
  };
  const tokenPattern = /<!--[\s\S]*?-->|<[^>]*>|[^<]+|</g;
  const tokens = html.match(tokenPattern) || [];

  for (const token of tokens) {
    tokenCount += 1;
    if (tokenCount > 100_000) fail('page_content_limit_exceeded', 'A page contains too many HTML tokens.');
    if (!token.startsWith('<') || token === '<') {
      appendText(paragraph, token, style);
      continue;
    }
    if (token.startsWith('<!--')) continue;
    const close = /^<\s*\/\s*([a-z0-9]+)/i.exec(token);
    const open = /^<\s*([a-z0-9]+)/i.exec(token);
    if (!close && !open) continue;
    const name = (close?.[1] || open?.[1]).toLowerCase();
    const closing = Boolean(close);
    const selfClosing = /\/\s*>$/.test(token) || ['br', 'hr', 'img', 'source', 'wbr'].includes(name);

    if (['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'pre'].includes(name)) {
      if (closing) newParagraph();
      else if (paragraph.text) newParagraph();
      if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(name)) {
        warn('heading_style_not_preserved', 'Heading text is retained as a paragraph; its heading style is not yet exported.');
      }
      if (name === 'li' || name === 'blockquote' || name === 'pre') {
        warn('paragraph_structure_approximated', 'List, quotation or preformatted layout is represented as ordinary paragraph text.');
      }
      continue;
    }

    if (name === 'ul' || name === 'ol') {
      if (!closing) listDepth += 1;
      else listDepth = Math.max(0, listDepth - 1);
      if (!closing) warn('list_formatting_not_preserved', 'List markers and nesting are not yet represented in the OneNote export subset.');
      continue;
    }
    if (name === 'table' || name === 'thead' || name === 'tbody' || name === 'tfoot') {
      if (!closing) tableDepth += 1;
      else tableDepth = Math.max(0, tableDepth - 1);
      if (!closing) warn('table_structure_not_preserved', 'Table content is retained in reading order, but table structure is not yet represented.');
      continue;
    }
    if (name === 'tr' || name === 'td' || name === 'th') {
      if (name !== 'tr' && !closing && paragraph.text) appendText(paragraph, '\t', style);
      if (name === 'tr' && closing) newParagraph();
      continue;
    }

    if (name === 'br' || name === 'hr') {
      if (!closing) newParagraph();
      continue;
    }
    if (name === 'img') {
      if (!closing) {
        const alt = /\balt\s*=\s*(['"])([\s\S]*?)\1/i.exec(token)?.[2];
        if (alt) appendText(paragraph, '[Image: ' + decodeHtmlEntities(alt) + ']', style);
        warn('inline_image_position_not_preserved', 'An inline image is not yet placed at its original position; review the attachment list.');
      }
      continue;
    }

    const formatKey = {
      b: 'bold', strong: 'bold',
      i: 'italic', em: 'italic',
      u: 'underline',
      s: 'strikethrough', strike: 'strikethrough', del: 'strikethrough',
      sup: 'superscript', sub: 'subscript'
    }[name];

    if (formatKey) {
      if (closing) {
        for (let index = stack.length - 1; index >= 0; index -= 1) {
          if (stack[index].tag === name) {
            Object.assign(style, stack[index].previous);
            stack.splice(index, 1);
            break;
          }
        }
      } else {
        stack.push({ tag: name, previous: { ...style } });
        style[formatKey] = true;
      }
      continue;
    }

    if (name === 'a') {
      if (closing) {
        for (let index = stack.length - 1; index >= 0; index -= 1) {
          if (stack[index].tag === 'a') {
            Object.assign(style, stack[index].previous);
            stack.splice(index, 1);
            break;
          }
        }
      } else {
        const rawHref = /\bhref\s*=\s*(['"])([\s\S]*?)\1/i.exec(token)?.[2];
        const link = safeLink(rawHref);
        stack.push({ tag: 'a', previous: { ...style } });
        style.link = link;
        if (rawHref && !link) warn('link_not_preserved', 'An unsupported or unsafe link destination was not exported.');
      }
      continue;
    }

    if (!['span', 'font', 'section', 'article', 'main', 'header', 'footer', 'small', 'mark', 'code'].includes(name)) {
      warn('html_element_approximated', 'A page element (' + name.slice(0, 40) + ') was reduced to its text content.');
    }
    if (selfClosing && paragraph.text && (name === 'wbr')) appendText(paragraph, '', style);
  }

  finishParagraph(paragraph, blocks);
  if (listDepth > 0) warn('list_structure_incomplete', 'A list was not fully represented in the exported content.');
  if (tableDepth > 0) warn('table_structure_incomplete', 'A table was not fully represented in the exported content.');
  return blocks;
}

function textToParagraphBlocks(value) {
  return String(value).split(/\r\n|\n|\r/).map(line => ({
    kind: 'paragraph',
    text: line,
    alignment: 'left',
    runs: []
  })).filter(block => block.text.length > 0);
}

function addWarning(warnings, warning) {
  if (warnings.length >= LIMITS.maxWarnings) return;
  const key = [warning.code, warning.pageId || '', warning.message].join('\u001f');
  if (warnings.some(existing => [existing.code, existing.pageId || '', existing.message].join('\u001f') === key)) return;
  warnings.push(warning);
}

function pageHierarchy(section) {
  if (!Array.isArray(section.pages) || section.pages.length < 1) {
    fail('invalid_export_manifest', 'Section "' + String(section.title || 'Untitled') + '" has no valid pages.');
  }
  const pageById = new Map();
  for (const page of section.pages) {
    if (!isRecord(page) || typeof page.id !== 'string' || !page.id.trim() || pageById.has(page.id)) {
      fail('invalid_page_hierarchy', 'A section contains an invalid or duplicate page ID.');
    }
    pageById.set(page.id, page);
  }

  const levels = new Map();
  const paths = new Map();
  const visiting = new Set();
  const resolve = pageId => {
    if (levels.has(pageId)) return levels.get(pageId);
    if (visiting.has(pageId)) fail('invalid_page_hierarchy', 'The Brightdesk page hierarchy contains a cycle.');
    const page = pageById.get(pageId);
    if (!page) fail('invalid_page_hierarchy', 'A Brightdesk page refers to a missing parent page.');
    visiting.add(pageId);
    const parentId = page.parentPageId || null;
    let level = 1;
    let path = [boundedText(page.title, 'page title', LIMITS.maxPageTitleLength)];
    if (parentId) {
      if (!pageById.has(parentId)) fail('invalid_page_hierarchy', 'A Brightdesk page refers to a parent outside its section.');
      level = resolve(parentId) + 1;
      path = [...paths.get(parentId), boundedText(page.title, 'page title', LIMITS.maxPageTitleLength)];
    }
    visiting.delete(pageId);
    levels.set(pageId, level);
    paths.set(pageId, path);
    return level;
  };

  for (const page of section.pages) resolve(page.id);
  const overDepth = section.pages
    .filter(page => levels.get(page.id) > 3)
    .map(page => paths.get(page.id).join(' / '));
  if (overDepth.length) {
    fail(
      'page_depth_exceeded',
      'OneNote supports page levels 1 through 3. Move these pages in Brightdesk Notes before exporting this notebook.',
      overDepth
    );
  }

  return { levels, paths, pageById };
}

function groupSegments(group) {
  const metadata = isRecord(group.sourceMetadata) ? group.sourceMetadata : {};
  const sourceGroups = Array.isArray(metadata.sourceGroups) ? metadata.sourceGroups : null;
  const fromPath = Array.isArray(metadata.sourceGroupPath) ? metadata.sourceGroupPath : null;
  const fromGroups = sourceGroups ? sourceGroups.map(item => item?.title) : null;
  if (fromPath && fromGroups && JSON.stringify(fromPath) !== JSON.stringify(fromGroups)) {
    fail('invalid_export_manifest', 'A section-group path conflicts with its preserved source-group records.');
  }
  const segments = fromPath || fromGroups || [group.title];
  if (segments.length < 1 || segments.length > LIMITS.maxGroupDepth ||
      segments.some(segment => typeof segment !== 'string' || !segment.trim() || segment.length > LIMITS.maxGroupTitleLength)) {
    fail('invalid_export_manifest', 'A section group contains an invalid or excessive hierarchy path.');
  }

  // Preserve the identity of imported groups where the source format supplied
  // stable IDs. Locally created Brightdesk groups use their own ID, so two
  // groups with the same display title are never accidentally collapsed.
  let identities;
  if (sourceGroups && sourceGroups.length === segments.length &&
      sourceGroups.every(item => isRecord(item) &&
        ((typeof item.id === 'string' && item.id.trim()) ||
          (typeof item.identityKey === 'string' && item.identityKey.trim())))) {
    identities = sourceGroups.map(item =>
      typeof item.id === 'string' && item.id.trim()
        ? 'id:' + item.id
        : 'key:' + item.identityKey
    );
  } else if (fromPath) {
    identities = segments.map((segment, index) =>
      index === segments.length - 1 ? 'leaf:' + group.id : 'path:' + segment
    );
  } else {
    identities = ['id:' + group.id];
  }
  return { segments, identities };
}

function buildSectionGroups(groups, createId, warnings, registerSourceId) {
  if (!Array.isArray(groups)) fail('invalid_export_manifest', 'The section-group collection is invalid.');
  if (groups.length > LIMITS.maxSectionGroups) fail('content_limit_exceeded', 'A notebook can contain no more than 500 section groups.');
  const output = [];
  const groupIdMap = new Map();
  const pathIdMap = new Map();
  let order = 0;

  for (const source of groups) {
    if (!isRecord(source)) fail('invalid_export_manifest', 'The notebook contains an invalid section group.');
    const sourceId = sourceIdentifier(source.id, 'section group');
    registerSourceId(sourceId, 'section group');
    if (groupIdMap.has(sourceId)) fail('invalid_export_manifest', 'The notebook contains a duplicate section-group ID.');
    const { segments, identities } = groupSegments(source);
    let parentExportId = null;
    const keyParts = [];
    for (let index = 0; index < segments.length; index += 1) {
      keyParts.push(identities[index]);
      const key = JSON.stringify(keyParts);
      let entry = pathIdMap.get(key);
      if (!entry) {
        entry = {
          sourceId: index === segments.length - 1 ? sourceId : null,
          exportId: makeExportId(createId),
          title: segments[index],
          parentExportId,
          order: index === segments.length - 1 && Number.isSafeInteger(source.order) && source.order >= 0 ? source.order : order++
        };
        pathIdMap.set(key, entry);
        output.push(entry);
      } else if (index === segments.length - 1) {
        entry.sourceId = sourceId;
      }
      parentExportId = entry.exportId;
    }
    groupIdMap.set(sourceId, parentExportId);
  }

  if (warnings && output.length > groups.length) {
    addWarning(warnings, {
      scope: 'notebook',
      code: 'section_group_hierarchy_reconstructed',
      message: 'Nested section-group paths from imported notebook metadata were reconstructed for OneNote.'
    });
  }
  return { output, groupIdMap };
}

function buildAttachments(notebook, sections, createId, warnings, registerSourceId) {
  const output = [];
  const byPage = new Map();
  const ids = new Set();
  let totalBytes = 0;

  for (const section of sections) {
    for (const page of section.pages) {
      const pageAttachments = page.attachments === undefined ? [] : page.attachments;
      if (!Array.isArray(pageAttachments) || pageAttachments.length > LIMITS.maxAttachmentsPerPage) {
        fail('content_limit_exceeded', 'A page exceeds the 20 attachment export limit.');
      }
      const exportIds = [];
      for (const attachment of pageAttachments) {
        if (!isRecord(attachment) || !UUID_V4.test(attachment.id || '') ||
            ids.has(attachment.id) ||
            typeof attachment.fileName !== 'string' ||
            !attachment.fileName.trim() ||
            attachment.fileName.length > 255 ||
            /[\\/\u0000-\u001f\u007f]/.test(attachment.fileName) ||
            attachment.fileName === '.' || attachment.fileName === '..' ||
            typeof attachment.mimeType !== 'string' || attachment.mimeType.length > 127 ||
            !MIME_TYPE.test(attachment.mimeType) ||
            !Number.isSafeInteger(attachment.sizeBytes) || attachment.sizeBytes < 0 ||
            attachment.sizeBytes > LIMITS.maxAttachmentBytes ||
            typeof attachment.sha256 !== 'string' || !SHA256.test(attachment.sha256)) {
          fail('invalid_attachment_metadata', 'A Notes attachment has invalid identity, name, MIME type, size or SHA-256 metadata.');
        }
        ids.add(attachment.id);
        registerSourceId(attachment.id.toLowerCase(), 'attachment');
        totalBytes += attachment.sizeBytes;
        if (output.length >= LIMITS.maxAttachments) fail('content_limit_exceeded', 'The notebook exceeds the 100 attachment export limit.');
        if (totalBytes > LIMITS.maxTotalAttachmentBytes) fail('content_limit_exceeded', 'The notebook attachments exceed the 20 MiB total export limit.');
        const extensionMatch = /\.([a-z0-9]{1,10})$/i.exec(attachment.fileName);
        const extension = (extensionMatch?.[1] || 'bin').toLowerCase();
        const exportId = makeExportId(createId);
        output.push({
          exportId,
          sourceId: attachment.id.toLowerCase(),
          pageSourceId: page.id,
          fileName: attachment.fileName,
          mimeType: attachment.mimeType.toLowerCase(),
          sizeBytes: attachment.sizeBytes,
          sha256: attachment.sha256.toLowerCase(),
          relativePath: 'assets/' + exportId + '.' + extension
        });
        exportIds.push(exportId);
      }
      byPage.set(page.id, exportIds);
    }
  }
  return { output, byPage };
}

function createOneNoteExportManifest(notebook, options = {}) {
  if (!isRecord(notebook)) fail('invalid_export_manifest', 'A Brightdesk Notes notebook is required for OneNote export.');
  if (typeof options.sanitizeHtml !== 'function') fail('sanitizer_required', 'The Notes HTML sanitizer is required before OneNote export.');
  const createId = typeof options.createId === 'function'
    ? options.createId
    : () => globalThis.crypto.randomUUID();
  const warnings = [];
  const sourceIds = new Set();
  const registerSourceId = (value, label) => {
    const key = value.toLocaleLowerCase('en-US');
    if (sourceIds.has(key)) fail('invalid_export_manifest', 'The notebook contains a duplicate source ID for ' + label + '.');
    sourceIds.add(key);
  };
  const notebookId = sourceIdentifier(notebook.id, 'notebook');
  registerSourceId(notebookId, 'notebook');
  const notebookTitle = boundedText(notebook.title, 'notebook title', LIMITS.maxNotebookTitleLength);
  if (!Array.isArray(notebook.sections) || notebook.sections.length < 1 || notebook.sections.length > LIMITS.maxSections) {
    fail('invalid_export_manifest', 'A notebook must contain between 1 and 500 sections.');
  }
  if (notebook.color) {
    addWarning(warnings, { scope: 'notebook', code: 'notebook_colour_not_exported', message: 'Notebook colour is retained in Brightdesk Notes but is not yet encoded in the OneNote export subset.' });
  }

  const { output: sectionGroups, groupIdMap } = buildSectionGroups(
    notebook.sectionGroups === undefined ? [] : notebook.sectionGroups, createId, warnings, registerSourceId
  );
  const sections = [];
  let totalPages = 0;
  let totalBlocks = 0;
  let totalTextBytes = 0;

  const sectionSources = [...notebook.sections].sort((a, b) =>
    (Number.isSafeInteger(a?.order) ? a.order : 0) - (Number.isSafeInteger(b?.order) ? b.order : 0)
  );
  for (const source of sectionSources) {
    if (!isRecord(source)) fail('invalid_export_manifest', 'The notebook contains an invalid section.');
    const sourceId = sourceIdentifier(source.id, 'section');
    registerSourceId(sourceId, 'section');
    const title = boundedText(source.title, 'section title', LIMITS.maxSectionTitleLength);
    if (source.groupId && !groupIdMap.has(source.groupId)) {
      fail('invalid_export_manifest', 'A section refers to a missing section group.');
    }
    if (source.color) {
      addWarning(warnings, { scope: 'section', sectionId: sourceId, code: 'section_colour_not_exported', message: 'Section colour is retained in Brightdesk Notes but is not yet encoded in the OneNote export subset.' });
    }
    const hierarchy = pageHierarchy(source);
    for (const page of source.pages) registerSourceId(sourceIdentifier(page.id, 'page'), 'page');
    const pageExportIds = new Map(source.pages.map(page => [page.id, makeExportId(createId)]));
    const pages = [];
    const orderedPages = [...source.pages].sort((a, b) =>
      (Number.isSafeInteger(a?.order) ? a.order : 0) - (Number.isSafeInteger(b?.order) ? b.order : 0)
    );
    for (const page of orderedPages) {
      totalPages += 1;
      if (totalPages > LIMITS.maxPages) fail('content_limit_exceeded', 'The notebook exceeds the 20,000 page export limit.');
      const pageTitle = boundedText(page.title, 'page title', LIMITS.maxPageTitleLength);
      if (typeof page.content !== 'string' || utf8Bytes(page.content) > LIMITS.maxPageContentBytes) {
        fail('page_content_limit_exceeded', 'Page "' + pageTitle + '" exceeds the 1 MiB OneNote export content limit.');
      }
      let blocks;
      if (page.format === 'text') {
        blocks = textToParagraphBlocks(page.content);
      } else if (page.format === 'html') {
        let sanitised;
        try { sanitised = options.sanitizeHtml(page.content); }
        catch { fail('unsafe_html_content', 'Page "' + pageTitle + '" could not be sanitised for OneNote export.'); }
        if (typeof sanitised !== 'string') fail('unsafe_html_content', 'The Notes HTML sanitizer returned an invalid value.');
        if (utf8Bytes(sanitised) > LIMITS.maxPageContentBytes) fail('page_content_limit_exceeded', 'The sanitised page content exceeds the 1 MiB OneNote export limit.');
        blocks = htmlToParagraphBlocks(sanitised, page, warnings);
      } else {
        fail('invalid_export_manifest', 'Page "' + pageTitle + '" has an unsupported content format.');
      }
      if (page.inkStrokes?.length) addWarning(warnings, { scope: 'page', pageId: page.id, pageTitle, code: 'page_ink_not_exported', message: 'Brightdesk drawing strokes are not yet represented in the first OneNote export subset.' });
      if (page.versions?.length) addWarning(warnings, { scope: 'page', pageId: page.id, pageTitle, code: 'page_versions_not_exported', message: 'Brightdesk page version history remains in Brightdesk Notes and is not represented in the first OneNote export subset.' });
      if (page.tags?.length) addWarning(warnings, { scope: 'page', pageId: page.id, pageTitle, code: 'page_tags_not_exported', message: 'Brightdesk page tags are not yet represented in the first OneNote export subset.' });
      if (page.reminderAt) addWarning(warnings, { scope: 'page', pageId: page.id, pageTitle, code: 'page_reminder_not_exported', message: 'Brightdesk reminders remain in Brightdesk Notes and are not represented in the first OneNote export subset.' });
      if ((page.backgroundColor && String(page.backgroundColor).toLowerCase() !== '#ffffff') || (page.backgroundPattern && page.backgroundPattern !== 'none')) addWarning(warnings, { scope: 'page', pageId: page.id, pageTitle, code: 'page_background_not_exported', message: 'Brightdesk page background styling is not yet represented in the first OneNote export subset.' });
      if (page.permissions?.length) addWarning(warnings, { scope: 'page', pageId: page.id, pageTitle, code: 'page_permissions_not_exported', message: 'Brightdesk local permissions are not copied into OneNote files.' });

      totalBlocks += blocks.length;
      if (totalBlocks > LIMITS.maxBlocks) fail('content_limit_exceeded', 'The notebook contains too many export content blocks.');
      for (const block of blocks) {
        totalTextBytes += utf8Bytes(block.text);
        if (totalTextBytes > LIMITS.maxTotalTextBytes) fail('content_limit_exceeded', 'The notebook text exceeds the 4 MiB OneNote export limit.');
        const utf16Length = block.text.length;
        for (const run of block.runs) {
          if (!Number.isSafeInteger(run.start) || !Number.isSafeInteger(run.end) ||
              run.start < 0 || run.end <= run.start || run.end > utf16Length) {
            fail('invalid_export_manifest', 'A rich-text run is outside its paragraph text.');
          }
        }
      }
      const parentId = page.parentPageId || null;
      pages.push({
        sourceId: sourceIdentifier(page.id, 'page'),
        exportId: pageExportIds.get(page.id),
        title: pageTitle,
        pageLevel: hierarchy.levels.get(page.id),
        parentExportId: parentId ? pageExportIds.get(parentId) : null,
        order: Number.isSafeInteger(page.order) && page.order >= 0 ? page.order : 0,
        createdAt: normaliseTimestamp(page.createdAt, 'page creation'),
        updatedAt: normaliseTimestamp(page.updatedAt, 'page update'),
        blocks,
        attachmentIds: []
      });
    }

    const sectionId = makeExportId(createId);
    sections.push({
      sourceId,
      exportId: sectionId,
      title,
      groupId: source.groupId ? groupIdMap.get(source.groupId) : null,
      order: Number.isSafeInteger(source.order) && source.order >= 0 ? source.order : 0,
      createdAt: normaliseTimestamp(source.createdAt, 'section creation'),
      updatedAt: normaliseTimestamp(source.updatedAt, 'section update'),
      pages
    });
  }

  const attachmentResult = buildAttachments(notebook, sectionSources, createId, warnings, registerSourceId);
  for (const section of sections) {
    for (const page of section.pages) page.attachmentIds = attachmentResult.byPage.get(page.sourceId) || [];
  }

  if (notebook.permissions?.length) {
    addWarning(warnings, { scope: 'notebook', code: 'notebook_permissions_not_exported', message: 'Brightdesk local permissions are not copied into OneNote files.' });
  }
  const manifest = {
    schemaVersion: ONENOTE_EXPORT_MANIFEST_SCHEMA_VERSION,
    formatProfile: ONENOTE_EXPORT_FORMAT_PROFILE,
    notebook: {
      sourceId: notebookId,
      exportId: makeExportId(createId),
      title: notebookTitle,
      createdAt: normaliseTimestamp(notebook.createdAt, 'notebook creation'),
      updatedAt: normaliseTimestamp(notebook.updatedAt, 'notebook update')
    },
    sectionGroups,
    sections,
    attachments: attachmentResult.output,
    warnings
  };
  const bytes = utf8Bytes(JSON.stringify(manifest));
  if (bytes > LIMITS.maxManifestBytes) fail('content_limit_exceeded', 'The OneNote export manifest exceeds the 20 MiB size limit.');
  return manifest;
}

function hasOnlyKeys(value, allowed) {
  if (!isRecord(value)) return false;
  const keys = Object.keys(value);
  return keys.length === allowed.length && keys.every(key => allowed.includes(key));
}

function validateManifestTimestamp(value) {
  return value === null || (typeof value === 'string' &&
    value.endsWith('Z') && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value);
}

function validateOneNoteExportManifest(manifest) {
  const invalidManifest = () => fail('invalid_export_manifest', 'The OneNote export manifest does not match the supported bounded schema.');
  const sourceIds = new Set();
  const exportIds = new Set();
  const registerSource = value => {
    if (typeof value !== 'string' || !value.trim() || value.length > 128) invalidManifest();
    const key = value.toLocaleLowerCase('en-US');
    if (sourceIds.has(key)) invalidManifest();
    sourceIds.add(key);
  };
  const registerExport = value => {
    if (typeof value !== 'string' || !UUID_V4.test(value) || value !== value.toLowerCase() || exportIds.has(value)) invalidManifest();
    exportIds.add(value);
  };
  const validateTime = value => {
    if (value !== null && !validateManifestTimestamp(value)) invalidManifest();
  };

  if (!hasOnlyKeys(manifest, ['schemaVersion', 'formatProfile', 'notebook', 'sectionGroups', 'sections', 'attachments', 'warnings']) ||
      manifest.schemaVersion !== ONENOTE_EXPORT_MANIFEST_SCHEMA_VERSION ||
      !hasOnlyKeys(manifest.formatProfile, ['id', 'msOnestoreRevision', 'msOneRevision']) ||
      manifest.formatProfile.id !== 'microsoft-onenote-desktop' ||
      manifest.formatProfile.msOnestoreRevision !== '13.3' ||
      manifest.formatProfile.msOneRevision !== '3.4' ||
      !hasOnlyKeys(manifest.notebook, ['sourceId', 'exportId', 'title', 'createdAt', 'updatedAt']) ||
      !Array.isArray(manifest.sectionGroups) || manifest.sectionGroups.length > LIMITS.maxSectionGroups ||
      !Array.isArray(manifest.sections) || manifest.sections.length < 1 || manifest.sections.length > LIMITS.maxSections ||
      !Array.isArray(manifest.attachments) || manifest.attachments.length > LIMITS.maxAttachments ||
      !Array.isArray(manifest.warnings) || manifest.warnings.length > LIMITS.maxWarnings) {
    invalidManifest();
  }

  registerSource(manifest.notebook.sourceId);
  registerExport(manifest.notebook.exportId);
  boundedText(manifest.notebook.title, 'notebook title', LIMITS.maxNotebookTitleLength);
  validateTime(manifest.notebook.createdAt);
  validateTime(manifest.notebook.updatedAt);

  const groupIds = new Set();
  const groupParents = new Map();
  for (const group of manifest.sectionGroups) {
    if (!hasOnlyKeys(group, ['sourceId', 'exportId', 'title', 'parentExportId', 'order']) ||
        !(group.sourceId === null || typeof group.sourceId === 'string') ||
        !(group.parentExportId === null || typeof group.parentExportId === 'string') ||
        !Number.isSafeInteger(group.order) || group.order < 0) invalidManifest();
    if (group.sourceId !== null) registerSource(group.sourceId);
    registerExport(group.exportId);
    boundedText(group.title, 'section-group title', LIMITS.maxGroupTitleLength);
    groupIds.add(group.exportId);
    groupParents.set(group.exportId, group.parentExportId);
  }
  for (const group of manifest.sectionGroups) {
    let current = group.parentExportId;
    const seen = new Set();
    let depth = 1;
    while (current !== null) {
      if (!groupIds.has(current) || seen.has(current) || depth > LIMITS.maxGroupDepth) invalidManifest();
      seen.add(current);
      current = groupParents.get(current);
      depth += 1;
    }
  }

  const sectionIds = new Set();
  const pageByExportId = new Map();
  const pageBySourceId = new Map();
  let totalPages = 0;
  let totalBlocks = 0;
  let totalTextBytes = 0;
  for (const section of manifest.sections) {
    if (!hasOnlyKeys(section, ['sourceId', 'exportId', 'title', 'groupId', 'order', 'createdAt', 'updatedAt', 'pages']) ||
        !(section.groupId === null || typeof section.groupId === 'string') ||
        !Number.isSafeInteger(section.order) || section.order < 0 ||
        !Array.isArray(section.pages) || section.pages.length < 1) invalidManifest();
    registerSource(section.sourceId);
    registerExport(section.exportId);
    if (sectionIds.has(section.exportId)) invalidManifest();
    sectionIds.add(section.exportId);
    boundedText(section.title, 'section title', LIMITS.maxSectionTitleLength);
    if (section.groupId !== null && !groupIds.has(section.groupId)) invalidManifest();
    validateTime(section.createdAt);
    validateTime(section.updatedAt);

    for (const page of section.pages) {
      totalPages += 1;
      if (totalPages > LIMITS.maxPages ||
          !hasOnlyKeys(page, ['sourceId', 'exportId', 'title', 'pageLevel', 'parentExportId', 'order', 'createdAt', 'updatedAt', 'blocks', 'attachmentIds']) ||
          !Number.isSafeInteger(page.pageLevel) || page.pageLevel < 1 || page.pageLevel > 3 ||
          !(page.parentExportId === null || typeof page.parentExportId === 'string') ||
          !Number.isSafeInteger(page.order) || page.order < 0 ||
          !Array.isArray(page.blocks) || !Array.isArray(page.attachmentIds) ||
          page.attachmentIds.length > LIMITS.maxAttachmentsPerPage) invalidManifest();
      registerSource(page.sourceId);
      registerExport(page.exportId);
      boundedText(page.title, 'page title', LIMITS.maxPageTitleLength);
      validateTime(page.createdAt);
      validateTime(page.updatedAt);
      pageByExportId.set(page.exportId, { page, sectionExportId: section.exportId });
      pageBySourceId.set(page.sourceId, page);
      if (page.pageLevel === 1 && page.parentExportId !== null ||
          page.pageLevel > 1 && page.parentExportId === null) invalidManifest();

      for (const block of page.blocks) {
        totalBlocks += 1;
        if (totalBlocks > LIMITS.maxBlocks ||
            !hasOnlyKeys(block, ['kind', 'text', 'alignment', 'runs']) ||
            block.kind !== 'paragraph' || typeof block.text !== 'string' ||
            utf8Bytes(block.text) > LIMITS.maxPageContentBytes ||
            !['left', 'center', 'right', 'justify'].includes(block.alignment) ||
            !Array.isArray(block.runs) || block.runs.length > LIMITS.maxRunsPerParagraph) invalidManifest();
        totalTextBytes += utf8Bytes(block.text);
        if (totalTextBytes > LIMITS.maxTotalTextBytes) invalidManifest();
        let previousEnd = 0;
        for (const run of block.runs) {
          if (!hasOnlyKeys(run, ['start', 'end', 'bold', 'italic', 'underline', 'strikethrough', 'superscript', 'subscript', 'link']) ||
              !Number.isSafeInteger(run.start) || !Number.isSafeInteger(run.end) ||
              run.start < previousEnd || run.end <= run.start || run.end > block.text.length ||
              !['bold', 'italic', 'underline', 'strikethrough', 'superscript', 'subscript'].every(key => typeof run[key] === 'boolean') ||
              !(run.link === null || safeLink(run.link) === run.link)) invalidManifest();
          previousEnd = run.end;
        }
      }
    }
  }

  for (const { page, sectionExportId } of pageByExportId.values()) {
    if (page.parentExportId !== null) {
      const parent = pageByExportId.get(page.parentExportId);
      if (!parent || parent.sectionExportId !== sectionExportId || parent.page.pageLevel + 1 !== page.pageLevel) {
        invalidManifest();
      }
    }
  }

  const attachmentIds = new Set();
  const attachmentSources = new Set();
  const attachmentOwner = new Map();
  let totalAttachmentBytes = 0;
  for (const attachment of manifest.attachments) {
    if (!hasOnlyKeys(attachment, ['exportId', 'sourceId', 'pageSourceId', 'fileName', 'mimeType', 'sizeBytes', 'sha256', 'relativePath']) ||
        typeof attachment.sourceId !== 'string' || !UUID_V4.test(attachment.sourceId) ||
        attachment.sourceId !== attachment.sourceId.toLowerCase() ||
        typeof attachment.pageSourceId !== 'string' || !pageBySourceId.has(attachment.pageSourceId) ||
        typeof attachment.fileName !== 'string' || !attachment.fileName.trim() || attachment.fileName.length > 255 ||
        /[\\/\u0000-\u001f\u007f]/.test(attachment.fileName) || attachment.fileName === '.' || attachment.fileName === '..' ||
        typeof attachment.mimeType !== 'string' || attachment.mimeType.length > 127 || !MIME_TYPE.test(attachment.mimeType) ||
        !Number.isSafeInteger(attachment.sizeBytes) || attachment.sizeBytes < 0 || attachment.sizeBytes > LIMITS.maxAttachmentBytes ||
        typeof attachment.sha256 !== 'string' || !SHA256.test(attachment.sha256) ||
        typeof attachment.relativePath !== 'string') invalidManifest();
    registerSource(attachment.sourceId);
    registerExport(attachment.exportId);
    if (attachmentIds.has(attachment.exportId) || attachmentSources.has(attachment.sourceId)) invalidManifest();
    attachmentIds.add(attachment.exportId);
    attachmentSources.add(attachment.sourceId);
    const extension = /\.([a-z0-9]{1,10})$/i.exec(attachment.fileName)?.[1]?.toLowerCase() || 'bin';
    if (attachment.relativePath !== 'assets/' + attachment.exportId + '.' + extension) invalidManifest();
    totalAttachmentBytes += attachment.sizeBytes;
    if (totalAttachmentBytes > LIMITS.maxTotalAttachmentBytes) invalidManifest();
    attachmentOwner.set(attachment.exportId, attachment.pageSourceId);
  }

  const referencedAttachmentIds = new Set();
  for (const { page } of pageByExportId.values()) {
    for (const attachmentId of page.attachmentIds) {
      if (typeof attachmentId !== 'string' || referencedAttachmentIds.has(attachmentId) ||
          attachmentOwner.get(attachmentId) !== page.sourceId) invalidManifest();
      referencedAttachmentIds.add(attachmentId);
    }
  }
  if (referencedAttachmentIds.size !== manifest.attachments.length) invalidManifest();

  for (const warning of manifest.warnings) {
    const allowed = ['scope', 'pageId', 'pageTitle', 'sectionId', 'code', 'message'];
    if (!isRecord(warning) || Object.keys(warning).some(key => !allowed.includes(key)) ||
        !['notebook', 'section', 'page'].includes(warning.scope) ||
        typeof warning.code !== 'string' || !warning.code.trim() || warning.code.length > 128 ||
        typeof warning.message !== 'string' || !warning.message.trim() || warning.message.length > 2_000 ||
        warning.pageId !== undefined && (typeof warning.pageId !== 'string' || warning.pageId.length > 128) ||
        warning.pageTitle !== undefined && (typeof warning.pageTitle !== 'string' || warning.pageTitle.length > LIMITS.maxPageTitleLength) ||
        warning.sectionId !== undefined && (typeof warning.sectionId !== 'string' || warning.sectionId.length > 128)) invalidManifest();
  }

  return manifest;
}

function serialiseOneNoteExportManifest(manifest) {
  validateOneNoteExportManifest(manifest);
  const text = JSON.stringify(manifest);
  if (utf8Bytes(text) > LIMITS.maxManifestBytes) fail('content_limit_exceeded', 'The OneNote export manifest exceeds the 20 MiB size limit.');
  return text;
}

const BrightdeskNotesOneNoteExport = Object.freeze({
  ONENOTE_EXPORT_MANIFEST_SCHEMA_VERSION,
  ONENOTE_EXPORT_FORMAT_PROFILE,
  LIMITS,
  OneNoteExportPlanningError,
  createOneNoteExportManifest,
  validateOneNoteExportManifest,
  serialiseOneNoteExportManifest
});

if (typeof window !== 'undefined') {
  window.BrightdeskNotesOneNoteExport = BrightdeskNotesOneNoteExport;
}

if (typeof module !== 'undefined' && module.exports) module.exports = BrightdeskNotesOneNoteExport;
})();
