'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const CONNECTION_FILE = 'agent-connection.json';
const TOKEN_FILE = 'agent-control.token';
const CONNECTION_VERSION = 1;
const MAX_CONNECTION_BYTES = 1024 * 1024;
const MAX_TOKEN_FILE_BYTES = 4096;
const MAX_REQUEST_BYTES = 1024 * 1024;
const MAX_REPLY_BYTES = 8 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 5000;
const MAX_TIMEOUT_MS = 30000;
const HEX_256 = /^[0-9a-f]{64}$/i;
const CELL_REFERENCE = /^\$?([A-Z]{1,3})\$?([1-9][0-9]{0,6})$/i;

function resolveGridCraftSettingsDirectory({
  platform = process.platform,
  env = process.env,
  homeDir = os.homedir()
} = {}) {
  if (platform === 'win32') {
    const roaming = typeof env.APPDATA === 'string' && env.APPDATA.trim()
      ? env.APPDATA
      : path.win32.join(homeDir, 'AppData', 'Roaming');
    return path.win32.join(roaming, 'GridCraft');
  }
  if (platform === 'darwin') {
    return path.join(homeDir, 'Library', 'Application Support', 'GridCraft');
  }
  if (platform === 'linux' || platform === 'freebsd' || platform === 'openbsd') {
    const configHome = typeof env.XDG_CONFIG_HOME === 'string' && env.XDG_CONFIG_HOME.trim()
      ? env.XDG_CONFIG_HOME
      : path.join(homeDir, '.config');
    return path.join(configHome, 'gridcraft');
  }
  throw new Error('GridCraft connection discovery is not supported on this operating system.');
}

function isPlainRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function safeString(value, label, maximum, { allowEmpty = false } = {}) {
  if (typeof value !== 'string' || value.length > maximum ||
      (!allowEmpty && !value.trim()) || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) {
    throw new Error('Invalid GridCraft ' + label + '.');
  }
  return value;
}

function validateWorkbookId(value) {
  return safeString(value, 'workbook identifier', 256);
}

function validateCellReference(value) {
  const cell = safeString(value, 'cell reference', 10).toUpperCase();
  const match = CELL_REFERENCE.exec(cell);
  if (!match) throw new Error('GridCraft cell reference must be a single A1 cell, such as B7.');
  let column = 0;
  for (const char of match[1].replaceAll('$', '')) {
    column = column * 26 + char.charCodeAt(0) - 64;
  }
  const row = Number(match[2]);
  if (column < 1 || column > 16384 || row < 1 || row > 1048576) {
    throw new Error('GridCraft cell reference is outside the supported worksheet range.');
  }
  return match[1].replaceAll('$', '') + row;
}

function validateSheetName(value) {
  if (value === undefined || value === null || value === '') return undefined;
  return safeString(value, 'sheet name', 31);
}

function validateNoteText(value) {
  const text = safeString(value, 'note text', 10000);
  if (!text.trim()) throw new Error('GridCraft note text cannot be empty.');
  return text;
}

function validateAuthor(value) {
  if (value === undefined || value === null || value === '') return 'Brightdesk Notes';
  return safeString(value, 'comment author', 128);
}

function timingSafeHexEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string' || !HEX_256.test(left) || !HEX_256.test(right)) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(left, 'hex'), Buffer.from(right, 'hex'));
}

function createGridCraftProof(token, role, clientNonce, serverNonce) {
  if (!['server', 'client'].includes(role) || !HEX_256.test(clientNonce) || !HEX_256.test(serverNonce)) {
    throw new Error('Invalid GridCraft authentication challenge.');
  }
  const label = 'photocraft-control-v1 ' + role;
  return crypto.createHmac('sha256', token.toLowerCase())
    .update(label + '\n' + clientNonce.toLowerCase() + '\n' + serverNonce.toLowerCase())
    .digest('hex');
}

function isWithinDirectory(directory, candidate) {
  const relative = path.relative(directory, candidate);
  return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
}

