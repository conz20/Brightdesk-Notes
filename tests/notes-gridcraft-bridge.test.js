'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');

const {
  createGridCraftBridge,
  resolveGridCraftSettingsDirectory
} = require('../src/notes-gridcraft-bridge');

const TOKEN = 'a'.repeat(64);

function proof(token, role, clientNonce, serverNonce) {
  return crypto.createHmac('sha256', token.toLowerCase())
    .update('photocraft-control-v1 ' + role + '\n' + clientNonce.toLowerCase() + '\n' + serverNonce.toLowerCase())
    .digest('hex');
}

async function createSettingsDirectory() {
  const settingsDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-gridcraft-'));
  const tokenPath = path.join(settingsDirectory, 'agent-control.token');
  await fs.writeFile(tokenPath, TOKEN, { mode: 0o600 });
  if (process.platform !== 'win32') await fs.chmod(tokenPath, 0o600);
  await fs.writeFile(path.join(settingsDirectory, 'agent-connection.json'), JSON.stringify({
    version: 1,
    pid: process.pid,
    port: 1,
    tokenFile: tokenPath,
    app: '0.20.0'
  }), { mode: 0o600 });
  return { settingsDirectory, tokenPath };
}

async function startFakeGridCraft(onRequest) {
  const requests = [];
  const server = net.createServer(socket => {
    const lines = readline.createInterface({ input: socket, crlfDelay: Infinity });
    const iterator = lines[Symbol.asyncIterator]();
    const send = value => socket.write(JSON.stringify(value) + '\n');
    const next = async () => {
      const item = await iterator.next();
      if (item.done) throw new Error('client closed before sending the expected request');
      return JSON.parse(item.value);
    };
    void (async () => {
      try {
        const challengeRequest = await next();
        requests.push(challengeRequest);
        const clientNonce = challengeRequest.params.clientNonce;
        const serverNonce = crypto.randomBytes(32).toString('hex');
        send({
          id: challengeRequest.id,
          ok: true,
          result: {
            serverNonce,
            serverProof: proof(TOKEN, 'server', clientNonce, serverNonce)
          }
        });

        const authRequest = await next();
        requests.push(authRequest);
        const expected = proof(TOKEN, 'client', clientNonce, serverNonce);
        const supplied = authRequest.params.proof;
        const authenticated = typeof supplied === 'string' &&
          /^[0-9a-f]{64}$/i.test(supplied) &&
          crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(supplied, 'hex'));
        send({
          id: authRequest.id,
          ok: authenticated,
          result: authenticated ? { authenticated: true } : undefined,
          error: authenticated ? undefined : 'authentication required'
        });
        if (!authenticated) return;

        const request = await next();
        requests.push(request);
        await onRequest(request, send);
      } catch (error) {
        socket.destroy(error);
      } finally {
        lines.close();
      }
    })();
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return {
    port: server.address().port,
    requests,
    close: () => new Promise(resolve => server.close(resolve))
  };
}

async function writeConnection(settingsDirectory, port, tokenPath) {
  await fs.writeFile(path.join(settingsDirectory, 'agent-connection.json'), JSON.stringify({
    version: 1, pid: process.pid, port, tokenFile: tokenPath, app: '0.20.0'
  }), { mode: 0o600 });
}

test('resolves GridCraft settings folders for Windows, macOS and Linux', () => {
  const home = path.join(path.sep, 'users', 'tester');
  assert.equal(
    resolveGridCraftSettingsDirectory({ platform: 'win32', env: { APPDATA: 'C:\\Users\\tester\\AppData\\Roaming' }, homeDir: home }),
    path.win32.join('C:\\Users\\tester\\AppData\\Roaming', 'GridCraft')
  );
  assert.equal(
    resolveGridCraftSettingsDirectory({ platform: 'darwin', env: {}, homeDir: home }),
    path.join(home, 'Library', 'Application Support', 'GridCraft')
  );
  assert.equal(
    resolveGridCraftSettingsDirectory({ platform: 'linux', env: { XDG_CONFIG_HOME: '/tmp/config' }, homeDir: home }),
    path.join('/tmp/config', 'gridcraft')
  );
  assert.equal(
    resolveGridCraftSettingsDirectory({ platform: 'linux', env: {}, homeDir: home }),
    path.join(home, '.config', 'gridcraft')
  );
});

test('connects only to loopback and performs GridCraft challenge authentication before a read', async t => {
  const { settingsDirectory, tokenPath } = await createSettingsDirectory();
  t.after(() => fs.rm(settingsDirectory, { recursive: true, force: true }));
  let received;
  const fake = await startFakeGridCraft(async (request, send) => {
    received = request;
    send({ id: request.id, ok: true, result: { cell: 'B2', value: '12', comment: { author: 'Conz', text: 'Check this figure.' } } });
  });
  t.after(fake.close);
  await writeConnection(settingsDirectory, fake.port, tokenPath);

  const bridge = createGridCraftBridge({ settingsDirectory, timeoutMs: 2000 });
  const cell = await bridge.getCell({ doc: 'workbook-1', sheet: 'Budget', cell: 'B2' });

  assert.equal(received.method, 'engine.execute');
  assert.deepEqual(received.params, {
    command: 'cell.get',
    params: { cell: 'B2', sheet: 'Budget' },
    doc: 'workbook-1'
  });
  assert.equal(cell.comment.text, 'Check this figure.');
});

test('lists open GridCraft workbooks through the authenticated control channel', async t => {
  const { settingsDirectory, tokenPath } = await createSettingsDirectory();
  t.after(() => fs.rm(settingsDirectory, { recursive: true, force: true }));
  const fake = await startFakeGridCraft(async (request, send) => {
    assert.equal(request.method, 'window.list');
    send({ id: request.id, ok: true, result: [{ window: 'window-1', doc: 'workbook-1', title: 'Budget.xlsx', active: true }] });
  });
  t.after(fake.close);
  await writeConnection(settingsDirectory, fake.port, tokenPath);

  const bridge = createGridCraftBridge({ settingsDirectory, timeoutMs: 2000 });
  const windows = await bridge.listWindows();
  assert.equal(windows[0].doc, 'workbook-1');
  assert.equal(windows[0].title, 'Budget.xlsx');
});

test('creates a GridCraft cell note through the documented engine command', async t => {
  const { settingsDirectory, tokenPath } = await createSettingsDirectory();
  t.after(() => fs.rm(settingsDirectory, { recursive: true, force: true }));
  let received;
  const fake = await startFakeGridCraft(async (request, send) => {
    received = request;
    send({ id: request.id, ok: true, result: null });
  });
  t.after(fake.close);
  await writeConnection(settingsDirectory, fake.port, tokenPath);

  const bridge = createGridCraftBridge({ settingsDirectory, timeoutMs: 2000 });
  await bridge.createCellNote({
    doc: 'workbook-1', sheet: 'Budget', cell: 'C7',
    text: 'Reviewed in Brightdesk Notes.', author: 'Brightdesk Notes'
  });

  assert.deepEqual(received.params, {
    command: 'review.newNote',
    params: {
      cell: 'C7',
      sheet: 'Budget',
      text: 'Reviewed in Brightdesk Notes.',
      author: 'Brightdesk Notes'
    },
    doc: 'workbook-1'
  });
});

test('creates a threaded GridCraft comment through the documented engine command', async t => {
  const { settingsDirectory, tokenPath } = await createSettingsDirectory();
  t.after(() => fs.rm(settingsDirectory, { recursive: true, force: true }));
  let received;
  const fake = await startFakeGridCraft(async (request, send) => {
    received = request;
    send({ id: request.id, ok: true, result: null });
  });
  t.after(fake.close);
  await writeConnection(settingsDirectory, fake.port, tokenPath);

  const bridge = createGridCraftBridge({ settingsDirectory, timeoutMs: 2000 });
  await bridge.createCellComment({
    doc: 'workbook-1', sheet: 'Budget', cell: 'D9',
    text: 'Can we review this calculation?', author: 'Brightdesk Notes'
  });

  assert.equal(received.params.command, 'review.newComment');
  assert.equal(received.params.params.cell, 'D9');
  assert.equal(received.params.params.sheet, 'Budget');
});

test('rejects invalid workbook ids, cell references and empty note text before connecting', async t => {
  const { settingsDirectory } = await createSettingsDirectory();
  t.after(() => fs.rm(settingsDirectory, { recursive: true, force: true }));
  const bridge = createGridCraftBridge({ settingsDirectory });
  await assert.rejects(() => bridge.getCell({ doc: '', cell: 'A1' }), /workbook/i);
  await assert.rejects(() => bridge.getCell({ doc: 'workbook-1', cell: 'A0' }), /cell/i);
  await assert.rejects(() => bridge.getCell({ doc: 'workbook-1', cell: 'XFE1' }), /cell/i);
  await assert.rejects(() => bridge.createCellNote({ doc: 'workbook-1', cell: 'A1', text: '  ' }), /text/i);
});

test('rejects a connection file whose token path escapes the GridCraft settings folder', async t => {
  const { settingsDirectory } = await createSettingsDirectory();
  t.after(() => fs.rm(settingsDirectory, { recursive: true, force: true }));
  await fs.writeFile(path.join(settingsDirectory, 'agent-connection.json'), JSON.stringify({
    version: 1, pid: process.pid, port: 7777,
    tokenFile: path.join(settingsDirectory, '..', 'outside-token'),
    app: '0.20.0'
  }));
  const bridge = createGridCraftBridge({ settingsDirectory });
  await assert.rejects(() => bridge.listWindows(), /token file|settings folder/i);
});

test('does not send the control token in the authentication request', async t => {
  const { settingsDirectory, tokenPath } = await createSettingsDirectory();
  t.after(() => fs.rm(settingsDirectory, { recursive: true, force: true }));
  const seen = [];
  const fake = await startFakeGridCraft(async (request, send) => {
    seen.push(JSON.stringify(request));
    send({ id: request.id, ok: true, result: [] });
  });
  t.after(fake.close);
  await writeConnection(settingsDirectory, fake.port, tokenPath);
  const bridge = createGridCraftBridge({ settingsDirectory, timeoutMs: 2000 });
  await bridge.listWindows();
  assert.ok(seen.every(line => !line.includes(TOKEN)));\n  assert.equal(fake.requests[0].method, 'auth.challenge');\n  assert.equal(fake.requests[1].method, 'auth');\n  assert.equal(fake.requests[1].params.token, undefined);\n  assert.match(fake.requests[1].params.proof, /^[0-9a-f]{64}$/i);\n  assert.ok(!JSON.stringify(fake.requests).includes(TOKEN));
});

test('rejects a GridCraft server that cannot prove it owns the connection token', async t => {
  const { settingsDirectory, tokenPath } = await createSettingsDirectory();
  t.after(() => fs.rm(settingsDirectory, { recursive: true, force: true }));
  const fake = net.createServer(socket => {
    const lines = readline.createInterface({ input: socket, crlfDelay: Infinity });
    lines.once('line', line => {
      const request = JSON.parse(line);
      lines.close();
      socket.end(JSON.stringify({
        id: request.id, ok: true,
        result: { serverNonce: 'b'.repeat(64), serverProof: '0'.repeat(64) }
      }) + '\n');
    });
  });
  await new Promise((resolve, reject) => {
    fake.once('error', reject);
    fake.listen(0, '127.0.0.1', resolve);
  });
  t.after(() => new Promise(resolve => fake.close(resolve)));
  await writeConnection(settingsDirectory, fake.address().port, tokenPath);

  const bridge = createGridCraftBridge({ settingsDirectory, timeoutMs: 2000 });
  await assert.rejects(() => bridge.listWindows(), /server.*prove|authentication/i);
});
