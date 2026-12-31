'use strict';

// The desktop side of the Print page: the printers of this computer, the preview, printing and saving a PDF.
const { writeFileSafely } = require('./safe-save');
const { readChoices, isPageList, pdfOptions, printJob } = require('./print-settings');
const { printPaper } = require('./print-paper');

const askStates = async options => (await import('../src/printer-states.mjs')).readPrinterStates(options);
const askAbilities = async (contents, name, options) => (await import('../src/printer-capabilities.mjs')).queryPrinterCapabilities(contents, name, options);
const showPrinterSettings = async options => (await import('../src/printer-settings.mjs')).openPrinterSettings(options);

// Linux gives the plain queue name, such as Office_Laser. The name people gave the printer is beside it.
function friendlyName(name, displayName, options) {
  if (displayName && displayName !== name) return displayName;
  const given = options?.['printer-info'];
  const clean =
    typeof given === 'string'
      ? given
          .replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ')
          .trim()
          .slice(0, 200)
      : '';
  return clean || name;
}

function createPrintService({
  handle,
  getWindow,
  showSaveDialog,
  shell,
  rememberPdf = () => {},
  writeFile = writeFileSafely,
  platform = process.platform,
  readStates = askStates,
  readAbilities = askAbilities,
  openSettings = showPrinterSettings,
  sendPaper = printPaper
}) {
  const contents = () => getWindow().webContents;
  const check = (choices, pages, count) => {
    if (!isPageList(pages, count)) throw new Error('Choose at least one page that is in the document.');
    return readChoices(choices);
  };
  let states = null;

  handle('print:printers', async () => {
    const [found, now] = await Promise.all([contents().getPrintersAsync(), readStates({ platform })]);
    states = now;
    return found.map(({ name, displayName, options }) => ({
      name,
      displayName: friendlyName(name, displayName, options),
      isDefault: name === now.defaultName,
      state: now.printers.get(name)?.state ?? null
    }));
  });

  // What one printer can do. Null means that the computer does not know, so the choice stays available.
  handle('print:abilities', async name => {
    if (typeof name !== 'string' || !name || name.length > 500) throw new Error('Choose a printer first.');
    if (!(await contents().getPrintersAsync()).some(printer => printer.name === name)) throw new Error('This printer is no longer on this computer.');
    if (platform === 'win32') {
      const { colour = null, twoSided = null } = (states ?? (await readStates({ platform }))).printers.get(name) ?? {};
      return { colour, twoSided };
    }
    const { capabilities } = await readAbilities(contents(), name, {
      platform
    });
    return {
      colour: capabilities.color,
      twoSided: capabilities.duplex.supported
    };
  });

  // The printer settings of the computer itself, where a printer is added. Only opened when the person asks.
  handle('print:add-printer', async () => {
    await openSettings({ platform, shell });
  });

  handle('print:preview', choices => contents().printToPDF(pdfOptions(readChoices(choices))));

  // The paper of the preview goes to the printer, so what is printed is what was shown.
  async function send(choices, pages, more) {
    const pdf = await contents().printToPDF(pdfOptions(choices, pages));
    const { printed, reason } = await sendPaper(pdf, pages.length, { ...printJob(choices), ...more });
    return { printed, cancelled: !printed && /cancel/i.test(reason), reason: printed ? '' : reason };
  }

  handle('print:send', async (choices, pages, count) => {
    const sound = check(choices, pages, count);
    if (!sound.printer) throw new Error('Choose a printer first.');
    // A printer can disappear while the page is open. Never let the job go to another one.
    if (!(await contents().getPrintersAsync()).some(printer => printer.name === sound.printer))
      return { printed: false, cancelled: false, reason: 'This printer is no longer on this computer.' };
    // The system says "printed" for a job that a refusing printer throws away, so the printer is asked first.
    states = await readStates({ platform });
    const state = states.printers.get(sound.printer)?.state;
    if (state === 'refusing') return { printed: false, cancelled: false, reason: 'This printer is not taking jobs at the moment.' };
    const answer = await send(sound, pages, { silent: true });
    return answer.printed && ['paused', 'offline'].includes(state) ? { ...answer, waiting: state } : answer;
  });

  // The print window of the computer itself, for choices that only the printer's own software offers.
  handle('print:system', (choices, pages, count) => send(check(choices, pages, count), pages, { silent: false }));

  handle('print:save-pdf', async (choices, pages, count, title) => {
    const sound = check(choices, pages, count);
    const name = String(title || '')
      .replace(/[<>:"/\\|?*\p{Cc}]+/gu, ' ')
      .trim()
      .slice(0, 120);
    const { canceled, filePath } = await showSaveDialog({
      defaultPath: `${name || 'Brightdesk'}.pdf`,
      filters: [{ name: 'PDF document', extensions: ['pdf'] }]
    });
    if (canceled || !filePath) return { canceled: true };
    const file = /\.pdf$/i.test(filePath) ? filePath : `${filePath}.pdf`;
    await writeFile(file, await contents().printToPDF(pdfOptions(sound, pages)));
    rememberPdf(file);
    return { canceled: false };
  });
}

module.exports = { createPrintService };