async function readRegularFile(filePath, maximumBytes, label) {
  const metadata = await fs.lstat(filePath);
  if (!metadata.isFile() || metadata.isSymbolicLink()) {
    throw new Error('GridCraft ' + label + ' must be a regular file, not a symbolic link.');
  }
  if (metadata.size > maximumBytes) {
    throw new Error('GridCraft ' + label + ' exceeds its size limit.');
  }
  return { metadata, bytes: await fs.readFile(filePath) };
}

async function loadGridCraftConnection(settingsDirectory) {
  if (typeof settingsDirectory !== 'string' || !path.isAbsolute(settingsDirectory)) {
    throw new TypeError('An absolute GridCraft settings directory is required.');
  }
  const root = path.resolve(settingsDirectory);
  const connectionPath = path.join(root, CONNECTION_FILE);
  let connectionBytes;
  try {
    ({ bytes: connectionBytes } = await readRegularFile(connectionPath, MAX_CONNECTION_BYTES, 'connection file'));
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      throw new Error('GridCraft is not connected. Open GridCraft and enable its authenticated AI-agent connection first.');
    }
    throw error;
  }

  let connection;
  try {
    connection = JSON.parse(connectionBytes.toString('utf8'));
  } catch {
    throw new Error('GridCraft connection information is not valid JSON.');
  }
  if (!isPlainRecord(connection) ||
      connection.version !== CONNECTION_VERSION ||
      !Number.isSafeInteger(connection.pid) || connection.pid < 1 ||
      !Number.isInteger(connection.port) || connection.port < 1 || connection.port > 65535) {
    throw new Error('GridCraft connection information has an unsupported version or invalid process/port.');
  }
  safeString(connection.app, 'application version', 128);

  if (typeof connection.tokenFile !== 'string' || !connection.tokenFile.trim()) {
    throw new Error('GridCraft connection information is missing its token file.');
  }
  const declaredTokenPath = path.isAbsolute(connection.tokenFile)
    ? path.resolve(connection.tokenFile)
    : path.resolve(root, connection.tokenFile);
  const expectedTokenPath = path.join(root, TOKEN_FILE);
  if (declaredTokenPath !== expectedTokenPath || !isWithinDirectory(root, declaredTokenPath)) {
    throw new Error('GridCraft token file must be agent-control.token inside the GridCraft settings folder.');
  }

  let tokenFile;
  try {
    tokenFile = await readRegularFile(declaredTokenPath, MAX_TOKEN_FILE_BYTES, 'token file');
  } catch (error) {
    if (error && error.code === 'ENOENT') throw new Error('GridCraft authentication token file is missing.');
    throw error;
  }
  if (process.platform !== 'win32' && (tokenFile.metadata.mode & 0o077) !== 0) {
    throw new Error('GridCraft authentication token file permissions are too broad; it must be owner-only.');
  }
  if (typeof process.getuid === 'function' && tokenFile.metadata.uid !== process.getuid()) {
    throw new Error('GridCraft authentication token file is not owned by the current user.');
  }

  const token = tokenFile.bytes.toString('utf8').trim();
  if (!HEX_256.test(token)) throw new Error('GridCraft authentication token must contain exactly 64 hexadecimal characters.');

  return Object.freeze({
    port: connection.port,
    pid: connection.pid,
    appVersion: connection.app,
    token
  });
}

