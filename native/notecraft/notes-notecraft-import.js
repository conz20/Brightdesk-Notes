'use strict';

const { markdownToHtml, MAX_MARKDOWN_CHARACTERS } = require('../../src/notes-markdown');

const MAX_NOTECRAFT_IMPORT_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const MAX_NOTECRAFT_IMPORT_TOTAL_ATTACHMENT_BYTES = 25 * 1024 * 1024;
const MAX_NOTECRAFT_IMPORT_ATTACHMENTS_PER_PAGE = 20;
const MAX_NOTECRAFT_IMPORT_PAGES = 20000;
const MAX_NOTECRAFT_IMPORT_SECTIONS = 500;
const MAX_NOTECRAFT_IMPORT_GROUPS = 500;
const MAX_NOTECRAFT_SOURCE_MARKDOWN_PRESERVATION_BYTES = 10 * 1024 * 1024;
const SUPPORTED_ATTACHMENT_TYPES = Object.freeze({
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  txt: 'text/plain',
  md: 'text/markdown',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  csv: 'text/csv',
  json: 'application/json',
  zip: 'application/zip'
});

function defaultCreateId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  throw new Error('A secure ID generator is required to import a source notebook.');
}

function requiredId(createId) {
  const value = createId();
  if (typeof value !== 'string' || !value.trim() || value.length > 128) {
    throw new Error('The Notes import ID generator returned an invalid ID.');
  }
  return value;
}

function safeTitle(value, fallback) {
  const title = String(value || '').replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim();
  const result = (title || fallback || 'Untitled').slice(0, 200).trim();
  return result || 'Untitled';
}

function stripMarkdownFrontMatter(source) {
  const text = String(source || '').replace(/^\uFEFF/, '');
  return text.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '').replace(/^\s+/, '');
}

function originalMarkdownBody(source) {
  const text = String(source || '').replace(/^\uFEFF/, '');
  const frontMatter = text.match(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/);
  return frontMatter ? text.slice(frontMatter[0].length) : text;
}
function extractHtmlBody(source) {
  const text = String(source || '').replace(/^\uFEFF/, '');
  const match = text.match(/<body\b[^>]*>([\s\S]*?)<\/body\s*>/i);
  return match ? match[1] : text;
}

function pageContent(node) {
  if (typeof node.sourceContent !== 'string') {
    throw new Error('The source page "' + safeTitle(node.title, 'Untitled page') + '" could not be read.');
  }
  if (node.contentFile === 'index.md') {
    const markdown = stripMarkdownFrontMatter(node.sourceContent);
    if (markdown.length > MAX_MARKDOWN_CHARACTERS) {
      throw new Error('The source Markdown page "' + safeTitle(node.title, 'Untitled page') + '" exceeds the 2 MB Brightdesk Markdown conversion limit.');
    }
    return markdownToHtml(markdown);
  }
  if (node.contentFile === 'index.html') return extractHtmlBody(node.sourceContent);
  throw new Error('The source page uses an unsupported content file.');
}

function addWarning(warnings, code, message, relativePath = '') {
  if (warnings.length < 200) warnings.push({ code, message, path: relativePath });
  else warnings.omittedCount = Number(warnings.omittedCount || 0) + 1;
}

