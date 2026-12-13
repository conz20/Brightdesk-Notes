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

function normaliseSourceTimestamp(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return null;
  try { return new Date(value).toISOString(); } catch { return null; }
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

function flattenEntries(entries, parentGroups = [], output = [], depth = 0) {
  if (!Array.isArray(entries) || depth > 32) throw new Error('The OneNote section-group tree is invalid or too deep.');
  for (const entry of entries) {
    if (!isRecord(entry)) throw new Error('The OneNote notebook contains an invalid entry.');
    const title = boundedText(entry.title, 512, 'section or group title', false).trim();
    if (entry.kind === 'sectionGroup') {
      flattenEntries(entry.entries, [...parentGroups, title], output, depth + 1);
    } else if (entry.kind === 'section') {
      output.push({ source: entry, title, groupPath: parentGroups });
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
  if (!Array.isArray(response.result.attachments) || response.result.attachments.length > 0) {
    throw new Error('OneNote attachments cannot be imported until trusted attachment extraction is implemented.');
  }
  if (!['notebook', 'section'].includes(response.result.kind)) {
    throw new Error('The OneNote helper returned an unsupported result type.');
  }

  const warnings = [];
  for (const warning of response.warnings) {
    if (!isRecord(warning)) continue;
    makeWarning(warnings, warning);
  }

  const entries = flattenEntries(response.result.entries);
  if (!entries.length) throw new Error('The OneNote file did not contain any importable sections.');
  const groupNames = [...new Set(entries.filter(item => item.groupPath.length).map(item => item.groupPath.join(' / ')))];
  if (groupNames.length > LIMITS.maxGroups) throw new Error('OneNote import is limited to 500 section groups.');

  const totalSourcePages = entries.reduce((sum, item) => {
    if (!Array.isArray(item.source.pages)) throw new Error('A OneNote section has an invalid page collection.');
    return sum + item.source.pages.length;
  }, 0);
  if (totalSourcePages > LIMITS.maxPages) throw new Error('OneNote import is limited to 20,000 pages.');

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
  const groupIds = new Map();
  for (const groupName of groupNames) {
    const groupTitle = groupName.slice(0, LIMITS.maxGroupTitleLength);
    if (groupTitle !== groupName) {
      makeWarning(warnings, { scope: 'notebook', code: 'group_title_truncated', message: 'A nested section-group name was shortened to fit Brightdesk Notes limits.' });
    }
    const group = NotesService.createSectionGroup(notebook, { title: groupTitle }, options);
    groupIds.set(groupName, group.id);
  }

  const contentBudget = { totalLength: 0 };
  const conversionCounters = { blocks: 0, tableCells: 0 };
  let firstImportedSelection = null;
  let sectionCount = 0;
  let pageCount = 0;
  for (let sectionIndex = 0; sectionIndex < entries.length; sectionIndex += 1) {
    const item = entries[sectionIndex];
    const section = sectionIndex === 0
      ? notebook.sections[0]
      : NotesService.createSection(notebook, { title: item.title.slice(0, LIMITS.maxSectionTitleLength), groupId: groupIds.get(item.groupPath.join(' / ')) || null }, options);
    section.title = item.title.slice(0, LIMITS.maxSectionTitleLength);
    section.groupId = groupIds.get(item.groupPath.join(' / ')) || null;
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
        pageTitle: title
      };
      const html = renderPageBlocks(sourcePage.blocks || [], pageContext);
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
      const createdAt = normaliseSourceTimestamp(sourcePage.createdAt);
      const updatedAt = normaliseSourceTimestamp(sourcePage.updatedAt);
      if (createdAt) page.createdAt = createdAt;
      if (updatedAt) page.updatedAt = updatedAt;
      stack.push(page);
      if (pages.length && !firstImportedSelection) firstImportedSelection = { sectionId: section.id, pageId: page.id };
      pageCount += 1;
    }
  }

  const initialSelection = firstImportedSelection || {
    sectionId: notebook.sections[0].id,
    pageId: notebook.sections[0].pages[0].id
  };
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
    summary: { notebooks: 1, sections: sectionCount, pages: pageCount, sectionGroups: groupNames.length, warnings: warnings.length },
    warnings
  };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { LIMITS, createOneNoteImportPlan };
if (typeof window !== 'undefined') window.BrightdeskNotesOneNoteImport = { LIMITS, createOneNoteImportPlan };