function createJsonLineReader(socket) {
  let buffer = Buffer.alloc(0);
  const queue = [];
  let waiting = null;
  let failure = null;
  let ended = false;

  const pump = () => {
    if (!waiting) return;
    if (failure) {
      const current = waiting;
      waiting = null;
      current.reject(failure);
      return;
    }
    if (queue.length) {
      const current = waiting;
      waiting = null;
      current.resolve(queue.shift());
      return;
    }
    if (ended) {
      const current = waiting;
      waiting = null;
      current.reject(new Error('GridCraft closed the connection before replying.'));
    }
  };

  socket.on('data', chunk => {
    if (failure) return;
    buffer = Buffer.concat([buffer, chunk]);
    let newline;
    while ((newline = buffer.indexOf(0x0a)) >= 0) {
      const line = buffer.subarray(0, newline);
      buffer = buffer.subarray(newline + 1);
      if (line.length > MAX_REPLY_BYTES) {
        failure = new Error('GridCraft reply exceeded the 8 MiB protocol limit.');
        break;
      }
      if (line.length === 0) continue;
      queue.push(line.toString('utf8'));
      if (queue.length > 4) {
        failure = new Error('GridCraft sent too many unsolicited protocol replies.');
        break;
      }
    }
    if (buffer.length > MAX_REPLY_BYTES) {
      failure = new Error('GridCraft reply exceeded the 8 MiB protocol limit.');
    }
    pump();
  });
  socket.on('error', error => {
    failure = failure || error;
    pump();
  });
  socket.on('end', () => {
    ended = true;
    if (buffer.length && !failure) failure = new Error('GridCraft sent an incomplete protocol reply.');
    pump();
  });
  socket.on('close', () => {
    ended = true;
    pump();
  });

  return {
    readLine() {
      if (failure) return Promise.reject(failure);
      if (queue.length) return Promise.resolve(queue.shift());
      if (ended) return Promise.reject(new Error('GridCraft closed the connection before replying.'));
      if (waiting) return Promise.reject(new Error('A GridCraft reply is already being read.'));
      return new Promise((resolve, reject) => {
        waiting = { resolve, reject };
        pump();
      });
    }
  };
}

function sendJsonLine(socket, value) {
  const line = JSON.stringify(value);
  if (Buffer.byteLength(line, 'utf8') > MAX_REQUEST_BYTES) {
    return Promise.reject(new Error('GridCraft request exceeds the 1 MiB protocol limit.'));
  }
  return new Promise((resolve, reject) => {
    socket.write(line + '\n', error => error ? reject(error) : resolve());
  });
}

async function readJsonReply(reader, expectedId, label) {
  let value;
  try {
    value = JSON.parse(await reader.readLine());
  } catch (error) {
    throw new Error('Invalid GridCraft ' + label + ' response: ' + error.message);
  }
  if (!isPlainRecord(value) || value.id !== expectedId || typeof value.ok !== 'boolean') {
    throw new Error('GridCraft returned an invalid ' + label + ' response envelope.');
  }
  if (!value.ok) {
    throw new Error(safeString(value.error || 'GridCraft request failed.', 'error message', 2048, { allowEmpty: false }));
  }
  return value.result;
}

async function openLoopbackSocket(port, timeoutMs) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: '127.0.0.1', port });
    const onError = error => {
      socket.destroy();
      reject(new Error('Could not connect to the local GridCraft application: ' + error.message));
    };
    socket.setTimeout(timeoutMs);
    const onTimeout = () => onError(new Error('connection timed out'));
    socket.once('timeout', onTimeout);
    socket.once('error', onError);
    socket.once('connect', () => {
      socket.removeListener('error', onError);
      socket.removeListener('timeout', onTimeout);
      resolve(socket);
    });
  });
}

async function requestGridCraft({ port, token, method, params, timeoutMs = DEFAULT_TIMEOUT_MS }) {
  const socket = await openLoopbackSocket(port, timeoutMs);
  const reader = createJsonLineReader(socket);
  socket.setTimeout(timeoutMs, () => socket.destroy(new Error('GridCraft request timed out.')));

  try {
    const clientNonce = crypto.randomBytes(32).toString('hex');
    await sendJsonLine(socket, {
      id: 1,
      method: 'auth.challenge',
      params: { clientNonce }
    });
    const challenge = await readJsonReply(reader, 1, 'authentication challenge');
    if (!isPlainRecord(challenge) || !HEX_256.test(challenge.serverNonce || '') ||
        !timingSafeHexEqual(
          createGridCraftProof(token, 'server', clientNonce, challenge.serverNonce),
          challenge.serverProof
        )) {
      throw new Error('The GridCraft server could not prove it owns the expected authentication token.');
    }

    const clientProof = createGridCraftProof(token, 'client', clientNonce, challenge.serverNonce);
    await sendJsonLine(socket, {
      id: 2,
      method: 'auth',
      params: { proof: clientProof }
    });
    const authentication = await readJsonReply(reader, 2, 'authentication');
    if (!isPlainRecord(authentication) || authentication.authenticated !== true) {
      throw new Error('GridCraft did not confirm successful authentication.');
    }

    await sendJsonLine(socket, { id: 3, method, params });
    return await readJsonReply(reader, 3, 'command');
  } finally {
    socket.end();
    socket.destroy();
  }
}

