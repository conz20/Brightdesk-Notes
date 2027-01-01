'use strict';

// The desktop side of protected sections, reading words and sound recordings in Brightdesk Notes.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createReadingService } = require('./notes-reading-service');
const { createNotesBackups } = require('./notes-backups');
const { createDock } = require('./notes-dock');
const { createPrintouts, createPaperMaker, FILTERS } = require('./notes-printouts');
const { readMarkdownFolder } = require('./notes-markdown-folder');
const thesaurus = require('./thesaurus');
const { connectPageWindows } = require('./notes-page-windows');
const { openOfficeFile } = require('./file-service');

function connectNotesDesktop({ electron, isMain, vault, getStore, getWindow }) {
  const { app, BrowserWindow, dialog, ipcMain, utilityProcess, desktopCapturer, screen, systemPreferences } = electron;
  // On Linux the voices of the computer are only offered when they are asked for at the start.
  if (process.platform === 'linux') app.commandLine.appendSwitch('enable-speech-dispatcher');
  let copies = null;

  const reading = createReadingService({
    fork: (script, args) => utilityProcess.fork(script, args, { serviceName: 'Brightdesk reading' })
  });

  const handle = (channel, action) =>
    ipcMain.handle(channel, (event, ...values) => {
      if (!isMain(event)) throw new Error('Invalid sender.');
      return action(...values);
    });

  // One file that went missing must not stop the others from being locked.
  async function forEachFile(files, action) {
    let missed = 0;
    for (const file of Array.isArray(files) ? files : []) {
      try {
        await action(file);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        missed++;
      }
    }
    return { missed };
  }

  handle('notes:vault:protect', password => vault.protect(password));
  handle('notes:vault:unlock', (protection, password) => vault.unlock(protection, password));
  handle('notes:vault:change', (protection, password) => vault.changePassword(protection, password));
  handle('notes:vault:lock', protection => vault.lock(protection));
  handle('notes:vault:seal-files', (files, protection) => forEachFile(files, file => getStore().sealFile(file, protection)));
  handle('notes:vault:release-files', files => forEachFile(files, file => getStore().releaseFile(file)));
  handle('notes:read-picture', picture => reading.read(picture));
  handle('notes:read-equation', lines => reading.readEquation(lines));
  handle('notes:attachment:sound', metadata => getStore().readSound(metadata));

  handle('notes:attachment:copy', async metadata => getStore().importBytes(metadata.fileName, Buffer.from(await getStore().exportBase64(metadata), 'base64')));

  handle('notes:markdown-folder', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(getWindow(), { properties: ['openDirectory'] });
    return canceled || !filePaths[0] ? null : readMarkdownFolder(filePaths[0], { store: getStore() });
  });

  connectPageWindows({ electron, isMain, getWindow });
  handle('notes:focus', () => getWindow().focus());
  handle('notes:thesaurus', word => thesaurus.lookUp(word));

  handle('notes:attachment:pdf', metadata => getStore().readPdf(metadata));

  const printouts = createPrintouts({ getStore, openOfficeFile, toPdf: createPaperMaker(BrowserWindow) });
  handle('notes:printout:add', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(getWindow(), { title: 'File printout', properties: ['openFile'], filters: FILTERS });
    return canceled || !filePaths[0] ? null : printouts.add(filePaths[0]);
  });

  // The screen can only be asked about after the product has started.
  let dock = null;
  handle('notes:dock', on => (dock ||= createDock({ getWindow, screen }))(on === true));

  let backups = null;
  const backupsHere = () => (backups ||= createNotesBackups({ folder: path.join(app.getPath('userData'), 'notes-backups'), getStore }));
  handle('notes:backup:make', (project, daily) => (daily ? backupsHere().daily(project) : backupsHere().make(project)));
  handle('notes:backup:list', () => backupsHere().list());
  handle('notes:backup:open', async (id, project) => {
    // Read first: making the copy of now can push the oldest backup out, and that may be the one that was asked for.
    const notes = await backupsHere().open(id, () => backupsHere().make(project));
    return notes;
  });

  // Notes steps aside for a moment, takes one picture of each screen and comes back.
  handle('notes:capture-screens', async () => {
    if (process.platform === 'darwin' && systemPreferences.getMediaAccessStatus('screen') === 'denied') {
      throw new Error('Brightdesk is not allowed to see the screen. Allow it in System Settings under Privacy and Security, Screen Recording.');
    }
    const window = getWindow();
    const displays = screen.getAllDisplays();
    const side = pick => Math.max(...displays.map(display => Math.round(display.size[pick] * display.scaleFactor)));
    window.hide();
    try {
      await new Promise(resolve => setTimeout(resolve, 350));
      const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: side('width'), height: side('height') } });
      const screens = sources
        .filter(({ thumbnail }) => !thumbnail.isEmpty())
        .map(({ name, thumbnail }) => ({ name, dataBase64: thumbnail.toPNG().toString('base64') }));
      if (!screens.length) throw new Error('This computer did not give a picture of the screen.');
      return screens;
    } finally {
      window.show();
    }
  });

  // Saving happens in one step, so this one answer is waited for. It takes a few thousandths of a second.
  ipcMain.on('notes:vault:seal', (event, protection, text) => {
    try {
      if (!isMain(event) || typeof text !== 'string') throw new Error('Invalid sender.');
      event.returnValue = { protection: vault.seal(protection, text) };
    } catch (error) {
      event.returnValue = { error: error.message };
    }
  });

  function clearCopies() {
    if (copies) fs.rmSync(copies, { recursive: true, force: true });
    copies = null;
  }

  app.on('will-quit', () => {
    reading.stop();
    vault.lockAll();
    clearCopies();
  });

  return {
    // Another program cannot open a locked file, so it gets a copy that is removed when Notes closes.
    async pathToOpen(metadata) {
      const stored = await getStore().resolvePath(metadata);
      if (!vault.isSealed(await fs.promises.readFile(stored))) return stored;
      copies ||= fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-notes-'));
      const folder = path.join(copies, metadata.id);
      await fs.promises.mkdir(folder, { recursive: true, mode: 0o700 });
      const copy = path.join(folder, path.basename(metadata.fileName));
      await fs.promises.writeFile(copy, Buffer.from(await getStore().exportBase64(metadata), 'base64'), { mode: 0o600 });
      return copy;
    }
  };
}

module.exports = { connectNotesDesktop };
