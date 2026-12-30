'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const { TextDecoder } = require('node:util');
const crypto = require('node:crypto');

const PROTOCOL_VERSION = 1;
const EXPORT_PROTOCOL_VERSION = 2;
const EXPORT_MANIFEST_RELATIVE_PATH = '__brightdesk_export/request.json';
const MAX_EXPORT_MANIFEST_BYTES = 20 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 120_000;
const MAX_TIMEOUT_MS = 600_000;
const DEFAULT_MAX_STDOUT_BYTES = 32 * 1024 * 1024;
const DEFAULT_MAX_STDERR_BYTES = 64 * 1024;
const MAX_ONE_NOTE_ATTACHMENTS = 100;
const MAX_ONE_NOTE_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const MAX_ONE_NOTE_ATTACHMENT_TOTAL_BYTES = 20 * 1024 * 1024;
const SAFE_ONE_NOTE_ATTACHMENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ONE_NOTE_IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp']);

function resolveOneNoteHelperPath({ isPackaged, resourcesPath, appPath, platform = process.platform } = {}) {
  const executableName = platform === 'win32'
    ? 'brightdesk-onenote-helper.exe'
    : 'brightdesk-onenote-helper';
  if (!['win32', 'darwin', 'linux'].includes(platform)) {
    throw new Error('OneNote import is not supported on this operating system.');
  }
  const basePath = isPackaged ? resourcesPath : appPath;
  if (typeof basePath !== 'string' || !path.isAbsolute(basePath)) {
    throw new TypeError('An absolute OneNote helper base path is required.');
  }
  return isPackaged
    ? path.join(basePath, 'onenote-helper', executableName)
    : path.join(basePath, 'vendor-onenote', 'target', 'release', executableName);
}