function createGridCraftBridge(options = {}) {
  const settingsDirectory = options.settingsDirectory || resolveGridCraftSettingsDirectory(options);
  const timeoutMs = Number.isInteger(options.timeoutMs)
    ? Math.min(Math.max(options.timeoutMs, 500), MAX_TIMEOUT_MS)
    : DEFAULT_TIMEOUT_MS;

  async function call(method, params = {}) {
    const connection = await loadGridCraftConnection(settingsDirectory);
    return requestGridCraft({
      port: connection.port,
      token: connection.token,
      method,
      params,
      timeoutMs
    });
  }

  function execute(command, params, doc) {
    const workbookId = validateWorkbookId(doc);
    const commandParams = { ...params };
    return call('engine.execute', { command, params: commandParams, doc: workbookId });
  }

  return Object.freeze({
    async connect() {
      const connection = await loadGridCraftConnection(settingsDirectory);
      const windows = await requestGridCraft({
        port: connection.port,
        token: connection.token,
        method: 'window.list',
        params: {},
        timeoutMs
      });
      if (!Array.isArray(windows)) throw new Error('GridCraft returned an invalid open-workbook list.');
      return {
        connected: true,
        appVersion: connection.appVersion,
        windows: windows.filter(window => isPlainRecord(window) &&
          typeof window.doc === 'string' && window.doc.length > 0 &&
          typeof window.title === 'string')
          .map(window => ({
            window: typeof window.window === 'string' ? window.window : '',
            doc: window.doc,
            title: window.title,
            active: window.active === true,
            dirty: window.dirty === true
          }))
      };
    },

    async listWindows() {
      const windows = await call('window.list', {});
      if (!Array.isArray(windows)) throw new Error('GridCraft returned an invalid open-workbook list.');
      return windows;
    },

    async getCell({ doc, sheet, cell } = {}) {
      const params = { cell: validateCellReference(cell) };
      const sheetName = validateSheetName(sheet);
      if (sheetName !== undefined) params.sheet = sheetName;
      return execute('cell.get', params, doc);
    },

    async createCellNote({ doc, sheet, cell, text, author } = {}) {
      const params = {
        cell: validateCellReference(cell),
        text: validateNoteText(text),
        author: validateAuthor(author)
      };
      const sheetName = validateSheetName(sheet);
      if (sheetName !== undefined) params.sheet = sheetName;
      return execute('review.newNote', params, doc);
    },

    async createCellComment({ doc, sheet, cell, text, author } = {}) {
      const params = {
        cell: validateCellReference(cell),
        text: validateNoteText(text),
        author: validateAuthor(author)
      };
      const sheetName = validateSheetName(sheet);
      if (sheetName !== undefined) params.sheet = sheetName;
      return execute('review.newComment', params, doc);
    },

    async replyToCellComment({ doc, sheet, cell, text, author } = {}) {
      const params = {
        cell: validateCellReference(cell),
        text: validateNoteText(text),
        author: validateAuthor(author)
      };
      const sheetName = validateSheetName(sheet);
      if (sheetName !== undefined) params.sheet = sheetName;
      return execute('review.replyComment', params, doc);
    },

    async resolveCellComment({ doc, sheet, cell, resolved = true } = {}) {
      if (typeof resolved !== 'boolean') throw new TypeError('GridCraft comment resolution must be true or false.');
      const params = { cell: validateCellReference(cell), resolved };
      const sheetName = validateSheetName(sheet);
      if (sheetName !== undefined) params.sheet = sheetName;
      return execute('review.resolveComment', params, doc);
    }
  });
}

module.exports = {
  CONNECTION_FILE,
  TOKEN_FILE,
  createGridCraftBridge,
  createGridCraftProof,
  loadGridCraftConnection,
  resolveGridCraftSettingsDirectory,
  validateCellReference
};
