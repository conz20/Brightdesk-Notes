// Keeps this script's names out of the scope that all page scripts share.
(() => {
'use strict';

const NotesService = (() => {
  if (typeof module !== 'undefined' && module.exports) return require('./notes-service');
  return typeof window !== 'undefined' ? window.BrightdeskNotesService : null;
})();

const LIMITS = Object.freeze({
  maxSections: 500,
  maxGroups: 500,
  maxPages: 20_000,
  maxBlocksPerPage: 10_000,
  maxTotalBlocks: 100_000,
  maxTableRows: 5_000,
  maxTableColumns: 1_000,
  maxTableCells: 100_000,
  maxTextPerValue: 1_000_000,
  maxTotalText: 4_000_000,
  maxWarnings: 10_000,
  maxReportWarnings: 150,
  maxImportReportContent: 2 * 1024 * 1024,
  maxAttachments: 100,
  maxAttachmentBytes: 10 * 1024 * 1024,
  maxTotalAttachmentBytes: 20 * 1024 * 1024,
  maxInkStrokesPerPage: 500,
  maxInkPointsPerStroke: 5_000,
  maxTotalInkPointsPerPage: 100_000,
  maxTagsPerPage: 20,
  maxTagLength: 32,
  maxPageTitleLength: 200,
  maxSectionTitleLength: 200,
  maxGroupTitleLength: 200,
  maxNotebookTitleLength: 200,
  maxContentPerPage: 10 * 1024 * 1024,
  maxTotalContent: 64 * 1024 * 1024
});

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function boundedText(value, maximum, label, allowEmpty = true) {
  if (typeof value !== 'string' || value.length > maximum || (!allowEmpty && !value.trim()) ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) {
    throw new Error('The OneNote import contains invalid ' + label + '.');
  }
  return value;
}

function safeLink(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 2_048 || /[\u0000-\u0020\u007f]/.test(value)) return null;
  try {
    const url = new URL(value);
    if (!['https:', 'http:', 'mailto:'].includes(url.protocol) || url.username || url.password || url.href.length > 2_048) return null;
    return url.href;
  } catch {
    return null;
  }
}

function makeWarning(warnings, warning) {
  if (warnings.length >= LIMITS.maxWarnings) return;
  const item = {
    scope: boundedText(String(warning.scope || 'import'), 32, 'warning scope', false),
    code: boundedText(String(warning.code || 'import_warning'), 80, 'warning code', false),
    message: boundedText(String(warning.message || 'Some OneNote content could not be imported.'), 2_000, 'warning message')
  };
  if (warning.pageId) item.pageId = boundedText(String(warning.pageId), 128, 'warning page identifier');
  if (warning.pageTitle) item.pageTitle = boundedText(String(warning.pageTitle), 200, 'warning page title');
  warnings.push(item);
}

function buildOneNoteImportReportHtml(warnings, labels = {}) {
  const label = (key, fallback, maximum = 1_000) => {
    const value = typeof labels[key] === 'string' && labels[key].trim() ? labels[key] : fallback;
    return escapeHtml(boundedText(value, maximum, 'import report label', false));
  };
  const title = label('title', 'OneNote import report', 200);
  const intro = label(
    'intro',
    'This page records recoverable issues found while importing the selected OneNote content. Review affected pages and compare important formatting or attachments with the original source.'
  );
  const totalWarningsLabel = label('totalWarnings', 'Total warnings', 100);
  const detailsListedLabel = label('detailsListed', 'warning detail(s) are listed below.', 200);
  const additionalTitle = label('additionalTitle', 'Additional warnings omitted', 200);
  const additionalDescription = label(
    'additionalDescription',
    '{count} additional warning(s) were not displayed here. Review the import summary for the total warning count.',
    500
  );
  const pageLabel = label('pageLabel', 'Page', 100);
  const sourcePageIdLabel = label('sourcePageIdLabel', 'Source page ID', 100);
  const codeLabel = label('codeLabel', 'Code', 100);
  const displayedWarnings = warnings.slice(0, LIMITS.maxReportWarnings);
  const omittedWarnings = warnings.length - displayedWarnings.length;
  const entries = displayedWarnings.map(warning => {
    const location = [
      warning.scope ? String(warning.scope) : 'import',
      warning.pageTitle ? pageLabel + ': ' + warning.pageTitle : '',
      warning.pageId ? sourcePageIdLabel + ': ' + warning.pageId : '',
      codeLabel + ': ' + warning.code
    ].filter(Boolean).join(' · ');
    return '<li><p><strong>' + escapeHtml(location) + '</strong></p><p>' +
      escapeHtml(warning.message) + '</p></li>';
  });
  if (omittedWarnings > 0) {
    entries.push('<li><p><strong>' + additionalTitle + '</strong></p><p>' +
      additionalDescription.replace('{count}', String(omittedWarnings)) +
      '</p></li>');
  }
  const html = '<h1>' + title + '</h1>' +
    '<p>' + intro + '</p>' +
    '<p>' + totalWarningsLabel + ': <strong>' + String(warnings.length) + '</strong>. ' +
    String(displayedWarnings.length) + ' ' + detailsListedLabel + '</p>' +
    '<ol>' + entries.join('') + '</ol>';
  if (html.length > LIMITS.maxImportReportContent) {
    throw new Error('The OneNote import report exceeded its content limit.');
  }
  return html;
}

function normaliseSourceTimestamp(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return null;
  try { return new Date(value).toISOString(); } catch { return null; }
}

function attachmentBytes(value, expectedSize) {
  let bytes;
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(value)) {
    bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  } else if (value instanceof ArrayBuffer) {
    bytes = new Uint8Array(value);
  } else if (ArrayBuffer.isView(value)) {
    bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  } else {
    throw new Error('The OneNote helper returned invalid attachment bytes.');
  }
  if (bytes.byteLength !== expectedSize) throw new Error('The OneNote attachment bytes do not match their declared size.');
  return new Uint8Array(bytes);
}

