'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { PROBLEMS, fileProblem, openWithReason } = require('../src/file-problem');
const { openOfficeFile } = require('../src/file-service');

const read = (...names) => fs.readFileSync(path.join(__dirname, '..', 'src', ...names), 'utf8');

test('a file that cannot be opened gives a plain reason, never the words of a zip or Excel reader', async t => {
  t.mock.method(console, 'error', () => {});
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-test-'));
  const reasonOf = async (name, words) => {
    const file = path.join(directory, name);
    if (words !== undefined) fs.writeFileSync(file, words);
    return openWithReason(openOfficeFile, file).then(() => null, error => error.message);
  };
  try {
    for (const name of ['a.xlsx', 'a.xlsm', 'a.docx', 'a.pptx', 'a.bdesk'])
      assert.equal(await reasonOf(name, 'not an Office file'), PROBLEMS.damaged, name);
    assert.equal(await reasonOf('a.xyz', 'hello'), PROBLEMS.kind);
    const cells = Array.from({ length: 600 }, () => Array(600).fill(''));
    assert.equal(await reasonOf('big.bdesk', JSON.stringify({ docs: { sheets: { title: 'Big', cells } } })), PROBLEMS.cells);
    assert.equal(await reasonOf('missing.xlsx'), PROBLEMS.other);
    const locked = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(600)]);
    assert.equal(await reasonOf('locked.xlsx', locked), PROBLEMS.locked);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
  assert.equal(fileProblem(new Error('This file is over the 50 MB import limit.')), PROBLEMS.size);
  assert.equal(fileProblem(new Error('The imported workbook exceeds the 256-worksheet limit.')), PROBLEMS.sheets);
  assert.equal(fileProblem(new TypeError("Cannot read properties of undefined (reading 'a')")), PROBLEMS.other);
});

test('every reason has words in every language, and the window asks for them', () => {
  for (const file of fs.readdirSync(path.join(__dirname, '..', 'src', 'window-words'))) {
    const words = JSON.parse(read('window-words', file));
    assert.deepEqual(['Could not open file: {name}', ...Object.values(PROBLEMS)].filter(text => !words[text]), [], file);
  }
  assert.ok(read('app.js').includes('`Could not open file: ${window.BrightdeskWindowWords.say(error.message)}`'));
});

test('the window gets only the reason of a failure, without the technical words around it', async () => {
  let bridge;
  const reasons = {
    'file:open': "Error invoking remote method 'file:open': Error: The file is damaged or incomplete.",
    'project:open': "Error invoking remote method 'project:open': TypeError: That failed.",
    'app:version': 'Plain words: kept.'
  };
  vm.runInNewContext(read('preload.js'), {
    process: { argv: [], platform: 'linux', env: {} },
    require: () => ({
      contextBridge: { exposeInMainWorld: (name, value) => { if (name === 'brightdesk') bridge = value; } },
      ipcRenderer: {
        invoke: async (channel, ...rest) => {
          if (reasons[channel]) throw new Error(reasons[channel]);
          return [channel, ...rest];
        }
      }
    })
  });
  await assert.rejects(bridge.openFile(), { message: 'The file is damaged or incomplete.' });
  await assert.rejects(bridge.loadProject(), { message: 'That failed.' });
  await assert.rejects(bridge.getVersion(), { message: 'Plain words: kept.' });
  assert.deepEqual([...(await bridge.checkForUpdates())], ['updates:check']);
});