function isWithinRoot(rootPath, candidatePath) {
  const relative = path.relative(rootPath, candidatePath);
  return relative !== '' && relative !== '..' &&
    !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

function validateRelativeInputPath(value) {
  if (typeof value !== 'string' || !value || value.length > 1024 ||
      value.startsWith('/') || value.includes('\\') || /^[A-Za-z]:/.test(value)) {
    throw new Error('The OneNote helper input must be a relative path inside the staging root.');
  }
  const components = value.split('/');
  if (components.some(part => !part || part === '.' || part === '..' ||
      /[\u0000-\u001f\u007f<>:"|?*]/.test(part) || /[ .]$/.test(part))) {
    throw new Error('The OneNote helper input contains an invalid path component.');
  }
  return components.join('/');
}

async function validateOneNoteHelperRequest({
  operation,
  stagingRoot,
  inputPath,
  protocolVersion = PROTOCOL_VERSION
}) {
  const isExportV2 = protocolVersion === EXPORT_PROTOCOL_VERSION &&
    ['validate-export-manifest', 'export-notebook'].includes(operation);
  if (!isExportV2 && protocolVersion !== PROTOCOL_VERSION) {
    throw new Error('Unsupported OneNote helper protocol version.');
  }
  if (!isExportV2 && !['inspect-section', 'inspect-notebook'].includes(operation)) {
    throw new Error('Unsupported OneNote helper operation.');
  }
  if (typeof stagingRoot !== 'string' || !stagingRoot.trim() || !path.isAbsolute(stagingRoot)) {
    throw new TypeError('The OneNote helper staging root must be an absolute path.');
  }

  const relativeInputPath = isExportV2
    ? EXPORT_MANIFEST_RELATIVE_PATH
    : validateRelativeInputPath(inputPath);
  if (isExportV2 && inputPath !== undefined && inputPath !== relativeInputPath) {
    throw new Error('The OneNote export manifest must use the fixed private staging path.');
  }
  const rootRealPath = await fs.realpath(stagingRoot);
  const candidate = path.resolve(rootRealPath, ...relativeInputPath.split('/'));
  if (!isWithinRoot(rootRealPath, candidate)) {
    throw new Error('The OneNote helper input must stay inside the staging root.');
  }

  let currentPath = rootRealPath;
  const components = relativeInputPath.split('/');
  let finalStat = null;
  for (let index = 0; index < components.length; index += 1) {
    currentPath = path.join(currentPath, components[index]);
    const componentStat = await fs.lstat(currentPath);
    if (componentStat.isSymbolicLink()) {
      throw new Error('Symbolic links are not allowed in the OneNote helper input.');
    }
    const isLast = index === components.length - 1;
    if (isLast && !componentStat.isFile()) {
      throw new Error('The OneNote helper input must be a regular file.');
    }
    if (!isLast && !componentStat.isDirectory()) {
      throw new Error('The OneNote helper input path contains a non-directory component.');
    }
    if (isLast) finalStat = componentStat;
  }

  const realInputPath = await fs.realpath(candidate);
  if (!isWithinRoot(rootRealPath, realInputPath)) {
    throw new Error('The OneNote helper input resolves outside the staging root.');
  }

  if (isExportV2) {
    if (!finalStat || finalStat.size <= 0 || finalStat.size > MAX_EXPORT_MANIFEST_BYTES) {
      throw new Error('The OneNote export manifest is empty or exceeds the 20 MiB limit.');
    }
    return Object.freeze({
      protocolVersion: EXPORT_PROTOCOL_VERSION,
      operation,
      manifestPath: relativeInputPath
    });
  }

  const extension = path.extname(relativeInputPath).toLowerCase();
  if (operation === 'inspect-section' && extension !== '.one') {
    throw new Error('The inspect-section operation must point to a .one file.');
  }
  if (operation === 'inspect-notebook' && !['.onetoc2', '.onepkg'].includes(extension)) {
    throw new Error('The inspect-notebook operation must point to a .onetoc2 file or .onepkg package.');
  }

  return Object.freeze({
    protocolVersion: PROTOCOL_VERSION,
    operation,
    inputPath: relativeInputPath
  });
}


function helperEnvironment(source = process.env) {
  const env = {};
  for (const key of ['PATH', 'Path', 'SystemRoot', 'WINDIR', 'TMP', 'TEMP']) {
    if (typeof source[key] === 'string' && source[key]) env[key] = source[key];
  }
  return env;
}

const HELPER_RESULT_LIMITS = Object.freeze({
  maxSections: 10_000,
  maxGroups: 10_000,
  maxGroupDepth: 32,
  maxPages: 50_000,
  maxBlocks: 250_000,
  maxRunsPerParagraph: 10_000,
  maxTotalRuns: 100_000,
  maxTableRows: 5_000,
  maxTableColumns: 1_000,
  maxTableCells: 100_000,
  maxTextCodeUnitsPerValue: 2_000_000,
  maxTotalTextCodeUnits: 8_000_000,
  maxInkStrokesPerPage: 500,
  maxInkPointsPerStroke: 5_000,
  maxTotalInkPointsPerPage: 100_000,
  maxWarnings: 10_000
});

function safeGeneratedRelativePath(value) {
  const backslash = String.fromCharCode(92);
  if (typeof value !== 'string' || !value || value.length > 1_024 ||
      value.startsWith('/') || value.startsWith(backslash) ||
      value.includes(backslash) || value.includes(':')) return false;
  const forbidden = new Set(['<', '>', ':', '"', backslash, '|', '?', '*']);
  const parts = value.split('/');
  if (parts.length > 18) return false;
  return parts.every(part => {
    if (!part || part === '.' || part === '..' ||
        part.endsWith('.') || part.endsWith(' ') ||
        [...part].some(character => {
          const code = character.codePointAt(0);
          return code < 32 || code === 127 || forbidden.has(character);
        })) return false;
    const stem = part.split('.')[0].replace(/[ .]+$/g, '').toUpperCase();
    return !/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/.test(stem);
  });
}

function helperRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function hasHelperControlCharacter(value) {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 32 || code === 127) return true;
  }
  return false;
}

function helperString(value, label, maximum, allowEmpty = false) {
  if (typeof value !== 'string' || value.length > maximum ||
      (!allowEmpty && !value.trim()) ||
      hasHelperControlCharacter(value)) {
    throw new Error('The OneNote helper returned an invalid ' + label + '.');
  }
  return value;
}

function safeOneNoteLink(value) {
  if (value === null) return null;
  if (typeof value !== 'string' || value.length > 2048) {
    throw new Error('The OneNote helper returned an invalid rich-text link.');
  }
  if (!value.trim() || /\s/.test(value) || hasHelperControlCharacter(value)) return null;
  try {
    const url = new URL(value);
    if (!['http:', 'https:', 'mailto:'].includes(url.protocol) ||
        url.username || url.password || url.href.length > 2048) {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}

function helperNullableTime(value, label) {
  if (value === null) return null;
  if (typeof value !== 'string' || value.length > 64 ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) ||
      !Number.isFinite(Date.parse(value))) {
    throw new Error('The OneNote helper returned an invalid ' + label + ' timestamp.');
  }
  return value;
}

function validateOneNoteResult(result, expectedKind) {
  if (!helperRecord(result) || !['section', 'notebook'].includes(result.kind) ||
      (expectedKind && result.kind !== expectedKind)) {
    throw new Error('The OneNote helper returned a result type that does not match the request.');
  }

  const counters = { sections: 0, groups: 0, pages: 0, blocks: 0, runs: 0, tableCells: 0, textCodeUnits: 0 };
  const attachmentsById = new Map();
  const referencedAttachmentIds = new Set();
  if (!Array.isArray(result.attachments) || result.attachments.length > MAX_ONE_NOTE_ATTACHMENTS) {
    throw new Error('The OneNote helper returned an invalid or oversized attachment collection.');
  }
  let totalAttachmentBytes = 0;
  const attachments = result.attachments.map(attachment => {
    if (!helperRecord(attachment) ||
        typeof attachment.id !== 'string' || !SAFE_ONE_NOTE_ATTACHMENT_ID.test(attachment.id) ||
        attachmentsById.has(attachment.id) ||
        !['image', 'file'].includes(attachment.kind) ||
        typeof attachment.extension !== 'string' || !/^[a-z0-9]{1,10}$/.test(attachment.extension) ||
        typeof attachment.fileName !== 'string' || attachment.fileName.length < 1 || attachment.fileName.length > 255 ||
        /[\\\\/]/.test(attachment.fileName) || hasHelperControlCharacter(attachment.fileName) ||
        typeof attachment.displayName !== 'string' || attachment.displayName.length > 255 || hasHelperControlCharacter(attachment.displayName) ||
        attachment.relativePath !== '__brightdesk_output/' + attachment.id + '.' + attachment.extension) {
      throw new Error('The OneNote helper returned invalid attachment metadata or path.');
    }
    if (!Number.isSafeInteger(attachment.sizeBytes) || attachment.sizeBytes < 1 || attachment.sizeBytes > MAX_ONE_NOTE_ATTACHMENT_BYTES) {
      throw new Error('The OneNote attachment size exceeds the per-file limit.');
    }
    if (attachment.kind === 'image' && !ONE_NOTE_IMAGE_EXTENSIONS.has(attachment.extension)) {
      throw new Error('The OneNote helper returned an unsupported image attachment extension.');
    }
    const fileExtension = path.extname(attachment.fileName).slice(1).toLowerCase();
    if (fileExtension !== attachment.extension) {
      throw new Error('The OneNote attachment filename and extension do not match.');
    }
    totalAttachmentBytes += attachment.sizeBytes;
    if (totalAttachmentBytes > MAX_ONE_NOTE_ATTACHMENT_TOTAL_BYTES) {
      throw new Error('The OneNote helper returned attachments above the total size limit.');
    }
    const validated = {
      id: attachment.id,
      kind: attachment.kind,
      extension: attachment.extension,
      fileName: attachment.fileName,
      displayName: attachment.displayName,
      sizeBytes: attachment.sizeBytes,
      relativePath: attachment.relativePath
    };
    attachmentsById.set(validated.id, validated);
    return validated;
  });

  const addTextBudget = (value, label) => {
    if (typeof value !== 'string' || value.length > HELPER_RESULT_LIMITS.maxTextCodeUnitsPerValue) {
      throw new Error('The OneNote helper returned invalid or oversized ' + label + '.');
    }
    // Text nodes may legitimately contain tabs and line breaks. Replace other C0
    // controls instead of rejecting the whole OneNote page or passing raw controls on.
    const text = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ');
    counters.textCodeUnits += text.length;
    if (counters.textCodeUnits > HELPER_RESULT_LIMITS.maxTotalTextCodeUnits) {
      throw new Error('The OneNote helper returned too much text content.');
    }
    return text;
  };

  const validateRuns = (runs, text) => {
    if (!Array.isArray(runs) || runs.length > HELPER_RESULT_LIMITS.maxRunsPerParagraph) {
      throw new Error('The OneNote helper returned an invalid rich-text run collection.');
    }
    if (counters.runs + runs.length > HELPER_RESULT_LIMITS.maxTotalRuns) {
      throw new Error('The OneNote helper returned too many rich-text runs.');
    }
    counters.runs += runs.length;
    let previousEnd = 0;
    return runs.map(run => {
      if (!helperRecord(run) ||
          !Number.isSafeInteger(run.start) || !Number.isSafeInteger(run.end) ||
          run.start < previousEnd || run.end <= run.start || run.end > text.length ||
          !['bold', 'italic', 'underline', 'strikethrough', 'superscript', 'subscript'].every(key => typeof run[key] === 'boolean') ||
          !(run.link === null || (typeof run.link === 'string' && run.link.length <= 2048))) {
        throw new Error('The OneNote helper returned an invalid rich-text run.');
      }
      previousEnd = run.end;
      const link = safeOneNoteLink(run.link);
      return {
        start: run.start,
        end: run.end,
        bold: run.bold,
        italic: run.italic,
        underline: run.underline,
        strikethrough: run.strikethrough,
        superscript: run.superscript,
        subscript: run.subscript,
        link
      };
    });
  };

  const validateTags = tags => {
    if (!Array.isArray(tags) || tags.length > 128) {
      throw new Error('The OneNote helper returned an invalid tag collection.');
    }
    return tags.map(tag => {
      if (!helperRecord(tag) ||
          !(tag.label === null || (typeof tag.label === 'string' && tag.label.length <= 256 && !hasHelperControlCharacter(tag.label))) ||
          typeof tag.status !== 'string' || tag.status.length > 80 || hasHelperControlCharacter(tag.status)) {
        throw new Error('The OneNote helper returned invalid tag metadata.');
      }
      return { label: tag.label, status: tag.status };
    });
  };

  const validateBlock = (block, inkBudget) => {
    counters.blocks += 1;
    if (counters.blocks > HELPER_RESULT_LIMITS.maxBlocks || !helperRecord(block)) {
      throw new Error('The OneNote helper returned an invalid or oversized block collection.');
    }
    if (block.kind === 'paragraph') {
      if (!['left', 'center', 'right', 'unknown'].includes(block.alignment)) {
        throw new Error('The OneNote helper returned an invalid paragraph alignment.');
      }
      const text = addTextBudget(block.text, 'paragraph text');
      return {
        kind: 'paragraph',
        text,
        alignment: block.alignment,
        runs: validateRuns(block.runs, text),
        tags: validateTags(block.tags)
      };
    }
    if (block.kind === 'table') {
      if (!Array.isArray(block.rows) || block.rows.length > HELPER_RESULT_LIMITS.maxTableRows) {
        throw new Error('The OneNote helper returned an invalid table row collection.');
      }
      const rows = block.rows.map(row => {
        if (!Array.isArray(row) || row.length > HELPER_RESULT_LIMITS.maxTableColumns) {
          throw new Error('The OneNote helper returned an invalid table row.');
        }
        counters.tableCells += row.length;
        if (counters.tableCells > HELPER_RESULT_LIMITS.maxTableCells) {
          throw new Error('The OneNote helper returned too many table cells.');
        }
        return row.map(cell => addTextBudget(cell, 'table cell'));
      });
      return { kind: 'table', rows };
    }
    if (block.kind === 'ink') {
      if (!Array.isArray(block.strokes) || block.strokes.length < 1 ||
          block.strokes.length > HELPER_RESULT_LIMITS.maxInkStrokesPerPage - inkBudget.strokes) {
        throw new Error('The OneNote helper returned an invalid or oversized ink stroke collection.');
      }
      const strokes = block.strokes.map(stroke => {
        if (!helperRecord(stroke) ||
            typeof stroke.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(stroke.color) ||
            !Number.isFinite(stroke.width) || stroke.width < 1 || stroke.width > 20 ||
            !Array.isArray(stroke.points) || stroke.points.length < 2 ||
            stroke.points.length > HELPER_RESULT_LIMITS.maxInkPointsPerStroke) {
          throw new Error('The OneNote helper returned invalid ink stroke metadata.');
        }
        if (inkBudget.points + stroke.points.length > HELPER_RESULT_LIMITS.maxTotalInkPointsPerPage) {
          throw new Error('The OneNote helper returned too many ink points on a page.');
        }
        const points = stroke.points.map(point => {
          if (!Array.isArray(point) || point.length !== 2 ||
              !point.every(value => Number.isFinite(value) && Math.abs(value) <= 1_000_000_000)) {
            throw new Error('The OneNote helper returned invalid ink coordinates.');
          }
          return [point[0], point[1]];
        });
        inkBudget.strokes += 1;
        inkBudget.points += points.length;
        return { color: stroke.color.toLowerCase(), width: stroke.width, points };
      });
      return { kind: 'ink', strokes };
    }
    if (block.kind === 'image') {
      const attachment = attachmentsById.get(block.attachmentId);
      if (!attachment || attachment.kind !== 'image') {
        throw new Error('The OneNote image block references an invalid attachment.');
      }
      referencedAttachmentIds.add(attachment.id);
      return {
        kind: 'image',
        attachmentId: attachment.id,
        altText: helperString(block.altText || '', 'image alternative text', 1_000, true)
      };
    }
    if (block.kind === 'embeddedFile') {
      const attachment = attachmentsById.get(block.attachmentId);
      if (!attachment || attachment.kind !== 'file') {
        throw new Error('The OneNote embedded-file block references an invalid attachment.');
      }
      referencedAttachmentIds.add(attachment.id);
      return {
        kind: 'embeddedFile',
        attachmentId: attachment.id,
        displayName: helperString(block.displayName, 'embedded-file display name', 255)
      };
    }
    if (block.kind === 'unknown') {
      return { kind: 'unknown', description: helperString(block.description, 'unsupported-content description', 1_000, true) };
    }
    throw new Error('The OneNote helper returned an unsupported content block type.');
  };

  const validatePage = page => {
    counters.pages += 1;
    if (counters.pages > HELPER_RESULT_LIMITS.maxPages || !helperRecord(page)) {
      throw new Error('The OneNote helper returned an invalid or oversized page collection.');
    }
    const id = helperString(page.id, 'page ID', 128);
    const title = helperString(page.title, 'page title', 512);
    if (!Number.isSafeInteger(page.level) || page.level < 0 || page.level > 64) {
      throw new Error('The OneNote helper returned an invalid page hierarchy level.');
    }
    if (!Array.isArray(page.blocks)) {
      throw new Error('The OneNote helper returned an invalid page block collection.');
    }
    const author = page.author === null ? null : helperString(page.author, 'page author', 256, true);
    const inkBudget = { strokes: 0, points: 0 };
    return {
      id,
      title,
      level: page.level,
      createdAt: helperNullableTime(page.createdAt, 'page-created'),
      updatedAt: helperNullableTime(page.updatedAt, 'page-updated'),
      author,
      blocks: page.blocks.map(block => validateBlock(block, inkBudget))
    };
  };

  const validateEntry = (entry, depth) => {
    if (!helperRecord(entry)) throw new Error('The OneNote helper returned an invalid notebook entry.');
    const id = helperString(entry.id, 'section or group ID', 128);
    const title = helperString(entry.title, 'section or group title', 512);
    if (entry.kind === 'section') {
      counters.sections += 1;
      if (counters.sections > HELPER_RESULT_LIMITS.maxSections || !Array.isArray(entry.pages)) {
        throw new Error('The OneNote helper returned an invalid section.');
      }
      return { kind: 'section', id, title, pages: entry.pages.map(validatePage) };
    }
    if (entry.kind === 'sectionGroup') {
      counters.groups += 1;
      if (counters.groups > HELPER_RESULT_LIMITS.maxGroups ||
          depth >= HELPER_RESULT_LIMITS.maxGroupDepth ||
          !Array.isArray(entry.entries)) {
        throw new Error('The OneNote helper returned an invalid section group.');
      }
      return { kind: 'sectionGroup', id, title, entries: entry.entries.map(child => validateEntry(child, depth + 1)) };
    }
    throw new Error('The OneNote helper returned an unsupported notebook entry type.');
  };

  const title = helperString(result.title, 'result title', 512);
  if (!Array.isArray(result.entries)) throw new Error('The OneNote helper returned an invalid section collection.');
  if (result.kind === 'section' && (result.entries.length !== 1 || result.entries[0]?.kind !== 'section')) {
    throw new Error('The OneNote section result must contain exactly one section entry.');
  }
  const entries = result.entries.map(entry => validateEntry(entry, 0));
  if (referencedAttachmentIds.size !== attachments.length ||
      attachments.some(attachment => !referencedAttachmentIds.has(attachment.id))) {
    throw new Error('The OneNote helper returned an attachment that is not referenced by imported content.');
  }

  return { kind: result.kind, title, entries, attachments };
}

function validateHelperWarnings(warnings) {
  if (!Array.isArray(warnings) || warnings.length > HELPER_RESULT_LIMITS.maxWarnings) {
    throw new Error('The OneNote helper returned too many warnings.');
  }
  return warnings.map(warning => {
    if (!helperRecord(warning) ||
        !['notebook', 'section', 'page', 'attachment'].includes(warning.scope) ||
        typeof warning.code !== 'string' || !/^[a-z0-9_-]{1,80}$/i.test(warning.code) ||
        typeof warning.message !== 'string' || warning.message.length > 4_000 ||
        (warning.pageId !== undefined && (typeof warning.pageId !== 'string' || warning.pageId.length > 128)) ||
        (warning.pageTitle !== undefined && (typeof warning.pageTitle !== 'string' || warning.pageTitle.length > 1_024))) {
      throw new Error('The OneNote helper returned an invalid warning.');
    }
    return {
      scope: warning.scope,
      code: warning.code,
      message: warning.message,
      ...(warning.pageId === undefined ? {} : { pageId: warning.pageId }),
      ...(warning.pageTitle === undefined ? {} : { pageTitle: warning.pageTitle })
    };
  });
}

function validateHelperResponse(output, expectedKind, protocolVersion = PROTOCOL_VERSION) {
  if (!helperRecord(output)) {
    throw new Error('The OneNote helper returned an invalid response envelope.');
  }
  if (output.protocolVersion !== protocolVersion) {
    throw new Error('The OneNote helper returned an unsupported protocol version.');
  }
  if (output.status === 'error') {
    if (!helperRecord(output.error)) {
      throw new Error('The OneNote helper returned an invalid error response.');
    }
    const message = typeof output.error.message === 'string'
      ? output.error.message.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 2000)
      : 'The OneNote helper reported an unspecified error.';
    const error = new Error(message);
    if (typeof output.error.code === 'string' && /^[a-z0-9_-]{1,80}$/i.test(output.error.code)) {
      error.code = output.error.code;
    }
    throw error;
  }
  if (output.status !== 'ok') throw new Error('The OneNote helper returned an invalid result status.');

  if (protocolVersion === EXPORT_PROTOCOL_VERSION) {
    const result = output.result;
    if (expectedKind === 'notebook') {
      if (!helperRecord(result) ||
          result.kind !== 'notebook' ||
          result.writer !== 'Brightdesk Notes' ||
          typeof result.writerVersion !== 'string' ||
          !result.writerVersion.trim() ||
          !Number.isSafeInteger(result.sectionCount) || result.sectionCount < 1 ||
          !Number.isSafeInteger(result.pageCount) || result.pageCount < 1 ||
          result.internalReadBack !== 'passed' ||
          result.microsoftOneNoteAcceptance !== 'not_verified' ||
          !Array.isArray(result.files) || result.files.length < 2 || result.files.length > 2_000 ||
          !Array.isArray(result.warnings) || result.warnings.length > 5_000 ||
          typeof result.warningsTruncated !== 'boolean') {
        throw new Error('The OneNote helper returned an invalid notebook export summary.');
      }
      let totalBytes = 0;
      const paths = new Set();
      let hasSection = false;
      let hasRootToc = false;
      const files = result.files.map(file => {
        if (!helperRecord(file) ||
            typeof file.relativePath !== 'string' ||
            !Number.isSafeInteger(file.sizeBytes) || file.sizeBytes <= 0 || file.sizeBytes > 32 * 1024 * 1024 ||
            typeof file.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(file.sha256)) {
          throw new Error('The OneNote helper returned an invalid generated file manifest entry.');
        }
        const parts = file.relativePath.split('/');
        if (!safeGeneratedRelativePath(file.relativePath) ||
            paths.has(file.relativePath.toLocaleLowerCase('en-US'))) {
          throw new Error('The OneNote helper returned an unsafe or duplicate output path.');
        }
        paths.add(file.relativePath.toLocaleLowerCase('en-US'));
        totalBytes += file.sizeBytes;
        if (totalBytes > 64 * 1024 * 1024) {
          throw new Error('The OneNote helper output exceeds the 64 MiB notebook limit.');
        }
        const lower = file.relativePath.toLowerCase();
        if (lower.endsWith('.one')) hasSection = true;
        if (parts.length === 1 && lower.endsWith('.onetoc2')) hasRootToc = true;
        return {
          relativePath: file.relativePath,
          sizeBytes: file.sizeBytes,
          sha256: file.sha256.toLowerCase()
        };
      });
      if (!hasSection || !hasRootToc) {
        throw new Error('The OneNote helper did not return both section files and a root notebook index.');
      }
      const warnings = result.warnings.map(warning => {
        if (!helperRecord(warning) ||
            !['notebook', 'section', 'page'].includes(warning.scope) ||
            typeof warning.code !== 'string' || !/^[a-z0-9_-]{1,128}$/i.test(warning.code) ||
            typeof warning.message !== 'string' || !warning.message.trim() || warning.message.length > 2_000) {
          throw new Error('The OneNote helper returned an invalid export warning.');
        }
        return {
          scope: warning.scope,
          code: warning.code,
          message: warning.message,
          ...(typeof warning.pageId === 'string' ? { pageId: warning.pageId.slice(0, 128) } : {}),
          ...(typeof warning.pageTitle === 'string' ? { pageTitle: warning.pageTitle.slice(0, 200) } : {})
        };
      });
      return {
        protocolVersion: EXPORT_PROTOCOL_VERSION,
        status: 'ok',
        result: {
          kind: 'notebook',
          writer: result.writer,
          writerVersion: result.writerVersion,
          sectionCount: result.sectionCount,
          pageCount: result.pageCount,
          internalReadBack: result.internalReadBack,
          microsoftOneNoteAcceptance: result.microsoftOneNoteAcceptance,
          files,
          warnings,
          warningsTruncated: result.warningsTruncated
        }
      };
    }

    if (!helperRecord(result) ||
        result.kind !== 'export-manifest-validation' ||
        result.schemaVersion !== 1 ||
        typeof result.notebookTitle !== 'string' ||
        !result.notebookTitle.trim() ||
        result.notebookTitle.length > 200 ||
        !['sectionGroups', 'sections', 'pages', 'attachments', 'warnings'].every(key =>
          Number.isSafeInteger(result[key]) && result[key] >= 0
        )) {
      throw new Error('The OneNote helper returned an invalid export-manifest validation summary.');
    }
    return {
      protocolVersion: EXPORT_PROTOCOL_VERSION,
      status: 'ok',
      result: {
        kind: 'export-manifest-validation',
        schemaVersion: result.schemaVersion,
        notebookTitle: result.notebookTitle,
        sectionGroups: result.sectionGroups,
        sections: result.sections,
        pages: result.pages,
        attachments: result.attachments,
        warnings: result.warnings
      },
      warnings: []
    };
  }

  return {
    protocolVersion: PROTOCOL_VERSION,
    status: 'ok',
    result: validateOneNoteResult(output.result, expectedKind),
    warnings: validateHelperWarnings(output.warnings)
  };
}

function hasValidImageSignature(buffer, extension) {
  if (!Buffer.isBuffer(buffer)) return false;
  if (extension === 'png') {
    return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (extension === 'jpg' || extension === 'jpeg') return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (extension === 'gif') {
    const signature = buffer.subarray(0, 6).toString('ascii');
    return buffer.length >= 6 && (signature === 'GIF87a' || signature === 'GIF89a');
  }
  if (extension === 'webp') {
    return buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
}

async function readStagedOneNoteAttachments(stagingRoot, attachments) {
  if (!Array.isArray(attachments) || !attachments.length) return [];
  const root = await fs.realpath(stagingRoot);
  const outputDirectory = path.join(root, '__brightdesk_output');
  const directoryStat = await fs.lstat(outputDirectory).catch(() => null);
  if (!directoryStat || directoryStat.isSymbolicLink() || !directoryStat.isDirectory()) {
    throw new Error('The OneNote attachment output directory is missing or unsafe.');
  }
  const outputRealPath = await fs.realpath(outputDirectory);
  if (!isWithinRoot(root, outputRealPath)) {
    throw new Error('The OneNote attachment output directory resolves outside staging.');
  }

  const output = [];
  for (const attachment of attachments) {
    const expectedRelative = '__brightdesk_output/' + attachment.id + '.' + attachment.extension;
    if (attachment.relativePath !== expectedRelative) {
      throw new Error('The OneNote helper returned an invalid attachment output path.');
    }
    const candidate = path.resolve(root, ...expectedRelative.split('/'));
    if (!isWithinRoot(outputRealPath, candidate)) {
      throw new Error('The OneNote attachment path resolves outside its output directory.');
    }
    const stat = await fs.lstat(candidate).catch(() => null);
    if (!stat || stat.isSymbolicLink() || !stat.isFile()) {
      throw new Error('A OneNote attachment file was not found as a regular staged file.');
    }
    if (stat.size !== attachment.sizeBytes || stat.size > MAX_ONE_NOTE_ATTACHMENT_BYTES) {
      throw new Error('A OneNote attachment file does not match its declared size limit.');
    }
    const realFilePath = await fs.realpath(candidate);
    if (!isWithinRoot(outputRealPath, realFilePath)) {
      throw new Error('A OneNote attachment file resolves outside the private output directory.');
    }
    const data = await fs.readFile(realFilePath);
    if (data.length !== attachment.sizeBytes) {
      throw new Error('A OneNote attachment changed while it was being read.');
    }
    if (attachment.kind === 'image' && !hasValidImageSignature(data, attachment.extension)) {
      throw new Error('A OneNote image attachment does not match its declared image signature.');
    }
    const sha256 = crypto.createHash('sha256').update(data).digest('hex');
    const { relativePath, ...metadata } = attachment;
    output.push({ ...metadata, data, sha256 });
  }
  return output;
}

const HELPER_STOPPED_MESSAGE =
  'Brightdesk Notes could not finish working with this OneNote notebook. Your notes and files have not been changed. Restart Brightdesk Notes and try again.';

// Each attempt must make its own private copy of the files. A helper that answered, timed out or was cancelled is not started again.
async function retryStoppedHelper(attempt, signal) {
  try {
    return await attempt();
  } catch (error) {
    if (!error?.helperStopped || signal?.aborted) throw error;
    console.warn('The OneNote helper stopped and is started once more.', error.message);
  }
  try {
    return await attempt();
  } catch (error) {
    if (!error?.helperStopped) throw error;
    console.warn('The OneNote helper stopped again.', error.message);
    throw new Error(HELPER_STOPPED_MESSAGE, { cause: error });
  }
}

function runOneNoteHelper(options) {
  const helperPath = options?.helperPath;
  if (typeof helperPath !== 'string' || !path.isAbsolute(helperPath)) {
    return Promise.reject(new TypeError('An absolute OneNote helper path is required.'));
  }

  const spawnProcess = options.spawnProcess || spawn;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxStdoutBytes = options.maxStdoutBytes ?? DEFAULT_MAX_STDOUT_BYTES;
  const maxStderrBytes = options.maxStderrBytes ?? DEFAULT_MAX_STDERR_BYTES;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > MAX_TIMEOUT_MS ||
      !Number.isSafeInteger(maxStdoutBytes) || maxStdoutBytes <= 0 ||
      !Number.isSafeInteger(maxStderrBytes) || maxStderrBytes <= 0) {
    return Promise.reject(new TypeError('Invalid OneNote helper execution limits.'));
  }

  return (async () => {
    const request = await validateOneNoteHelperRequest(options);
    const cwd = await fs.realpath(options.stagingRoot);
    return new Promise((resolve, reject) => {
      let child;
      let settled = false;
      let stopped = false;
      let stdoutBytes = 0;
      let stderrBytes = 0;
      const stdout = [];
      const stderr = [];
      let timer;

      const cleanup = () => {
        if (timer) clearTimeout(timer);
        if (options.signal) options.signal.removeEventListener('abort', onAbort);
      };
      const finish = (error, value) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (error && stopped) error.helperStopped = true;
        if (error) reject(error);
        else resolve(value);
      };
      const terminate = () => {
        try { child?.kill('SIGKILL'); } catch {}
      };
      const failAndTerminate = error => {
        finish(error);
        terminate();
      };
      const onAbort = () => {
        const error = new Error('OneNote helper operation was cancelled.');
        error.name = 'AbortError';
        failAndTerminate(error);
      };

      if (options.signal?.aborted) {
        const error = new Error('OneNote helper operation was cancelled.');
        error.name = 'AbortError';
        finish(error);
        return;
      }

      try {
        child = spawnProcess(helperPath, [], {
          cwd,
          env: helperEnvironment(),
          shell: false,
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe']
        });
      } catch (error) {
        finish(new Error('The OneNote helper could not be started: ' + error.message));
        return;
      }

      if (!child || !child.stdout || !child.stderr || !child.stdin ||
          typeof child.on !== 'function' || typeof child.kill !== 'function') {
        finish(new Error('The OneNote helper process could not be created.'));
        return;
      }

      options.signal?.addEventListener('abort', onAbort, { once: true });
      timer = setTimeout(() => failAndTerminate(new Error('The OneNote helper timed out after ' + timeoutMs + ' ms.')), timeoutMs);

      child.stdout.on('data', chunk => {
        if (settled) return;
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        stdoutBytes += buffer.length;
        if (stdoutBytes > maxStdoutBytes) {
          failAndTerminate(new Error('The OneNote helper exceeded the stdout size limit.'));
          return;
        }
        stdout.push(buffer);
      });
      child.stderr.on('data', chunk => {
        if (settled) return;
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        stderrBytes += buffer.length;
        if (stderrBytes > maxStderrBytes) {
          failAndTerminate(new Error('The OneNote helper exceeded the stderr size limit.'));
        } else {
          stderr.push(buffer);
        }
      });
      child.once('error', error => finish(new Error('The OneNote helper failed: ' + error.message)));
      child.once('close', (code, signal) => {
        if (settled) return;
        stopped = code !== 0 && stdoutBytes === 0;
        const diagnostic = Buffer.concat(stderr).toString('utf8').trim().slice(0, 1000);
        try {
          const responseText = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(stdout)).trim();
          if (!responseText || /[\r\n]/.test(responseText)) {
            throw new Error('The OneNote helper must return exactly one JSON response line.');
          }
          const expectedKind = request.protocolVersion === EXPORT_PROTOCOL_VERSION
            ? request.operation === 'export-notebook' ? 'notebook' : 'export-manifest-validation'
            : request.operation === 'inspect-section' ? 'section' : 'notebook';
          const response = validateHelperResponse(JSON.parse(responseText), expectedKind, request.protocolVersion);
          if (code !== 0) {
            throw new Error(
              'The OneNote helper exited with code ' + String(code) +
              (signal ? ' (' + signal + ')' : '') +
              (diagnostic ? ': ' + diagnostic : '.')
            );
          }
          if (request.protocolVersion === EXPORT_PROTOCOL_VERSION) {
            finish(null, response);
          } else {
            readStagedOneNoteAttachments(cwd, response.result.attachments).then(attachments => {
              finish(null, {
                ...response,
                result: { ...response.result, attachments }
              });
            }).catch(error => finish(new Error('The OneNote helper returned invalid attachment output: ' + error.message)));
          }
        } catch (error) {
          if (error.code) finish(error);
          else if (code !== 0) {
            finish(new Error(
              'The OneNote helper exited with code ' + String(code) +
              (signal ? ' (' + signal + ')' : '') +
              (diagnostic ? ': ' + diagnostic : '') +
              ': ' + error.message
            ));
          } else {
            finish(new Error('The OneNote helper returned invalid JSON or protocol data: ' + error.message));
          }
        }
      });

      child.stdin.once('error', error => {
        if (settled) return;
        stopped = true;
        failAndTerminate(new Error('The OneNote helper request could not be sent: ' + error.message));
      });
      child.stdin.end(JSON.stringify(request) + '\n');
    });
  })();
}

module.exports = {
  PROTOCOL_VERSION,
  EXPORT_PROTOCOL_VERSION,
  EXPORT_MANIFEST_RELATIVE_PATH,
  MAX_EXPORT_MANIFEST_BYTES,
  resolveOneNoteHelperPath,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_MAX_STDOUT_BYTES,
  DEFAULT_MAX_STDERR_BYTES,
  validateOneNoteHelperRequest,
  validateHelperResponse,
  readStagedOneNoteAttachments,
  runOneNoteHelper,
  retryStoppedHelper
};
