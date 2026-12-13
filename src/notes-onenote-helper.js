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

function validateHelperResponse(output, expectedKind) {
  if (!output || typeof output !== 'object' || Array.isArray(output)) {
    throw new Error('The OneNote helper returned an invalid response envelope.');
  }
  if (output.protocolVersion !== PROTOCOL_VERSION) {
    throw new Error('The OneNote helper returned an unsupported protocol version.');
  }
  if (output.status === 'error') {
    const message = typeof output.error?.message === 'string'
      ? output.error.message.slice(0, 2000)
      : 'The OneNote parser reported an unspecified error.';
    const error = new Error(message);
    if (typeof output.error?.code === 'string' && /^[a-z0-9_-]{1,80}$/i.test(output.error.code)) {
      error.code = output.error.code;
    }
    throw error;
  }
  if (output.status !== 'ok' || !output.result || typeof output.result !== 'object' || Array.isArray(output.result)) {
    throw new Error('The OneNote helper returned an invalid result.');
  }
  if (!['section', 'notebook'].includes(output.result.kind) ||
      (expectedKind && output.result.kind !== expectedKind)) {
    throw new Error('The OneNote helper returned a result type that does not match the request.');
  }
  if (typeof output.result.title !== 'string' || !output.result.title.trim() ||
      output.result.title.length > 512 ||
      Array.from(output.result.title).some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) {
    throw new Error('The OneNote helper returned an invalid title.');
  }
  if (output.warnings !== undefined) {
    if (!Array.isArray(output.warnings) || output.warnings.length > 10_000) {
      throw new Error('The OneNote helper returned too many warnings.');
    }
    for (const warning of output.warnings) {
      if (!warning || typeof warning !== 'object' || Array.isArray(warning) ||
          typeof warning.message !== 'string' || warning.message.length > 2000) {
        throw new Error('The OneNote helper returned an invalid warning.');
      }
    }
  }
  return output;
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
      const onAbort = () => failAndTerminate(new Error('OneNote import helper was cancelled.'));

      if (options.signal?.aborted) {
        finish(new Error('OneNote import helper was cancelled.'));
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