function prepareResources(node, warnings, state) {
  const sourceAttachments = Array.isArray(node.attachments) ? node.attachments : [];
  if (sourceAttachments.length > MAX_NOTECRAFT_IMPORT_ATTACHMENTS_PER_PAGE) {
    throw new Error('The source page "' + safeTitle(node.title, 'Untitled page') +
      '" contains more than 20 attachments. Separate the files before importing this page.');
  }

  const resources = [];
  for (const attachment of sourceAttachments) {
    const extension = String(attachment.fileName || '').split('.').pop().toLowerCase();
    const mimeType = SUPPORTED_ATTACHMENT_TYPES[extension];
    const safe = mimeType && attachment.supportedByBrightdesk !== false &&
      Number.isSafeInteger(attachment.sizeBytes) && attachment.sizeBytes >= 0 &&
      attachment.sizeBytes <= MAX_NOTECRAFT_IMPORT_ATTACHMENT_BYTES &&
      typeof attachment.dataBase64 === 'string' &&
      attachment.dataBase64.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(attachment.dataBase64);

    if (!safe) {
      state.skippedAttachments += 1;
      addWarning(warnings, 'attachment_skipped',
        'Attachment "' + String(attachment.fileName || 'unnamed') +
        '" was not imported because its file type, size or payload is not supported.',
        attachment.relativePath || node.relativePath || '');
      continue;
    }

    const padding = attachment.dataBase64.endsWith('==') ? 2 : attachment.dataBase64.endsWith('=') ? 1 : 0;
    const decodedSize = Math.max(0, (attachment.dataBase64.length / 4) * 3 - padding);
    if (decodedSize !== attachment.sizeBytes ||
        typeof attachment.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(attachment.sha256)) {
      throw new Error('The source attachment "' + attachment.fileName + '" failed its size or checksum metadata check.');
    }
    if (state.attachmentBytes + decodedSize > MAX_NOTECRAFT_IMPORT_TOTAL_ATTACHMENT_BYTES) {
      throw new Error('The source notebook exceeds Brightdesk’s 25 MB total attachment import limit.');
    }
    state.attachmentBytes += decodedSize;
    resources.push({
      fileName: attachment.fileName,
      mimeType,
      sizeBytes: decodedSize,
      sha256: attachment.sha256.toLowerCase(),
      dataBase64: attachment.dataBase64,
      sourceRelativePath: attachment.relativePath || ''
    });
  }
  return resources;
}