function hasExpectedImageSignature(bytes, extension) {
  if (extension === 'png') return bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  if (extension === 'jpg' || extension === 'jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (extension === 'gif') {
    const signature = String.fromCharCode(...bytes.subarray(0, 6));
    return bytes.length >= 6 && (signature === 'GIF87a' || signature === 'GIF89a');
  }
  if (extension === 'webp') return bytes.length >= 12 &&
    String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP';
  return false;
}

function safeImportedAttachmentName(displayName, extension, id) {
  const sourceName = boundedText(displayName || '', 1_024, 'attachment display name');
  const separator = Math.max(sourceName.lastIndexOf('/'), sourceName.lastIndexOf('\\'));
  const leaf = sourceName.slice(separator + 1);
  const cleaned = Array.from(leaf, character => {
    const code = character.charCodeAt(0);
    if (code < 32 || code === 127) return '';
    return /[<>:"|?*]/.test(character) ? '_' : character;
  }).join('').trim().replace(/[ .]+$/g, '');

  const safeExtension = String(extension || '').toLowerCase();
  if (!/^[a-z0-9]{1,10}$/.test(safeExtension)) throw new Error('The OneNote attachment extension is invalid.');
  const suffix = '.' + safeExtension;
  const withoutSuffix = cleaned.toLowerCase().endsWith(suffix)
    ? cleaned.slice(0, cleaned.length - suffix.length)
    : cleaned;
  let stem = withoutSuffix.slice(0, 180).trim().replace(/[ .]+$/g, '') ||
    ('OneNote attachment ' + id.slice(0, 8));
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(stem)) stem = '_' + stem;
  return stem + suffix;
}

