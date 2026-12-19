'use strict';

// The desktop side of protected sections, reading words and sound recordings in Brightdesk Notes.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createReadingService } = require('./notes-reading-service');

function connectNotesDesktop({ electron, isMain, vault, getStore }) {
  const { app, ipcMain, utilityProcess } = electron;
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
  handle('notes:attachment:sound', metadata => getStore().readSound(metadata));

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
