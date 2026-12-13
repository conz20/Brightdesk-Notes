'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const { TextDecoder } = require('node:util');

const PROTOCOL_VERSION = 1;
const DEFAULT_TIMEOUT_MS = 120_000;
const MAX_TIMEOUT_MS = 600_000;
const DEFAULT_MAX_STDOUT_BYTES = 32 * 1024 * 1024;
const DEFAULT_MAX_STDERR_BYTES = 64 * 1024;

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
    : path.join(basePath, 'native', 'onenote-helper', 'target', 'release', executableName);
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

async function validateOneNoteHelperRequest({ operation, stagingRoot, inputPath }) {
  if (!['inspect-section', 'inspect-notebook'].includes(operation)) {
    throw new Error('Unsupported OneNote helper operation.');
  }
  if (typeof stagingRoot !== 'string' || !stagingRoot.trim() || !path.isAbsolute(stagingRoot)) {
    throw new TypeError('The OneNote helper staging root must be an absolute path.');
  }
  const relativeInputPath = validateRelativeInputPath(inputPath);
  const rootRealPath = await fs.realpath(stagingRoot);
  const candidate = path.resolve(rootRealPath, ...relativeInputPath.split('/'));
  if (!isWithinRoot(rootRealPath, candidate)) {
    throw new Error('The OneNote helper input must stay inside the staging root.');
  }

  let currentPath = rootRealPath;
  const components = relativeInputPath.split('/');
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
  }

  const realInputPath = await fs.realpath(candidate);
  if (!isWithinRoot(rootRealPath, realInputPath)) {
    throw new Error('The OneNote helper input resolves outside the staging root.');
  }

  const extension = path.extname(relativeInputPath).toLowerCase();
  if (operation === 'inspect-section' && extension !== '.one') {
    throw new Error('The inspect-section operation must point to a .one file.');
  }
  if (operation === 'inspect-notebook' && extension !== '.onetoc2') {
    throw new Error('The inspect-notebook operation must point to a .onetoc2 file.');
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
  maxWarnings: 10_000
});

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

  const addTextBudget = (value, label) => {
    if (typeof value !== 'string' || value.length > HELPER_RESULT_LIMITS.maxTextCodeUnitsPerValue) {
      throw new Error('The OneNote helper returned invalid or oversized ' + label + '.');
    }
    // Text nodes may legitimately contain tabs and line breaks. Replace other C0
    // controls instead of rejecting the whole OneNote page or passing raw controls on.
    const text = value.replace(/[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F]/g, ' ');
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

  const validateBlock = block => {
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
    return {
      id,
      title,
      level: page.level,
      createdAt: helperNullableTime(page.createdAt, 'page-created'),
      updatedAt: helperNullableTime(page.updatedAt, 'page-updated'),
      author,
      blocks: page.blocks.map(validateBlock)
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
  if (!Array.isArray(result.attachments) || result.attachments.length !== 0) {
    throw new Error('The OneNote helper returned attachments before attachment extraction is enabled.');
  }

  return { kind: result.kind, title, entries, attachments: [] };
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

function validateHelperResponse(output, expectedKind) {
  if (!helperRecord(output)) {
    throw new Error('The OneNote helper returned an invalid response envelope.');
  }
  if (output.protocolVersion !== PROTOCOL_VERSION) {
    throw new Error('The OneNote helper returned an unsupported protocol version.');
  }
  if (output.status === 'error') {
    if (!helperRecord(output.error)) {
      throw new Error('The OneNote helper returned an invalid error response.');
    }
    const message = typeof output.error.message === 'string'
      ? output.error.message.replace(/[\\u0000-\\u001f\\u007f]/g, ' ').slice(0, 2000)
      : 'The OneNote parser reported an unspecified error.';
    const error = new Error(message);
    if (typeof output.error.code === 'string' && /^[a-z0-9_-]{1,80}$/i.test(output.error.code)) {
      error.code = output.error.code;
    }
    throw error;
  }
  if (output.status !== 'ok') throw new Error('The OneNote helper returned an invalid result status.');
  return {
    protocolVersion: PROTOCOL_VERSION,
    status: 'ok',
    result: validateOneNoteResult(output.result, expectedKind),
    warnings: validateHelperWarnings(output.warnings)
  };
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
        const error = new Error('OneNote import helper was cancelled.');
        error.name = 'AbortError';
        failAndTerminate(error);
      };

      if (options.signal?.aborted) {
        const error = new Error('OneNote import helper was cancelled.');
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
        const diagnostic = Buffer.concat(stderr).toString('utf8').trim().slice(0, 1000);
        try {
          const responseText = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(stdout)).trim();
          if (!responseText || /[\r\n]/.test(responseText)) {
            throw new Error('The OneNote helper must return exactly one JSON response line.');
          }
          const expectedKind = request.operation === 'inspect-section' ? 'section' : 'notebook';
          const response = validateHelperResponse(JSON.parse(responseText), expectedKind);
          if (code !== 0) {
            throw new Error(
              'The OneNote helper exited with code ' + String(code) +
              (signal ? ' (' + signal + ')' : '') +
              (diagnostic ? ': ' + diagnostic : '.')
            );
          }
          finish(null, response);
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
        if (!settled) failAndTerminate(new Error('The OneNote helper request could not be sent: ' + error.message));
      });
      child.stdin.end(JSON.stringify(request) + '\n');
    });
  })();
}

module.exports = {
  PROTOCOL_VERSION,
  resolveOneNoteHelperPath,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_MAX_STDOUT_BYTES,
  DEFAULT_MAX_STDERR_BYTES,
  validateOneNoteHelperRequest,
  validateHelperResponse,
  runOneNoteHelper
};