function validateImportAttachments(sourceAttachments) {
  if (!Array.isArray(sourceAttachments) || sourceAttachments.length > LIMITS.maxAttachments) {
    throw new Error('The OneNote import contains an invalid or oversized attachment collection.');
  }
  const seen = new Set();
  let totalBytes = 0;
  return sourceAttachments.map(attachment => {
    if (!isRecord(attachment) ||
        typeof attachment.id !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(attachment.id) ||

        !['image', 'file'].includes(attachment.kind) ||
        typeof attachment.extension !== 'string' ||
        !/^[a-z0-9]{1,10}$/.test(attachment.extension) ||
        !Number.isSafeInteger(attachment.sizeBytes) ||
        attachment.sizeBytes < 1 ||
        attachment.sizeBytes > LIMITS.maxAttachmentBytes ||
        typeof attachment.sha256 !== 'string' ||
        !/^[a-f0-9]{64}$/i.test(attachment.sha256)) {
      throw new Error('The OneNote import contains invalid attachment metadata.');
    }
    if (attachment.kind === 'image' && !['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(attachment.extension)) {
      throw new Error('The OneNote import contains an unsupported image attachment extension.');
    }
    if (seen.has(attachment.id)) throw new Error('The OneNote import contains a duplicate attachment ID.');
    const bytes = attachmentBytes(attachment.data, attachment.sizeBytes);
    if (attachment.kind === 'image' && !hasExpectedImageSignature(bytes, attachment.extension)) {
      throw new Error('The OneNote image attachment does not match its supported image signature.');
    }
    totalBytes += bytes.byteLength;
    if (totalBytes > LIMITS.maxTotalAttachmentBytes) {
      throw new Error('The OneNote import exceeds the 20 MB total attachment limit.');
    }
    const fileName = safeImportedAttachmentName(attachment.displayName || attachment.fileName, attachment.extension, attachment.id);
    const validated = {
      id: attachment.id,
      kind: attachment.kind,
      fileName,
      displayName: fileName,
      extension: attachment.extension,
      sizeBytes: bytes.byteLength,
      sha256: attachment.sha256.toLowerCase(),
      data: bytes
    };
    seen.add(validated.id);
    return validated;
  });
}

function renderRichTextParagraph(block, context) {
  const text = boundedText(block.text, LIMITS.maxTextPerValue, 'paragraph text');
  const alignment = ['left', 'center', 'right'].includes(block.alignment) ? block.alignment : 'left';
  const runs = Array.isArray(block.runs) ? block.runs : [];
  let cursor = 0;
  let html = '';

  const appendSegment = (start, end, run) => {
    const value = text.slice(start, end);
    if (!value) return;
    let content = escapeHtml(value);
    if (run?.superscript) content = '<sup>' + content + '</sup>';
    else if (run?.subscript) content = '<sub>' + content + '</sub>';
    if (run?.strikethrough) content = '<s>' + content + '</s>';
    if (run?.underline) content = '<u>' + content + '</u>';
    if (run?.italic) content = '<em>' + content + '</em>';
    if (run?.bold) content = '<strong>' + content + '</strong>';
    const href = run?.link ? safeLink(run.link) : null;
    if (href) content = '<a href="' + escapeHtml(href) + '" rel="noopener noreferrer">' + content + '</a>';
    html += content;
  };

  for (const run of runs) {
    if (!isRecord(run) || !Number.isSafeInteger(run.start) || !Number.isSafeInteger(run.end) ||
        run.start < cursor || run.end <= run.start || run.end > text.length) {
      makeWarning(context.warnings, {
        scope: 'page', code: 'invalid_rich_text_run',
        message: 'A rich-text style range was invalid and was skipped.'
      });
      continue;
    }
    appendSegment(cursor, run.start, null);
    appendSegment(run.start, run.end, run);
    cursor = run.end;
  }
  appendSegment(cursor, text.length, null);

  const alignmentStyle = alignment === 'left' ? '' : ' style="text-align:' + alignment + '"';
  let ignoredTag = false;
  for (const tag of Array.isArray(block.tags) ? block.tags : []) {
    if (!isRecord(tag) || typeof tag.label !== 'string' || !tag.label.trim()) {
      ignoredTag = true;
      continue;
    }
    const label = tag.label.trim().slice(0, LIMITS.maxTagLength);
    if (context.pageTagSet?.has(label)) continue;
    if ((context.pageTagSet?.size ?? context.pageTags.length) >= LIMITS.maxTagsPerPage) {
      ignoredTag = true;
      continue;
    }
    if (context.pageTagSet) context.pageTagSet.add(label);
    context.pageTags.push(label);
  }
  if (ignoredTag && !context.tagLimitWarningIssued) {
    makeWarning(context.warnings, {
      scope: 'page', code: 'tag_limit_or_empty_tag',
      message: 'Some OneNote tags were empty, duplicated or exceeded Brightdesk Notes tag limits.',
      pageId: context.pageId,
      pageTitle: context.pageTitle
    });
    context.tagLimitWarningIssued = true;
  }
  return '<p' + alignmentStyle + '>' + html + '</p>';
}

function renderTable(block, context) {
  if (!Array.isArray(block.rows) || block.rows.length > LIMITS.maxTableRows) {
    throw new Error('A OneNote table exceeds the supported row limit.');
  }
  let html = '<table><tbody>';
  for (const row of block.rows) {
    if (!Array.isArray(row) || row.length > LIMITS.maxTableColumns) {
      throw new Error('A OneNote table exceeds the supported column limit.');
    }
    context.counters.tableCells += row.length;
    if (context.counters.tableCells > LIMITS.maxTableCells) {
      throw new Error('The OneNote import exceeds the total table-cell limit.');
    }
    html += '<tr>' + row.map(cell => '<td>' +
      escapeHtml(boundedText(cell, LIMITS.maxTextPerValue, 'table cell')) +
      '</td>').join('') + '</tr>';
  }
  return html + '</tbody></table>';
}

function normaliseOneNoteInkStrokes(rawStrokes) {
  if (!Array.isArray(rawStrokes) || rawStrokes.length > LIMITS.maxInkStrokesPerPage) {
    throw new Error('The OneNote page exceeds the ink stroke limit.');
  }
  let pointCount = 0;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const prepared = rawStrokes.map(stroke => {
    if (!isRecord(stroke) || typeof stroke.color !== 'string' ||
        !/^#[0-9a-f]{6}$/i.test(stroke.color) ||
        !Number.isFinite(stroke.width) || stroke.width < 1 || stroke.width > 20 ||
        !Array.isArray(stroke.points) || stroke.points.length < 2 ||
        stroke.points.length > LIMITS.maxInkPointsPerStroke) {
      throw new Error('The OneNote helper returned invalid handwriting stroke metadata.');
    }
    pointCount += stroke.points.length;
    if (pointCount > LIMITS.maxTotalInkPointsPerPage) {
      throw new Error('The OneNote page exceeds the total handwriting point limit.');
    }
    const points = stroke.points.map(point => {
      if (!Array.isArray(point) || point.length !== 2 ||
          !point.every(value => Number.isFinite(value) && Math.abs(value) <= 1_000_000_000)) {
        throw new Error('The OneNote helper returned invalid ink coordinates.');
      }
      minX = Math.min(minX, point[0]);
      minY = Math.min(minY, point[1]);
      maxX = Math.max(maxX, point[0]);
      maxY = Math.max(maxY, point[1]);
      return [point[0], point[1]];
    });
    return { color: stroke.color.toLowerCase(), width: stroke.width, points };
  });
  if (!prepared.length) return [];
  const centreX = (minX + maxX) / 2;
  const centreY = (minY + maxY) / 2;
  const scale = Math.max(maxX - minX, maxY - minY, 1);
  const halfExtent = 0.46;
  const createdAt = new Date().toISOString();
  return prepared.map(stroke => ({
    color: stroke.color,
    width: stroke.width,
    points: stroke.points.map(point => [
      Math.max(0.04, Math.min(0.96, 0.5 + ((point[0] - centreX) / scale) * halfExtent * 2)),
      Math.max(0.04, Math.min(0.96, 0.5 + ((point[1] - centreY) / scale) * halfExtent * 2))
    ]),
    createdAt
  }));
}

function renderPageBlocks(blocks, context) {
  if (!Array.isArray(blocks) || blocks.length > LIMITS.maxBlocksPerPage) {
    throw new Error('A OneNote page exceeds the supported content-block limit.');
  }
  context.counters.blocks += blocks.length;
  if (context.counters.blocks > LIMITS.maxTotalBlocks) {
    throw new Error('The OneNote import exceeds the total content-block limit.');
  }
  let html = '';
  for (const block of blocks) {
    if (!isRecord(block)) throw new Error('The OneNote helper returned an invalid content block.');
    if (block.kind === 'paragraph') {
      html += renderRichTextParagraph(block, context);
    } else if (block.kind === 'table') {
      html += renderTable(block, context);
    } else if (block.kind === 'ink') {
      if (!Array.isArray(block.strokes) || block.strokes.length < 1 ||
          block.strokes.length > LIMITS.maxInkStrokesPerPage - context.rawInkStrokes.length) {
        throw new Error('The OneNote page exceeds the supported ink stroke limit.');
      }
      context.rawInkStrokes.push(...block.strokes);
      html += '<p><strong>Handwriting:</strong> editable handwriting strokes were imported. Page placement and some pen effects are approximated.</p>';
    } else if (block.kind === 'image' || block.kind === 'embeddedFile') {
      const attachment = context.attachmentsById?.get(block.attachmentId);
      const expectedKind = block.kind === 'image' ? 'image' : 'file';
      if (!attachment || attachment.kind !== expectedKind) {
        throw new Error('A OneNote page references an invalid or missing attachment.');
      }
      if (!context.attachmentIds.has(attachment.id)) context.attachmentIds.add(attachment.id);
      const displayName = escapeHtml(attachment.displayName);
      if (block.kind === 'image') {
        const altText = boundedText(block.altText || '', 1_000, 'image alternative text');
        html += '<p><strong>Image attachment:</strong> ' + displayName +
          (altText ? ' — ' + escapeHtml(altText) : '') +
          ' (attached to this page; see its Attachments list).</p>';

      } else {
        const sourceName = boundedText(block.displayName || attachment.displayName, 255, 'embedded-file display name');
        html += '<p><strong>Embedded file attachment:</strong> ' + escapeHtml(sourceName) +
          ' (available in this page’s Attachments list).</p>';

      }
    } else if (block.kind === 'unknown') {
      const description = boundedText(block.description || 'Unsupported OneNote content.', 1_000, 'unsupported-content description');
      html += '<p><strong>Not imported:</strong> ' + escapeHtml(description) + '</p>';
      makeWarning(context.warnings, {
        scope: 'page', code: 'unsupported_content',
        message: description,
        pageId: context.pageId,
        pageTitle: context.pageTitle
      });
    } else {
      throw new Error('The OneNote import contains an unsupported content-block type.');
    }
  }
  if (html.length > LIMITS.maxContentPerPage) throw new Error('An imported OneNote page exceeds the 10 MB content limit.');
  return html;
}

function sourceIdentity(value, label) {
  return boundedText(value, 128, label, false);
}

function optionalSourceIdentifier(value, label) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') {
    throw new Error('The OneNote import contains invalid ' + label + '.');
  }
  return boundedText(value, 128, label, false);
}