function createNoteCraftImportPlan(preview, options = {}) {
  if (!preview || typeof preview !== 'object' || Array.isArray(preview) ||
      preview.format !== 'notecraft-folder' || preview.formatVersion !== 0 ||
      preview.readOnlyInspection !== true || !preview.notebook ||
      !Array.isArray(preview.nodes) || !Array.isArray(preview.warnings)) {
    throw new Error('The supplied data is not a validated read-only source preview.');
  }
  if (preview.formatStatus !== 'unstable') {
    throw new Error('The supplied source folder format is not the reviewed unstable version 0 profile.');
  }

  const createId = typeof options.createId === 'function' ? options.createId : defaultCreateId;
  const warnings = preview.warnings.slice(0, 200);
  warnings.omittedCount = Number(preview.warningsTruncated || 0) + Math.max(0, preview.warnings.length - warnings.length);
  const state = {
    pages: 0,
    attachmentBytes: 0,
    attachments: 0,
    skippedAttachments: 0,
    markdownSourceBytes: 0
  };
  const mappedColours = Object.freeze({
    purple: '#a45e8c', blue: '#287fa5', teal: '#3c9474',
    green: '#3c9474', yellow: '#b47a35', orange: '#b47a35',
    red: '#a45e8c', magenta: '#a45e8c', gray: '#667085'
  });
  const notebook = {
    id: requiredId(createId),
    title: safeTitle(preview.notebook.title, 'Imported source notebook'),
    color: mappedColours[String(preview.notebook.color || '').toLowerCase()] || null,
    sourceMetadata: {
      provider: 'notecraft',
      formatVersion: 0,
      sourceId: preview.notebook.id || null,
      sourceFolderName: safeTitle(preview.folderName, 'Source notebook'),
      sourceColor: preview.notebook.color || null,
      createdAt: preview.notebook.createdAt || null,
      updatedAt: preview.notebook.updatedAt || null,
      defaultPageFormat: preview.notebook.defaultPageFormat || 'html',
      rawNodeMetadata: preview.notebook.rawNodeMetadata || {}
    },
    sectionGroups: [],
    sections: []
  };
  const groupIds = new Map();
  const sectionKeys = new Set();

  function groupTitleFor(pathParts) {
    if (!pathParts.length) return null;
    return safeTitle(pathParts.join(' / '), 'Imported section group');
  }

  function groupIdentity(pathParts, sourceNodes = []) {
    if (sourceNodes.length) return sourceNodes.map(node => String(node.id || '')).join('\u001f').toLocaleLowerCase();
    return pathParts.join('\u001f').toLocaleLowerCase();
  }

  function ensureGroup(pathParts, sourceNodes = []) {
    if (!pathParts.length) return null;
    const key = groupIdentity(pathParts, sourceNodes);
    if (groupIds.has(key)) return groupIds.get(key);
    if (groupIds.size >= MAX_NOTECRAFT_IMPORT_GROUPS) {
      throw new Error('The source notebook exceeds Brightdesk’s 500 section-group limit after flattening nested groups.');
    }
    let title = groupTitleFor(pathParts);
    if (notebook.sectionGroups.some(group => group.title.toLocaleLowerCase() === title.toLocaleLowerCase())) {
      const lastSourceNode = sourceNodes[sourceNodes.length - 1];
      const suffix = safeTitle(lastSourceNode?.folderName ||
        String(lastSourceNode?.relativePath || '').split('/').pop(), 'separate group');
      title = safeTitle(title + ' (' + suffix + ')', 'Imported section group');
      addWarning(warnings, 'duplicate_section_group_title',
        'Two separate source section groups have the same display title; a folder-name suffix keeps them distinct.',
        lastSourceNode?.relativePath || '');
    }
    const group = {
      id: requiredId(createId),
      title,
      sourceMetadata: {
        provider: 'notecraft',
        formatVersion: 0,
        sourceGroupPath: pathParts.slice(),
        sourceGroups: sourceNodes.map(node => ({
          id: node.id || null,
          title: node.title,
          relativePath: node.relativePath || '',
          order: node.order ?? 0,
          color: node.color || null,
          format: node.format || null,
          createdAt: node.createdAt || null,
          updatedAt: node.updatedAt || null,
          rawNodeMetadata: node.rawNodeMetadata || {}
        }))
      }
    };
    groupIds.set(key, group.id);
    notebook.sectionGroups.push(group);
    return group.id;
  }

  function flattenPageTree(pageNodes, sectionTitle, groupPath) {
    const pages = [];
    function visit(node, parentSourcePath = null) {
      if (!node || node.kind !== 'page') {
        throw new Error('The source section contains an invalid page node.');
      }
      state.pages += 1;
      if (state.pages > MAX_NOTECRAFT_IMPORT_PAGES) {
        throw new Error('The source notebook exceeds Brightdesk’s 20,000-page limit.');
      }
      const resources = prepareResources(node, warnings, state);
      state.attachments += resources.length;
      const sourceRelativePath = String(node.relativePath || '');
      const createdAt = typeof node.createdAt === 'string' && Number.isFinite(Date.parse(node.createdAt)) ? node.createdAt : null;
      const updatedAt = typeof node.updatedAt === 'string' && Number.isFinite(Date.parse(node.updatedAt)) ? node.updatedAt : null;
      const content = pageContent(node);
      let preservedMarkdownBody;
      if (node.contentFile === 'index.md') {
        const candidateBody = originalMarkdownBody(node.sourceContent);
        const candidateBytes = new TextEncoder().encode(candidateBody).length;
        if (state.markdownSourceBytes + candidateBytes <= MAX_NOTECRAFT_SOURCE_MARKDOWN_PRESERVATION_BYTES) {
          preservedMarkdownBody = candidateBody;
          state.markdownSourceBytes += candidateBytes;
        } else {
          addWarning(warnings, 'markdown_source_not_retained',
            'This Markdown page was rendered for editing, but its original source was not retained because the notebook reached Brightdesk’s 10 MB Markdown round-trip storage limit.',
            sourceRelativePath);
        }
      }
      if (content.length > 10 * 1024 * 1024) {
        throw new Error('The imported source page "' + safeTitle(node.title, 'Untitled page') + '" exceeds Brightdesk’s 10 MB page limit after conversion.');
      }
      if (/<(?:img|audio|video)\b/i.test(content)) {
        addWarning(warnings, 'inline_media_layout',
          'Inline media placement on this page may be converted to its attachment entry rather than its original on-page position.',
          sourceRelativePath);
      }
      if (/href=["'](?:notecraft:|\.\.?\/|assets\/)/i.test(content)) {
        addWarning(warnings, 'source_page_links',
          'source-specific and relative page links are not rewritten in this import stage; their visible link text is kept where safe.',
          sourceRelativePath);
      }
      if (/<(?:div|span)\b[^>]*(?:class=["']nc-box|class=["']math)/i.test(content)) {
        addWarning(warnings, 'advanced_layout',
          'Source page boxes or equations may not retain their exact visual layout in Brightdesk Notes.',
          sourceRelativePath);
      }
      if (/(?:class=["'](?:diagram|mermaid)|language-mermaid)/i.test(content)) {
        addWarning(warnings, 'diagram_conversion',
          'Source Mermaid diagrams are kept as readable source/code where possible; this import stage does not promise diagram rendering parity.',
          sourceRelativePath);
      }

      const importedPage = {
        id: requiredId(createId),
        title: safeTitle(node.title, 'Untitled page'),
        content,
        format: 'html',
        parentSourcePath,
        sourceRelativePath,
        resources,
        sourceMetadata: {
          provider: 'notecraft',
          formatVersion: 0,
          sourceId: node.id || null,
          sourceRelativePath,
          contentFile: node.contentFile,
          createdAt,
          updatedAt,
          order: Number.isSafeInteger(node.order) ? node.order : 0,
          unmappedMetadataKeys: Array.isArray(node.unmappedMetadataKeys) ? node.unmappedMetadataKeys.slice() : [],
          rawPageMetadata: node.rawPageMetadata || {},
          ...(preservedMarkdownBody !== undefined ? { originalMarkdownBody: preservedMarkdownBody } : {})
        }
      };
      pages.push(importedPage);
      for (const child of node.children || []) visit(child, sourceRelativePath);
    }

    for (const node of pageNodes) visit(node, null);
    if (!pages.length) {
      addWarning(warnings, 'empty_section',
        'The empty source section "' + safeTitle(sectionTitle, 'Section') +
        '" was given a blank Brightdesk page because Brightdesk sections must contain a page.');
      pages.push({
        id: requiredId(createId),
        title: 'Untitled page',
        content: '<p></p>',
        format: 'html',
        parentSourcePath: null,
        sourceRelativePath: null,
        resources: [],
        sourceMetadata: {
          provider: 'notecraft',
          formatVersion: 0,
          emptySourceSection: true
        }
      });
    }
    if (!pages.some(page => !page.parentSourcePath)) {
      throw new Error('The imported source section does not contain a top-level page.');
    }
    return pages;
  }

  function addSection(title, groupPath, pageNodes, sourceNode = null, sourceGroupNodes = []) {
    if (notebook.sections.length >= MAX_NOTECRAFT_IMPORT_SECTIONS) {
      throw new Error('The source notebook exceeds Brightdesk’s 500 section limit.');
    }
    const groupId = ensureGroup(groupPath, sourceGroupNodes);
    const key = (groupId || '') + '\u001f' + String(title).toLocaleLowerCase();
    if (sectionKeys.has(key)) {
      addWarning(warnings, 'duplicate_section_title',
        'Two source sections have the same title in one group; Brightdesk will keep them as separate sections.',
        sourceNode?.relativePath || '');
    }
    sectionKeys.add(key);
    notebook.sections.push({
      id: requiredId(createId),
      title: safeTitle(title, 'Imported section'),
      groupId,
      groupTitle: groupId
        ? notebook.sectionGroups.find(group => group.id === groupId)?.title || groupTitleFor(groupPath)
        : null,
      color: mappedColours[String(sourceNode?.color || '').toLowerCase()] || null,
      sourceOrder: sourceNode?.order ?? null,
      _importSequence: importSequence++,
      pages: flattenPageTree(pageNodes, title, groupPath),
      sourceMetadata: sourceNode ? {
        provider: 'notecraft',
        formatVersion: 0,
        sourceId: sourceNode.id || null,
        sourceRelativePath: sourceNode.relativePath || '',
        sourceColor: sourceNode.color || null,
        sourceFormat: sourceNode.format || null,
        order: sourceNode.order ?? 0,
        createdAt: sourceNode.createdAt || null,
        updatedAt: sourceNode.updatedAt || null,
        rawNodeMetadata: sourceNode.rawNodeMetadata || {}
      } : {
        provider: 'notecraft',
        formatVersion: 0,
        generatedForDirectPages: true
      }
    });
  }

  let importSequence = 0;
  const directPageBuckets = new Map();
  function addDirectPage(groupPath, groupNodes, node) {
    const key = groupIdentity(groupPath, groupNodes);
    if (!directPageBuckets.has(key)) directPageBuckets.set(key, {
      groupPath: groupPath.slice(),
      groupNodes: groupNodes.slice(),
      nodes: [],
      sequence: importSequence++
    });
    directPageBuckets.get(key).nodes.push(node);
  }

  function visitContainer(node, groupPath = [], groupNodes = []) {
    if (node.kind === 'section-group') {
      const nextPath = groupPath.concat(safeTitle(node.title, 'Section group'));
      const nextNodes = groupNodes.concat(node);
      ensureGroup(nextPath, nextNodes);
      if (!node.children?.length) {
        addWarning(warnings, 'empty_group', 'Empty source section group "' + nextPath.join(' / ') + '" has no Brightdesk sections.', node.relativePath || '');
      }
      for (const child of node.children || []) visitContainer(child, nextPath, nextNodes);
      return;
    }
    if (node.kind === 'section') {
      const pageNodes = (node.children || []).filter(child => child.kind === 'page');
      const otherChildren = (node.children || []).filter(child => child.kind !== 'page');
      if (otherChildren.length) throw new Error('A source section contains an unsupported child type.');
      addSection(node.title, groupPath, pageNodes, node, groupNodes);
      return;
    }
    if (node.kind === 'page') {
      addDirectPage(groupPath, groupNodes, node);
      return;
    }
    throw new Error('The source notebook contains an unsupported node type.');
  }

  for (const node of preview.nodes) visitContainer(node, [], []);
  for (const bucket of directPageBuckets.values()) {
    const before = importSequence;
    addSection('Notes', bucket.groupPath, bucket.nodes, null, bucket.groupNodes);
    notebook.sections[notebook.sections.length - 1]._importSequence = bucket.sequence;
    importSequence = before;
  }
  if (!notebook.sections.length) {
    addSection('Notes', [], []);
  }
  notebook.sections.sort((left, right) => left._importSequence - right._importSequence);
  notebook.sections.forEach((section, order) => {
    section.order = order;
    delete section._importSequence;
  });

  const warningsTruncated = Number(warnings.omittedCount || 0);
  const warningsCount = warnings.length + warningsTruncated;

  return Object.freeze({
    notebook,
    summary: Object.freeze({
      sections: notebook.sections.length,
      sectionGroups: notebook.sectionGroups.length,
      pages: state.pages + notebook.sections.reduce((total, section) =>
        total + section.pages.filter(page => page.sourceMetadata.emptySourceSection).length, 0),
      attachments: state.attachments,
      attachmentBytes: state.attachmentBytes,
      skippedAttachments: state.skippedAttachments,
      markdownSourceBytes: state.markdownSourceBytes,
      warnings: warningsCount
    }),
    warnings,
    warningsTruncated
  });
}

const noteCraftImportApi = Object.freeze({
  createNoteCraftImportPlan,
  MAX_NOTECRAFT_IMPORT_ATTACHMENT_BYTES,
  MAX_NOTECRAFT_IMPORT_TOTAL_ATTACHMENT_BYTES,
  MAX_NOTECRAFT_IMPORT_ATTACHMENTS_PER_PAGE,
  MAX_NOTECRAFT_IMPORT_PAGES,
  MAX_NOTECRAFT_IMPORT_SECTIONS,
  MAX_NOTECRAFT_IMPORT_GROUPS,
  MAX_NOTECRAFT_SOURCE_MARKDOWN_PRESERVATION_BYTES
});

if (typeof module !== 'undefined' && module.exports) module.exports = noteCraftImportApi;
if (typeof window !== 'undefined') window.BrightdeskNoteCraftImport = noteCraftImportApi;
