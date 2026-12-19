'use strict';

// The desktop side of the Print page: the printers of this computer, the preview, printing and saving a PDF.
const fs = require('node:fs/promises');
const { readChoices, isPageList, pdfOptions, printJobs } = require('./print-settings');

function createPrintService({ handle, getWindow, showSaveDialog, rememberPdf = () => {}, writeFile = fs.writeFile, platform = process.platform }) {
  const contents = () => getWindow().webContents;
  const check = (choices, pages, count) => {
    if (!isPageList(pages, count)) throw new Error('Choose at least one page that is in the document.');
    return readChoices(choices);
  };

  handle('print:printers', async () =>
    (await contents().getPrintersAsync()).map(({ name, displayName }) => ({
      name,
      displayName: displayName || name
    }))
  );

  handle('print:preview', choices => contents().printToPDF(pdfOptions(readChoices(choices))));

  const send = options =>
    new Promise(resolve => {
      contents().print(options, (printed, reason) =>
        resolve({
          printed,
          cancelled: !printed && /cancel/i.test(reason || ''),
          reason: printed ? '' : reason || ''
        })
      );
    });

  handle('print:send', async (choices, pages, count) => {
    const sound = check(choices, pages, count);
    if (!sound.printer) throw new Error('Choose a printer first.');
    for (const job of printJobs(sound, pages, count, platform)) {
      const answer = await send(job);
      if (!answer.printed) return answer;
    }
    return { printed: true, cancelled: false, reason: '' };
  });

  // The print window of the computer itself, for choices that only the printer's own software offers.
  handle('print:system', choices => {
    const [{ deviceName, ...job }] = printJobs(readChoices(choices), [1], 1, platform);
    return send({ ...job, ...(deviceName ? { deviceName } : {}), silent: false });
  });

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
