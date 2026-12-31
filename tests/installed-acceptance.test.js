'use strict';

// The installed acceptance check (scripts/verify-installed-acceptance.js) is only as good as its stand-in internet.
// These checks prove the stand-in keeps what each request carried and that customer words are found in it.

const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');

const { standInInternet } = require('../scripts/verify-offline-work.js');
const { findWords, dictationReport } = require('../scripts/verify-installed-acceptance.js');

function send(port, ...parts) {
  return new Promise(resolve => {
    const socket = net.connect(port, '127.0.0.1', async () => {
      for (const part of parts) {
        socket.write(part);
        await new Promise(done => setTimeout(done, 100));
      }
    });
    socket.on('data', () => {});
    socket.on('error', () => {});
    socket.on('close', resolve);
    setTimeout(() => socket.destroy(), 1500);
  });
}

test('customer words in an address, a header or the start of a secure connection are found', async () => {
  const internet = await standInInternet();
  try {
    const marker = 'BDNtestmarker';
    await send(internet.port, `GET http://example.invalid/search?q=${encodeURIComponent(`Body ${marker} alpha`)} HTTP/1.1\r\nHost: example.invalid\r\n\r\n`);
    await send(internet.port, `POST http://example.invalid/ HTTP/1.1\r\nX-Note: ${marker}\r\n\r\n`);
    internet.connected = true;
    // A secure connection begins with a greeting that names the server; a leaking product could hide words there.
    await send(internet.port, 'CONNECT telemetry.invalid:443 HTTP/1.1\r\n\r\n', Buffer.concat([Buffer.from([0x16, 0x03, 0x01]), Buffer.from(`${marker}.telemetry.invalid`)]));
    await send(internet.port, 'CONNECT github.com:443 HTTP/1.1\r\n\r\n', Buffer.from([0x16, 0x03, 0x01, 0x00, 0x05]));

    assert.deepEqual(internet.asked, ['http://example.invalid/search?q=Body%20BDNtestmarker%20alpha', 'http://example.invalid/', 'telemetry.invalid:443', 'github.com:443']);
    const found = findWords(internet.carried, [marker, `Body ${marker} alpha`]);
    assert.deepEqual(
      [...new Set(found.map(item => item.target))],
      ['http://example.invalid/search?q=Body%20BDNtestmarker%20alpha', 'http://example.invalid/', 'telemetry.invalid:443']
    );
    assert.equal(found.some(item => item.target === 'github.com:443'), false);
  } finally {
    internet.close();
  }
});

test('a request without customer words passes', () => {
  assert.deepEqual(findWords([{ target: 'github.com:443', bytes: Buffer.from('CONNECT github.com:443 HTTP/1.1\r\n\r\n') }], ['BDNtestmarker', '/tmp/brightdesk-accept-BDNtestmarker']), []);
});

test('the dictation report does not claim words were recognised from synthetic sound', () => {
  for (const nothing of ['', '   ', undefined, null]) {
    const report = dictationReport(nothing);
    assert.match(report, /produced no words from synthetic sound/);
    assert.doesNotMatch(report, /into words|the words ""/);
    assert.match(report, /speech recognition itself was not verified/);
  }
  const report = dictationReport(' you ');
  assert.match(report, /produced the words "you" from synthetic sound/);
  assert.match(report, /speech recognition itself was not verified/);
});
// The check answers the system's Save window inside the program's main process. The helpers are sent there as
// text, so they must work on their own in a fresh context; what they make is compared as plain values.
const vm = require("node:vm");
const {
  answerSaveWindows,
  restoreSaveWindows,
} = require("../scripts/verify-installed-acceptance.js");

const plain = (value) => JSON.parse(JSON.stringify(value));
function freshMainWithSaveWindow() {
  const calls = [];
  const own = async (...given) => {
    calls.push(given);
    return { canceled: true, filePath: undefined };
  };
  const electron = { dialog: { showSaveDialog: own } };
  const context = vm.createContext({});
  const run = (helper, value) =>
    vm.runInContext(`(${helper})`, context)(electron, value);
  return {
    electron,
    own,
    calls,
    run,
    asked: () =>
      plain(vm.runInContext("globalThis.brightdeskTestSave.asked", context)),
  };
}

test("the Save window is answered with the chosen file, and what Notes asked for is noted", async () => {
  const main = freshMainWithSaveWindow();
  assert.equal(main.run(answerSaveWindows, { save: ["/work/Page.md"] }), true);
  const answer = await main.electron.dialog.showSaveDialog(
    { id: 1 },
    {
      defaultPath: "Imported page",
      filters: [
        { name: "Markdown", extensions: ["md"] },
        { name: "Text", extensions: ["txt"] },
      ],
    },
  );
  assert.deepEqual(plain(answer), {
    canceled: false,
    filePath: "/work/Page.md",
  });
  assert.deepEqual(main.asked(), [
    {
      suggested: "Imported page",
      extensions: ["md", "txt"],
      answered: "/work/Page.md",
    },
  ]);
  assert.equal(main.calls.length, 0, "the real Save window never opened");
});

test("a Save window nobody expected is cancelled, also when it is asked for without a parent window", async () => {
  const main = freshMainWithSaveWindow();
  main.run(answerSaveWindows, { save: ["/work/first.md"] });
  await main.electron.dialog.showSaveDialog({ defaultPath: "First" });
  const second = await main.electron.dialog.showSaveDialog({
    defaultPath: "Second",
  });
  assert.equal(plain(second).canceled, true);
  assert.deepEqual(
    main.asked().map((item) => [item.suggested, item.answered]),
    [
      ["First", "/work/first.md"],
      ["Second", null],
    ],
  );
});

test("the program's own Save window comes back afterwards, and putting it back without answering changes nothing", () => {
  const main = freshMainWithSaveWindow();
  assert.equal(main.run(restoreSaveWindows), false);
  assert.equal(main.electron.dialog.showSaveDialog, main.own);
  main.run(answerSaveWindows, { save: [] });
  main.run(answerSaveWindows, { save: [] });
  assert.notEqual(main.electron.dialog.showSaveDialog, main.own);
  assert.equal(main.run(restoreSaveWindows), true);
  assert.equal(
    main.electron.dialog.showSaveDialog,
    main.own,
    "answering twice still restores the real one",
  );
});

test("the installed check writes the export file and no longer lists it as not run", () => {
  const check = require("node:fs").readFileSync(
    require("node:path").join(
      __dirname,
      "..",
      "scripts",
      "verify-installed-acceptance.js",
    ),
    "utf8",
  );
  assert.match(check, /cases\.check\('OF-004 export file'/);
  assert.match(check, /--inspect=127\.0\.0\.1:\$\{mainPort\}/);
  assert.doesNotMatch(check, /id: 'OF-004 export file'/);
});