function flattenEntries(
  entries,
  parentGroups = [],
  output = [],
  depth = 0,
  parentGroupSources = [],
  sourceIndexPath = [],
) {
  if (!Array.isArray(entries) || depth > 32) throw new Error('The OneNote section-group tree is invalid or too deep.');
  for (let entryIndex = 0; entryIndex < entries.length; entryIndex += 1) {
    const entry = entries[entryIndex];
    if (!isRecord(entry)) throw new Error('The OneNote notebook contains an invalid entry.');
    const title = boundedText(entry.title, 512, 'section or group title', false).trim();
    if (entry.kind === 'sectionGroup') {
      const sourceId = optionalSourceIdentifier(entry.id, 'section-group source ID');
      const identityPath = sourceIndexPath.concat(entryIndex).join('/');
      const identityKey = sourceId
        ? 'id:' + sourceId + '@path:' + identityPath
        : 'path:' + identityPath;
      const order = Number.isSafeInteger(entry.order) && entry.order >= 0
        ? entry.order : (entryIndex + 1) * 10;
      const sourceGroup = { id: sourceId, title, order, identityKey };
      flattenEntries(
        entry.entries,
        [...parentGroups, title],
        output,
        depth + 1,
        [...parentGroupSources, sourceGroup],
        [...sourceIndexPath, entryIndex]
      );
    } else if (entry.kind === 'section') {
      output.push({
        source: entry,
        title,
        groupPath: parentGroups,
        groupSources: parentGroupSources,
        groupPathKey: JSON.stringify(parentGroupSources.map(group => group.identityKey))
      });
      if (output.length > LIMITS.maxSections) throw new Error('OneNote import is limited to 500 sections.');
    } else {
      throw new Error('The OneNote notebook contains an unsupported entry type.');
    }
  }
  return output;
}

