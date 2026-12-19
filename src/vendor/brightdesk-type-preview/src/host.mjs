/**
 * The trusted half of the preview. It runs in the application's main process,
 * next to Brightdesk-Fonts and the operating-system collector. The interface
 * only ever reaches these named operations, never a file path or an address.
 */
const CHANNEL = 'brightdesk-fonts';
const OPERATIONS = ['getLibrary', 'loadFace', 'download', 'remove', 'install', 'uninstall', 'refreshCatalogue', 'openPublisherPage', 'getLicense', 'retryOnline'];
const PUBLISHER_HOSTS = new Set(['www.microsoft.com', 'learn.microsoft.com']);

/**
 * @param library        createFontLibrary() from brightdesk-fonts
 * @param discover       optional () => discoverSystemFonts(adapter)
 * @param openExternal   optional (url) => void, for example Electron's shell.openExternal
 */
export function createPreviewHost({ library, discover, openExternal, onWarning = () => {} }) {
  let systemFonts;

  async function installedFonts(refresh) {
    if (!discover) return null;
    if (!systemFonts || refresh) {
      systemFonts = Promise.resolve().then(discover).catch(error => {
        // Catalogue fonts must keep working when the collector cannot run.
        onWarning(error);
        return null;
      });
    }
    return systemFonts;
  }

  const getLibrary = async ({ refresh = false } = {}) => library.snapshot({ systemFonts: await installedFonts(refresh) });

  return {
    getLibrary,
    loadFace: (id, faceId) => library.readFace(id, faceId),
    download: (id, onProgress) => library.download(id, { onProgress }),
    remove: id => library.remove(id),
    async install(id) {
      const { installed } = await library.installToSystem(id);
      systemFonts = undefined;
      return { installed };
    },
    async uninstall(id) {
      const { removed } = await library.uninstallFromSystem(id);
      systemFonts = undefined;
      return { removed };
    },
    refreshCatalogue: () => library.refreshCatalogue(),
    getLicense: id => library.licenseText(id),
    /** Replaced by applications that use online fonts without downloading them. */
    retryOnline: async () => {},
    async openPublisherPage(id) {
      const family = (await getLibrary()).families.find(item => item.id === id);
      const url = new URL(family?.source?.url ?? 'about:blank');
      if (!openExternal || family?.distribution !== 'official-source-only' || url.protocol !== 'https:' || !PUBLISHER_HOSTS.has(url.host)) {
        throw new Error('Type Preview: there is no publisher page to open for that font.');
      }
      await openExternal(url.href);
    }
  };
}

/** Connect a host to Electron's ipcMain. Returns a function that disconnects it. */
export function registerPreviewIpc({ ipcMain, host, isTrustedSender }) {
  if (typeof isTrustedSender !== 'function') throw new TypeError('Type Preview: isTrustedSender is required.');
  for (const operation of OPERATIONS) {
    ipcMain.handle(`${CHANNEL}:${operation}`, async (event, ...args) => {
      if (!isTrustedSender(event)) throw new Error('Type Preview: request refused.');
      try {
        if (operation === 'download') {
          const [id] = args;
          return { value: await host.download(id, progress => event.sender.send(`${CHANNEL}:progress`, progress)) };
        }
        return { value: await host[operation](...args) };
      } catch (error) {
        // Electron drops custom error fields, so carry the stable code across.
        return { error: { message: error.message, code: error.code ?? 'FONT_ERROR' } };
      }
    });
  }
  return () => OPERATIONS.forEach(operation => ipcMain.removeHandler(`${CHANNEL}:${operation}`));
}

/** Build the bridge in a preload script, then expose it with contextBridge. */
export function createPreviewBridge(ipcRenderer) {
  const call = operation => async (...args) => {
    const { value, error } = await ipcRenderer.invoke(`${CHANNEL}:${operation}`, ...args);
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    return value;
  };
  const bridge = Object.fromEntries(OPERATIONS.map(operation => [operation, call(operation)]));
  bridge.download = async (id, onProgress) => {
    const listener = (_event, progress) => { if (progress.id === id) onProgress?.(progress); };
    ipcRenderer.on(`${CHANNEL}:progress`, listener);
    try { return await call('download')(id); } finally { ipcRenderer.removeListener(`${CHANNEL}:progress`, listener); }
  };
  return bridge;
}
