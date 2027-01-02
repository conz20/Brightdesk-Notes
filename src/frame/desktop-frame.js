'use strict';

// The desktop side of the shared Brightdesk window: its title bar, the question before closing, email and dictation.
const path = require('node:path');
const { guardUnsavedClose } = require('./unsaved-close-guard');
const { recoverStoppedWindow, readWords } = require('./window-recovery');
const { createWorkMemory } = require('./missing-work-message');
const { tellDamagedWork } = require('./damaged-work-message');
const { buildEmailLink } = require('./email-link');
const { createPrintService } = require('../vendor/brightdesk-printing/desktop/print-service');
const { createSpeechService } = require('./speech-service');
const { registerBackupDictation } = require('@brightdesk/voice/electron/dictation-backup');
const { canGrantSpeechMediaPermission, canCheckSpeechMediaPermission } = require('./speech-permissions');

const HEIGHT = 40;
const DARK = { color: '#1f1f22', symbolColor: '#f1f1f4' };

function createDesktopFrame({ electron, productName, accent }) {
  const { app, dialog, ipcMain, shell, systemPreferences, utilityProcess } = electron;
  const light = { color: accent, symbolColor: '#ffffff' };
  let window = null;
  let guard = null;
  let closeReady = null;
  let quitting = false;
  let unsavedChanges = false;
  let windowLanguage = 'en-AU';
  let microphoneUntil = 0;
  let cameraUntil = 0;
  let lastPdfPath = null;

  const speech = createSpeechService({
    fork: (script, args) =>
      utilityProcess.fork(script, args, {
        serviceName: 'Brightdesk dictation'
      }),
    folders: [path.join(process.resourcesPath, 'speech-model'), path.join(__dirname, '..', '..', 'release', 'speech-model')]
  });

  // Brightdesk Voice, the backup when the speech service above cannot start. Its host and
  // dictation pack are in resources/native-host; a copy without them registers nothing.
  const backup = registerBackupDictation({
    ipcMain,
    resourcesPath: process.resourcesPath || path.join(__dirname, '..', '..'),
    isTrustedSender: event => Boolean(window) && event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame
  });

  app.on('before-quit', () => {
    quitting = true;
    void backup.dispose();
  });

  const handle = (channel, action) =>
    ipcMain.handle(channel, (event, ...values) => {
      if (!window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) throw new Error('Invalid sender.');
      return action(...values);
    });

  handle('window:unsaved', (unsaved, failed) => {
    unsavedChanges = unsaved === true;
    guard.setUnsaved(unsavedChanges, failed);
  });
  handle('window:language', code => {
    windowLanguage = code;
  });
  handle('work:damaged', (texts, language) =>
    tellDamagedWork({
      texts,
      productName,
      showMessageBox: options => dialog.showMessageBox(window, options),
      showSaveDialog: options => dialog.showSaveDialog(window, options),
      words: readWords(path.join(__dirname, '..', 'window-words'), language)
    })
  );
  let workMemory = null;
  const savedWork = () =>
    (workMemory ??= createWorkMemory({
      folder: app.getPath('userData'),
      productName,
      showMessageBox: options => dialog.showMessageBox(window, options),
      words: code => readWords(path.join(__dirname, '..', 'window-words'), code),
      reload: () => window?.webContents.reload(),
      restart: () => {
        // An AppImage has to be started from its own file, not from the folder it is opened in.
        app.relaunch(process.env.APPIMAGE ? { execPath: process.env.APPIMAGE } : {});
        app.exit(0);
      },
      close: () => window?.close()
    }));
  handle('work:found', language => savedWork().found(language));
  handle('work:missing', () => savedWork().missing());
  ipcMain.on('work:expected', event => {
    event.returnValue = Boolean(window) && event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame && savedWork().expected();
  });
  handle('window:close-ready', ready => closeReady?.(ready === true));
  handle('window:title-bar-dark', dark => {
    if (process.platform !== 'darwin')
      window.setTitleBarOverlay({
        ...(dark === true ? DARK : light),
        height: HEIGHT
      });
  });
  handle('window:clipboard', command => {
    if (!['cut', 'copy', 'paste'].includes(command)) throw new Error('Unknown clipboard command.');
    window.webContents[command]();
  });
  // Opens the person's own mail program with a new message. Nothing is sent from here.
  handle('email:compose', async message => {
    const { link, shortened } = buildEmailLink({
      subject: message?.subject,
      body: message?.body
    });
    if (message?.showPdf === true && lastPdfPath) shell.showItemInFolder(lastPdfPath);
    await shell.openExternal(link);
    return { shortened };
  });
  createPrintService({
    shell,
    handle,
    getWindow: () => window,
    showSaveDialog: options => dialog.showSaveDialog(window, options),
    rememberPdf: filePath => {
      lastPdfPath = filePath;
    }
  });
  handle('speech:start', language => speech.start(language));
  handle('speech:recognise', samples => speech.recognise(samples));
  handle('speech:stop', () => speech.stop());
  handle('speech:backup-available', () => backup.available);
  handle('speech:arm-microphone', async () => {
    if (process.platform === 'darwin') await systemPreferences.askForMediaAccess('microphone');
    microphoneUntil = Date.now() + 10_000;
  });
  handle('camera:arm', async () => {
    if (process.platform === 'darwin') await systemPreferences.askForMediaAccess('camera');
    cameraUntil = Date.now() + 10_000;
  });
  handle('speech:disarm-microphone', () => {
    microphoneUntil = 0;
    cameraUntil = 0;
  });

  // The microphone stays blocked except for a few seconds after the person presses Dictate.
  function guardMicrophone() {
    const facts = (webContents, permission, details) => ({
      webContentsIsMain: webContents === window?.webContents,
      permission,
      armed: Date.now() < microphoneUntil,
      cameraArmed: Date.now() < cameraUntil,
      isMainFrame: details?.isMainFrame === true,
      requestingUrl: details?.requestingUrl,
      expectedUrl: window && !window.isDestroyed() ? window.webContents.getURL() : '',
      mediaType: details?.mediaType,
      mediaTypes: details?.mediaTypes
    });
    const { session } = window.webContents;
    session.setPermissionCheckHandler((webContents, permission, _origin, details) => canCheckSpeechMediaPermission(facts(webContents, permission, details)));
    session.setPermissionRequestHandler((webContents, permission, answer, details) =>
      answer(canGrantSpeechMediaPermission(facts(webContents, permission, details)))
    );
  }

  function finish(choice) {
    return new Promise(resolve => {
      const giveUp = setTimeout(() => resolve(false), 10000);
      closeReady = ready => {
        clearTimeout(giveUp);
        closeReady = null;
        resolve(ready);
      };
      window.webContents.send('window:finish-close', choice);
    });
  }

  return {
    options:
      process.platform === 'darwin'
        ? {
            titleBarStyle: 'hidden',
            titleBarOverlay: { height: HEIGHT },
            trafficLightPosition: { x: 14, y: 13 }
          }
        : {
            titleBarStyle: 'hidden',
            titleBarOverlay: { ...light, height: HEIGHT }
          },
    attach(opened) {
      window = opened;
      const ownerId = opened.webContents.id;
      guard = guardUnsavedClose({
        window,
        productName,
        showMessageBox: options => dialog.showMessageBox(window, options),
        finish,
        words: () => readWords(path.join(__dirname, '..', 'window-words'), windowLanguage),
        onCancelled: () => {
          quitting = false;
        },
        onFinished: () => {
          if (quitting) app.quit();
        }
      });
      recoverStoppedWindow({
        window,
        productName,
        showMessageBox: options => dialog.showMessageBox(window, options),
        hadUnsavedChanges: () => unsavedChanges,
        words: () => readWords(path.join(__dirname, '..', 'window-words'), windowLanguage)
      });
      window.webContents.on('render-process-gone', () => {
        unsavedChanges = false;
        guard.setUnsaved(false);
      });
      window.on('closed', () => {
        microphoneUntil = 0;
        cameraUntil = 0;
        speech.stop();
        void backup.ownerDestroyed(ownerId);
        window = null;
      });
      guardMicrophone();
    },
    rememberPdf(filePath) {
      lastPdfPath = filePath;
    }
  };
}

module.exports = { createDesktopFrame };
