'use strict';
/**
 * Fonts for a Brightdesk desktop product, added with one line near the top of
 * its main process file, before the app is ready:
 *
 *   require('./vendor/brightdesk-type-preview/electron/fonts.cjs').installFonts(electron);
 *
 * Every font then works by name in every window of the product, on screen, in
 * print and in PDF files. Nothing is loaded until it is used. Online fonts load
 * from their official source, are checked, and are not kept unless downloaded.
 */
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createFontStyles, systemFontCollection } = require('./font-styles.mjs');
const { createPreviewHost, registerPreviewIpc } = require('../src/host.mjs');

const SCHEME = 'brightdesk-font';
const PRELOAD = path.join(__dirname, 'fonts-preload.cjs');
const READ_INSTALLED = `queryLocalFonts().then(fonts => fonts.map(({ family, fullName, style }) => ({ family, fullName, style })))`;

/**
 * Chromium can list the fonts on this computer. It is asked in a hidden page
 * with its own session, so the product's own permissions stay as strict as before.
 */
async function readInstalledFonts({ BrowserWindow, session }) {
  const reader = session.fromPartition('brightdesk-font-reader');
  if (!reader.protocol.isProtocolHandled(SCHEME)) {
    reader.protocol.handle(SCHEME, () => new Response('<!doctype html><title>Fonts</title>', { headers: { 'content-type': 'text/html' } }));
  }
  reader.setPermissionCheckHandler((_contents, permission) => permission === 'local-fonts');
  reader.setPermissionRequestHandler((_contents, permission, answer) => answer(permission === 'local-fonts'));
  const window = new BrowserWindow({ show: false, skipTaskbar: true, webPreferences: { session: reader, sandbox: true, contextIsolation: true, nodeIntegration: false } });
  let timer;
  try {
    await window.loadURL(`${SCHEME}://reader/`);
    const fonts = await Promise.race([
      window.webContents.executeJavaScript(READ_INSTALLED, true),
      new Promise((_resolve, reject) => { timer = setTimeout(() => reject(new Error('Reading the installed fonts took too long.')), 15_000); })
    ]);
    return systemFontCollection(fonts, process.platform);
  } finally {
    clearTimeout(timer);
    window.destroy();
  }
}

function installFonts(electron, {
  appRoot = path.resolve(__dirname, '..', '..', '..'),
  fontsRoot = path.resolve(__dirname, '..', '..', 'brightdesk-fonts'),
  libraryOptions = {}
} = {}) {
  const { app, ipcMain, protocol, session, shell, webContents } = electron;
  protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

  const { createFontLibrary, defaultStoreDir } = require(path.join(fontsRoot, 'src', 'index.mjs'));
  const library = createFontLibrary({ storeDir: defaultStoreDir(), ...libraryOptions });
  const ownPages = pathToFileURL(appRoot + path.sep).href;
  const isOwnPage = url => url.startsWith(ownPages);
  const warn = error => console.warn('Brightdesk fonts:', error.message);
  const host = createPreviewHost({ library, discover: () => readInstalledFonts(electron), openExternal: url => shell.openExternal(url), onWarning: warn });

  // Windows hold the key of the font rules they were given, so a later download can replace them.
  const styled = new Map();
  let styles;
  const currentStyles = () => (styles ??= library.snapshot().then(snapshot => createFontStyles(snapshot, SCHEME)));

  async function applyStyles(contents) {
    try {
      const css = await currentStyles();
      if (contents.isDestroyed() || !isOwnPage(contents.getURL())) return;
      const previous = styled.get(contents.id);
      styled.set(contents.id, await contents.insertCSS(css));
      if (previous) await contents.removeInsertedCSS(previous);
    } catch (error) { if (!contents.isDestroyed()) warn(error); }
  }

  async function fontsChanged() {
    styles = undefined;
    await Promise.all([...styled.keys()].map(id => webContents.fromId(id)).filter(Boolean).map(applyStyles));
  }

  // A font is ready for the document before the caller hears that it has arrived.
  for (const operation of ['download', 'remove']) {
    const run = host[operation];
    host[operation] = async (...args) => {
      const result = await run(...args);
      await fontsChanged();
      return result;
    };
  }

  // A page never asks again for a font that failed, so give it fresh rules.
  let missed = false;
  host.retryOnline = async () => {
    if (!missed) return;
    missed = false;
    await fontsChanged();
  };

  app.on('web-contents-created', (_event, contents) => {
    const { id } = contents;
    contents.on('dom-ready', () => {
      styled.delete(id); // A new page starts without the old page's rules.
      if (isOwnPage(contents.getURL())) applyStyles(contents);
    });
    contents.on('destroyed', () => styled.delete(id));
  });

  registerPreviewIpc({
    ipcMain, host,
    isTrustedSender: event => event.senderFrame === event.sender.mainFrame && isOwnPage(event.senderFrame.url)
  });

  app.whenReady().then(() => {
    session.defaultSession.registerPreloadScript({ type: 'frame', filePath: PRELOAD });
    protocol.handle(SCHEME, async request => {
      try {
        const [id, faceId] = new URL(request.url).pathname.slice(1).split('/').map(decodeURIComponent);
        const bytes = await library.useFace(id, faceId);
        return new Response(bytes, { headers: { 'content-type': 'application/octet-stream', 'access-control-allow-origin': '*', 'cache-control': 'no-cache' } });
      } catch (error) {
        missed = true;
        warn(error);
        return new Response(null, { status: 404 });
      }
    });
  });

  return { library, host };
}

module.exports = { installFonts };