function createOneNoteImportPlan(response, options = {}) {
  if (!NotesService) throw new Error('The Brightdesk Notes service is not available.');
  if (!isRecord(response) || response.protocolVersion !== 1 || response.status !== 'ok' ||
      !isRecord(response.result) || !Array.isArray(response.warnings)) {
    throw new Error('The OneNote helper response is invalid.');
  }
  if (!['notebook', 'section'].includes(response.result.kind)) {
    throw new Error('The OneNote helper returned an unsupported result type.');
  }

  const attachments = validateImportAttachments(response.result.attachments);
  const attachmentsById = new Map(attachments.map(attachment => [attachment.id, attachment]));
  const referencedAttachmentIds = new Set();
  const warnings = [];
  for (const warning of response.warnings) {
    if (!isRecord(warning)) continue;
    makeWarning(warnings, warning);
  }

  const entries = flattenEntries(response.result.entries);
  if (!entries.length) throw new Error('The OneNote file did not contain any importable sections.');
  const groupPaths = [];
  const seenGroupPathKeys = new Set();
  for (const item of entries) {
    if (!item.groupPath.length) continue;
    if (seenGroupPathKeys.has(item.groupPathKey)) continue;
    seenGroupPathKeys.add(item.groupPathKey);
    groupPaths.push({
      key: item.groupPathKey,
      path: item.groupPath.slice(),
      sourceGroups: item.groupSources.map(group => ({ ...group }))
    });
  }
  if (groupPaths.length > LIMITS.maxGroups) throw new Error('OneNote import is limited to 500 section groups.');

  const totalSourcePages = entries.reduce((sum, item) => {
    if (!Array.isArray(item.source.pages)) throw new Error('A OneNote section has an invalid page collection.');
    return sum + item.source.pages.length;
  }, 0);
  if (totalSourcePages > LIMITS.maxPages) throw new Error('OneNote import is limited to 20,000 pages.');

  const sourceIds = new Set();
  const registerSourceId = (value, label) => {
    const id = optionalSourceIdentifier(value, label);
    if (!id) return null;
    const key = id.toLocaleLowerCase('en-US');
    if (sourceIds.has(key)) throw new Error('The OneNote source reuses one ID across different record types.');
    sourceIds.add(key);
    return id;
  };
  if (response.result.kind === 'notebook') {
    registerSourceId(response.result.id, 'notebook source ID');
  }

  const sourceGroupRecords = new Map();
  for (const groupPathRecord of groupPaths) {
    const sourcePathIds = [];
    for (const node of groupPathRecord.sourceGroups) {
      sourcePathIds.push(node.identityKey);
      if (!node.id) continue;
      const id = sourceIdentity(node.id, 'section-group source ID');
      const key = id.toLocaleLowerCase('en-US');
      const existingPath = sourceGroupRecords.get(key);
      if (existingPath && JSON.stringify(existingPath) !== JSON.stringify(sourcePathIds)) {
        throw new Error('The OneNote source reuses a section-group ID for different group paths (duplicate section-group source ID).');
      }
      sourceGroupRecords.set(key, sourcePathIds.slice());
    }
  }
  for (const id of sourceGroupRecords.keys()) {
    registerSourceId(id, 'section-group source ID');
  }

  for (const item of entries) {
    registerSourceId(item.source.id, 'section source ID');
    for (const sourcePage of item.source.pages) {
      registerSourceId(sourcePage.id, 'page source ID');
    }
  }

  const notebookTitle = boundedText(response.result.title, 512, 'notebook title', false).trim().slice(0, LIMITS.maxNotebookTitleLength);
  if (notebookTitle !== response.result.title) {
    makeWarning(warnings, { scope: 'notebook', code: 'title_truncated', message: 'The notebook title was shortened to fit Brightdesk Notes limits.' });
  }

  const config = {
    ownerId: options.ownerId || 'local-owner',
    notebookTitle,
    sectionTitle: entries[0].title.slice(0, LIMITS.maxSectionTitleLength),
    pageTitle: 'Preparing OneNote import',
    now: options.now,
    createId: options.createId
  };
  const workspace = NotesService.createNotesWorkspace(config);
  const notebook = workspace.notebooks[0];
  notebook.sourceMetadata = {
    provider: 'onenote',
    formatVersion: 1,
    sourceId: optionalSourceIdentifier(response.result.id, 'notebook source ID'),
    sourceKind: response.result.kind,
    sourceFormat: 'one'
  };
  const groupIds = new Map();
  const usedGroupTitles = new Set();
  for (const groupRecord of groupPaths) {
    const groupName = groupRecord.path
      .map(segment => segment.replaceAll('\\', '\\\\').replaceAll('/', '\\/'))
      .join(' / ');
    const baseTitle = groupName.slice(0, LIMITS.maxGroupTitleLength);
    let groupTitle = baseTitle;
    let duplicateIndex = 2;
    while (usedGroupTitles.has(groupTitle.toLocaleLowerCase('en-US'))) {
      const suffix = ' (' + duplicateIndex + ')';
      groupTitle = baseTitle.slice(0, LIMITS.maxGroupTitleLength - suffix.length).trimEnd() + suffix;
      duplicateIndex += 1;
    }
    usedGroupTitles.add(groupTitle.toLocaleLowerCase('en-US'));
    if (baseTitle !== groupName) {
      makeWarning(warnings, { scope: 'notebook', code: 'group_title_truncated', message: 'A nested section-group name was shortened to fit Brightdesk Notes limits.' });
    }
    if (groupTitle !== baseTitle) {
      makeWarning(warnings, { scope: 'notebook', code: 'duplicate_group_title_disambiguated', message: 'Two separate OneNote section groups share a display name; a numbered suffix keeps them distinct in Brightdesk Notes.' });
    }
    const group = NotesService.createSectionGroup(notebook, { title: groupTitle }, options);
    const sourceGroups = groupRecord.sourceGroups.map(sourceGroup => ({
      id: sourceGroup.id,
      title: sourceGroup.title,
      order: sourceGroup.order,
      identityKey: sourceGroup.identityKey
    }));
    const leafSourceGroup = sourceGroups[sourceGroups.length - 1];
    group.order = leafSourceGroup.order;
    group.sourceMetadata = {
      provider: 'onenote',
      formatVersion: 1,
      sourceId: leafSourceGroup.id,
      sourceGroupPath: groupRecord.path.slice(),
      sourceGroups
    };
    groupIds.set(groupRecord.key, group.id);
  }

  const contentBudget = { totalLength: 0 };
  const conversionCounters = { blocks: 0, tableCells: 0 };
  const attachmentAssignments = [];
  let firstImportedSelection = null;
  let sectionCount = 0;
  let pageCount = 0;
  for (let sectionIndex = 0; sectionIndex < entries.length; sectionIndex += 1) {
    const item = entries[sectionIndex];
    const sectionGroupId = groupIds.get(item.groupPathKey) || null;
    const section = sectionIndex === 0
      ? notebook.sections[0]
      : NotesService.createSection(notebook, { title: item.title.slice(0, LIMITS.maxSectionTitleLength), groupId: sectionGroupId }, options);
    section.title = item.title.slice(0, LIMITS.maxSectionTitleLength);
    section.groupId = sectionGroupId;
    section.sourceMetadata = {
      provider: 'onenote',
      formatVersion: 1,
      sourceId: optionalSourceIdentifier(item.source.id, 'section source ID'),
      sourceTitle: item.title,
      sourceGroupPath: item.groupPath.slice(),
      sourceGroups: item.groupSources.map(group => ({
        id: group.id,
        title: group.title,
        order: group.order,
        identityKey: group.identityKey
      }))
    };
    if (section.title !== item.title) {
      makeWarning(warnings, { scope: 'section', code: 'title_truncated', message: 'A section title was shortened to fit Brightdesk Notes limits.' });
    }
    sectionCount += 1;

    const pages = item.source.pages;
    const sourcePages = pages.length ? pages : [{
      id: 'empty-section-' + sectionIndex,
      title: 'No readable pages',
      level: 0,
      createdAt: null,
      updatedAt: null,
      author: null,
      blocks: [{
        kind: 'unknown',
        description: 'No readable pages were available in this OneNote section.'
      }]
    }];
    if (!pages.length) {
      makeWarning(warnings, { scope: 'section', code: 'empty_section', message: 'This OneNote section contains no readable pages; a placeholder page was created.' });
    }

    const stack = [];
    for (let pageIndex = 0; pageIndex < sourcePages.length; pageIndex += 1) {
      const sourcePage = sourcePages[pageIndex];
      if (!isRecord(sourcePage)) throw new Error('A OneNote section contains an invalid page.');
      const sourceTitle = boundedText(sourcePage.title, 512, 'page title', false).trim();
      const title = sourceTitle.slice(0, LIMITS.maxPageTitleLength);
      if (title !== sourceTitle) makeWarning(warnings, { scope: 'page', code: 'title_truncated', message: 'A page title was shortened to fit Brightdesk Notes limits.', pageId: sourcePage.id, pageTitle: sourceTitle.slice(0, 200) });

      const pageContext = {
        warnings,
        counters: conversionCounters,
        pageTags: [],
        pageTagSet: new Set(),
        tagLimitWarningIssued: false,
        pageId: sourcePage.id,
        pageTitle: title,
        attachmentsById,
        attachmentIds: new Set(),
        rawInkStrokes: []
      };
      const html = renderPageBlocks(sourcePage.blocks || [], pageContext);
      const importedInkStrokes = normaliseOneNoteInkStrokes(pageContext.rawInkStrokes);
      if (importedInkStrokes.length) {
        makeWarning(warnings, {
          scope: 'page',
          code: 'ink_position_approximated',
          message: 'Handwriting was converted to editable ink strokes. Relative placement is retained, but exact OneNote page placement and some pen effects are approximated.',
          pageId: sourcePage.id,
          pageTitle: title
        });
      }
      contentBudget.totalLength += html.length;
      if (contentBudget.totalLength > LIMITS.maxTotalContent) throw new Error('The OneNote import exceeds the total HTML content limit.');

      const requestedLevel = Number.isSafeInteger(sourcePage.level) ? sourcePage.level : 0;
      let level = Math.max(0, Math.min(32, requestedLevel));
      if (level > stack.length) {
        makeWarning(warnings, { scope: 'page', code: 'page_level_adjusted', message: 'A page referred to a missing parent level; it was placed beneath the nearest available parent.', pageId: sourcePage.id, pageTitle: title });
        level = stack.length;
      }
      const parentPageId = level > 0 ? stack[level - 1]?.id || null : null;
      stack.length = level;
      const pageInput = {
        title,
        content: html,
        format: 'html',
        parentPageId,
        tags: [...new Set(pageContext.pageTags)].slice(0, LIMITS.maxTagsPerPage)
      };
      const page = sectionIndex === 0 && pageIndex === 0
        ? section.pages[0]
        : NotesService.createPage(notebook, section.id, pageInput, options);
      page.title = title;
      page.content = html;
      page.format = 'html';
      page.parentPageId = parentPageId;
      page.tags = pageInput.tags;
      if (importedInkStrokes.length) page.inkStrokes = importedInkStrokes;
      page.sourceMetadata = {
        provider: 'onenote',
        formatVersion: 1,
        sourceId: pages.length
          ? optionalSourceIdentifier(sourcePage.id, 'page source ID')
          : null,
        sourceTitle,
        sourceLevel: Number.isSafeInteger(sourcePage.level) ? sourcePage.level : null,
        generatedForEmptySection: pages.length === 0
      };
      const createdAt = normaliseSourceTimestamp(sourcePage.createdAt);
      const updatedAt = normaliseSourceTimestamp(sourcePage.updatedAt);
      if (createdAt) page.createdAt = createdAt;
      if (updatedAt) page.updatedAt = updatedAt;
      for (const attachmentId of pageContext.attachmentIds) {
        referencedAttachmentIds.add(attachmentId);
        attachmentAssignments.push({ attachmentId, sectionId: section.id, pageId: page.id });
      }
      stack.push(page);
      if (pages.length && !firstImportedSelection) firstImportedSelection = { sectionId: section.id, pageId: page.id };
      pageCount += 1;
    }
  }

  if (referencedAttachmentIds.size !== attachments.length) {
    throw new Error('The OneNote helper returned an attachment that is not referenced by an imported page.');
  }

  const initialSelection = firstImportedSelection || {
    sectionId: notebook.sections[0].id,
    pageId: notebook.sections[0].pages[0].id
  };
  let reportPage = null;
  let reportOmitted = false;
  if (warnings.length > 0) {
    if (pageCount < 20_000) {
      const reportSection = notebook.sections.find(item => item.id === initialSelection.sectionId);
      if (!reportSection) throw new Error('The OneNote import report could not find its destination section.');
      const reportPageTitle = typeof options.reportLabels?.title === 'string' && options.reportLabels.title.trim()
        ? boundedText(options.reportLabels.title, 200, 'import report title', false)
        : 'OneNote import report';
      reportPage = NotesService.createPage(notebook, reportSection.id, {
        title: reportPageTitle,
        content: buildOneNoteImportReportHtml(warnings, options.reportLabels),
        format: 'html',
        tags: ['Import report']
      }, options);
    } else {
      reportOmitted = true;
      makeWarning(warnings, {
        scope: 'notebook',
        code: 'import_report_omitted_page_limit',
        message: 'A persistent import report page could not be added because the 20,000-page notebook limit was reached. The warning summary was shown before import.'
      });
    }
  }

  workspace.activeNotebookId = notebook.id;
  workspace.activeSectionId = initialSelection.sectionId;
  workspace.activePageId = initialSelection.pageId;
  workspace.title = notebook.title;
  workspace.text = '';
  NotesService.validateNotesDocument(workspace);

  return {
    workspace,
    notebookId: notebook.id,
    sectionId: initialSelection.sectionId,
    pageId: initialSelection.pageId,
    summary: { notebooks: 1, sections: sectionCount, pages: pageCount, reportPages: reportPage ? 1 : 0, reportOmitted, sectionGroups: groupPaths.length, attachments: attachments.length, warnings: warnings.length },
    attachments,
    attachmentAssignments,
    warnings
  };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { LIMITS, createOneNoteImportPlan };
if (typeof window !== 'undefined') window.BrightdeskNotesOneNoteImport = { LIMITS, createOneNoteImportPlan };
})();
