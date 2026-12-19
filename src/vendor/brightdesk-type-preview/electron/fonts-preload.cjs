'use strict';
// A sandboxed preload cannot load other files, so this is the smallest bridge
// possible. `ui/font-menu.mjs` turns it into the bridge the interface uses.
const { contextBridge, ipcRenderer } = require('electron');

const OPERATIONS = new Set(['getLibrary', 'loadFace', 'download', 'remove', 'install', 'uninstall', 'refreshCatalogue', 'openPublisherPage', 'getLicense', 'retryOnline']);

if (location.protocol === 'file:') {
  contextBridge.exposeInMainWorld('brightdeskFonts', {
    /** Resolves to { value } or { error }, because errors lose their code on the way across. */
    call(operation, ...args) {
      if (!OPERATIONS.has(operation)) return Promise.reject(new Error('Unknown font operation.'));
      return ipcRenderer.invoke(`brightdesk-fonts:${operation}`, ...args);
    },
    onProgress(listener) {
      ipcRenderer.on('brightdesk-fonts:progress', (_event, progress) => listener(progress));
    }
  });
}
