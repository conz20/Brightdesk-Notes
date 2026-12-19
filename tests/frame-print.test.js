const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const settings = require('../src/frame/print-settings');
const { createPrintService } = require('../src/frame/print-service');

const usual = { ...settings.DEFAULTS };

test('page numbers are read the way people write them', () => {
  assert.deepEqual(settings.readPages('', 4), [1, 2, 3, 4]);
  assert.deepEqual(settings.readPages('2', 4), [2]);
  assert.deepEqual(settings.readPages('1, 3-4', 4), [1, 3, 4]);
  assert.deepEqual(settings.readPages('3-', 5), [3, 4, 5]);
  assert.deepEqual(settings.readPages('4-2', 5), [2, 3, 4]);
  assert.deepEqual(settings.readPages('1,1,9', 3), [1]);
});

test('page numbers that make no sense are refused', () => {
  for (const words of ['two', '1;2', '0', '-', '9', '1-2-3']) assert.equal(settings.readPages(words, 4), null, words);
});

test('odd and even pages can be chosen', () => {
  assert.deepEqual(settings.choosePages({ range: 'all' }, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(settings.choosePages({ range: 'odd' }, 5), [1, 3, 5]);
  assert.deepEqual(settings.choosePages({ range: 'even' }, 5), [2, 4]);
  assert.deepEqual(settings.choosePages({ range: 'current', current: 3 }, 5), [3]);
  assert.deepEqual(settings.choosePages({ range: 'custom', pages: '2-3' }, 5), [2, 3]);
});

test('several pages share a sheet of paper', () => {
  assert.deepEqual(settings.makeSheets([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(settings.makeSheets([], 2), []);
});

test('choices from the window are checked before they reach the printer', () => {
  assert.equal(settings.readChoices(usual).paper, 'A4');
  for (const wrong of [
    { paper: 'Wallpaper' },
    { copies: 0 },
    { copies: 1000 },
    { copies: 1.5 },
    { margins: 'huge' },
    { sides: 'three' },
    { perSheet: 5 },
    { printer: 7 },
    { landscape: 'yes' }
  ])
    assert.throws(() => settings.readChoices({ ...usual, ...wrong }), /print/i, JSON.stringify(wrong));
});

test('a PDF is made with the same paper, direction and margins as the preview', () => {
  const options = settings.pdfOptions({ ...usual, paper: 'Letter', landscape: true, margins: 'narrow' }, [1, 2, 4]);
  assert.equal(options.pageSize, 'Letter');
  assert.equal(options.landscape, true);
  assert.equal(options.margins.left, 0.5);
  assert.equal(options.pageRanges, '1-2,4');
  assert.equal('pageRanges' in settings.pdfOptions(usual), false);
});

test('one print job carries every choice', () => {
  const choices = {
    ...usual,
    printer: 'Office',
    copies: 3,
    sides: 'long',
    collate: true,
    colour: false,
    perSheet: 2,
    margins: 'normal'
  };
  const [job, ...more] = settings.printJobs(choices, [1, 2, 3, 6], 6, 'win32');
  assert.equal(more.length, 0);
  assert.equal(job.silent, true);
  assert.equal(job.deviceName, 'Office');
  assert.equal(job.copies, 3);
  assert.equal(job.duplexMode, 'longEdge');
  assert.equal(job.color, false);
  assert.equal(job.collate, true);
  assert.equal(job.pagesPerSheet, 2);
  assert.equal(job.margins.top, 96);
  // The printer counts pages from nought.
  assert.deepEqual(job.pageRanges, [
    { from: 0, to: 2 },
    { from: 5, to: 5 }
  ]);
});

test('a Mac prints one range at a time, so separate ranges become separate jobs', () => {
  const jobs = settings.printJobs({ ...usual, printer: 'Office' }, [1, 3, 5], 5, 'darwin');
  assert.deepEqual(
    jobs.map(job => job.pageRanges),
    [[{ from: 0, to: 0 }], [{ from: 2, to: 2 }], [{ from: 4, to: 4 }]]
  );
});

test('printing every page leaves the range out', () => {
  assert.equal('pageRanges' in settings.printJobs({ ...usual, printer: 'Office' }, [1, 2], 2, 'linux')[0], false);
});

function fakeWindow({ printers = [], answer = [true] } = {}) {
  const calls = { print: [], pdf: [] };
  return {
    calls,
    webContents: {
      getPrintersAsync: async () => printers,
      printToPDF: async options => {
        calls.pdf.push(options);
        return Buffer.from('%PDF-1.7');
      },
      print: (options, done) => {
        calls.print.push(options);
        done(...answer);
      }
    }
  };
}

const serviceFor = (window, extra = {}) => {
  const handlers = {};
  createPrintService({
    handle: (channel, action) => {
      handlers[channel] = action;
    },
    getWindow: () => window,
    platform: 'linux',
    ...extra
  });
  return handlers;
};

test('the list of printers holds only what the window needs', async () => {
  const handlers = serviceFor(
    fakeWindow({
      printers: [
        {
          name: 'HP_1',
          displayName: 'HP upstairs',
          description: '',
          options: { 'printer-is-default': 'true', secret: 'x' }
        }
      ]
    })
  );
  assert.deepEqual(await handlers['print:printers'](), [{ name: 'HP_1', displayName: 'HP upstairs' }]);
});

test('a problem from the printer is passed on, and a cancelled job is not called a problem', async () => {
  const choices = { ...usual, printer: 'HP_1' };
  const broken = serviceFor(fakeWindow({ answer: [false, 'Invalid printer settings'] }));
  assert.deepEqual(await broken['print:send'](choices, [1], 1), {
    printed: false,
    cancelled: false,
    reason: 'Invalid printer settings'
  });
  const stopped = serviceFor(fakeWindow({ answer: [false, 'Print job canceled'] }));
  assert.equal((await stopped['print:send'](choices, [1], 1)).cancelled, true);
});

test('printing needs a printer and at least one page', async () => {
  const handlers = serviceFor(fakeWindow());
  await assert.rejects(() => handlers['print:send'](usual, [1], 1), /printer/i);
  await assert.rejects(() => handlers['print:send']({ ...usual, printer: 'HP_1' }, [], 1), /page/i);
  await assert.rejects(() => handlers['print:send']({ ...usual, printer: 'HP_1' }, [2], 1), /page/i);
});

test('saving as a PDF writes the chosen pages and remembers the file for email', async () => {
  const window = fakeWindow();
  const written = [];
  let remembered = null;
  const handlers = serviceFor(window, {
    showSaveDialog: async () => ({
      canceled: false,
      filePath: '/somewhere/Plan'
    }),
    writeFile: async (file, data) => written.push([file, data.length]),
    rememberPdf: file => {
      remembered = file;
    }
  });
  assert.deepEqual(await handlers['print:save-pdf'](usual, [2], 3, 'Plan'), {
    canceled: false
  });
  assert.deepEqual(written, [['/somewhere/Plan.pdf', 8]]);
  assert.equal(remembered, '/somewhere/Plan.pdf');
  assert.equal(window.calls.pdf[0].pageRanges, '2');
});

test('the preview tool is the checked copy that its notes describe', () => {
  const folder = path.join(__dirname, '..', 'src', 'frame', 'pdfjs');
  const notes = JSON.parse(fs.readFileSync(path.join(folder, 'UPSTREAM.json'), 'utf8'));
  assert.equal(notes.licence, 'Apache-2.0');
  const { createHash } = require('node:crypto');
  for (const [file, digest] of Object.entries(notes.files)) {
    assert.equal(
      createHash('sha512')
        .update(fs.readFileSync(path.join(folder, file)))
        .digest('base64')
        .slice(0, 40),
      digest,
      file
    );
  }
  assert.ok(fs.existsSync(path.join(folder, 'LICENSE')));
});

test('every picture the File area names exists', () => {
  const folder = path.join(__dirname, '..', 'src');
  const area = fs.readFileSync(path.join(folder, 'frame', 'file-area.js'), 'utf8');
  const known = new Set([...area.slice(area.indexOf('const PATHS'), area.indexOf('const STYLES')).matchAll(/^ {4}(\w+): '/gm)].map(match => match[1]));
  assert.ok(known.size > 20);
  const files = [
    area,
    ...fs
      .readdirSync(folder)
      .filter(name => /(-window|-print-layouts|-file)\.js$/.test(name))
      .map(name => fs.readFileSync(path.join(folder, name), 'utf8'))
  ];
  const asked = files.flatMap(text => [...text.matchAll(/drawing: '(\w+)'/g)].map(match => match[1]));
  assert.deepEqual(
    asked.filter(name => !known.has(name)),
    []
  );
});
