const { contextBridge, ipcRenderer: bridge } = require('electron');

// The built-in checker marks wrong words itself. For the languages of src/own-spelling.js this asks that module.
// A checker set here stays until the window closes, so afterwards it passes the words on to the built-in one.
const { ipcRenderer: spellingBridge, webFrame } = require('electron');
let ownSpelling = null;
let passesWordsOn = false;
const followOwnSpelling = () => spellingBridge.on('spelling:own', (_event, language, builtIn) => {
  ownSpelling = language;
  if (!language && !passesWordsOn) return;
  passesWordsOn = true;
  webFrame.setSpellCheckProvider(language || builtIn, {
    spellCheck(words, done) {
      if (ownSpelling) spellingBridge.invoke('spelling:own-check', words).then(done, () => done([]));
      else done(words.filter(word => webFrame.isWordMisspelled(word)));
    }
  });
});
// The built-in checker gives no corrections of its own for words that were passed on, so they are asked for.
const withCorrections = place =>
  passesWordsOn && !ownSpelling && place.word && !place.fixes.length ? { ...place, fixes: webFrame.getWordSuggestions(place.word).slice(0, 5) } : place;

// Electron puts "Error invoking remote method 'file:open': Error:" before every reason. People see only the reason.
const ipcRenderer = {
  async invoke(...request) {
    try {
      return await bridge.invoke(...request);
    } catch (error) {
      throw new Error(String(error?.message ?? error).replace(/^Error invoking remote method '[^']*': (?:\w*Error: )?/, ''));
    }
  },
  sendSync: (channel, ...rest) => bridge.sendSync(channel, ...rest),
  on: (channel, listener) => bridge.on(channel, listener),
  removeListener: (channel, listener) => bridge.removeListener(channel, listener)
};

const launchArgument = process.argv.find(argument => argument.startsWith('--brightdesk-app='));
const launchAppId = launchArgument ? launchArgument.slice('--brightdesk-app='.length) : null;
const supportedApps = new Set(['pages', 'sheets', 'slides', 'notes', 'database', 'forms', 'lists', 'planner', 'todo', 'loop']);

contextBridge.exposeInMainWorld('brightdesk', {
  launchAppId: supportedApps.has(launchAppId) ? launchAppId : null,
  platform: process.platform,
  version: process.env.npm_package_version || '0.1.0',
  getVersion: () => ipcRenderer.invoke('app:version'),
  openVoiceConversion: () => ipcRenderer.invoke('brightdesk:voice-conversion:open-manager'),
  setUnsavedChanges: (unsaved, failed) => ipcRenderer.invoke('window:unsaved', unsaved === true, failed === true),
  setTitleBarDark: dark => ipcRenderer.invoke('window:title-bar-dark', dark === true),
  setWindowLanguage: code => ipcRenderer.invoke('window:language', String(code)),
  tellDamagedWork: (texts, language) => ipcRenderer.invoke('work:damaged', texts, language),
  onFinishClose: finish => ipcRenderer.on('window:finish-close', async (_event, choice) => {
    let ready = false;
    try { ready = await finish(choice) === true; } catch (error) { console.error('The file could not be saved before closing.', error); }
    await ipcRenderer.invoke('window:close-ready', ready);
  }),
  useClipboard: command => ipcRenderer.invoke('window:clipboard', command),
  listPrinters: () => ipcRenderer.invoke('print:printers'),
  printerAbilities: name => ipcRenderer.invoke('print:abilities', name),
  addPrinter: () => ipcRenderer.invoke('print:add-printer'),
  printPreview: choices => ipcRenderer.invoke('print:preview', choices),
  printDocument: (choices, pages, count) => ipcRenderer.invoke('print:send', choices, pages, count),
  printWithSystem: (choices, pages, count) => ipcRenderer.invoke('print:system', choices, pages, count),
  savePrintedPdf: (choices, pages, count, title) => ipcRenderer.invoke('print:save-pdf', choices, pages, count, title),
  composeEmail: message => ipcRenderer.invoke('email:compose', message),
  armSpeechMicrophone: () => window.navigator?.userActivation?.isActive === true
    ? ipcRenderer.invoke('speech:arm-microphone')
    : Promise.reject(new Error('Start dictation from a direct user action.')),
  disarmSpeechMicrophone: () => ipcRenderer.invoke('speech:disarm-microphone'),
  startSpeech: language => ipcRenderer.invoke('speech:start', language),
  recogniseSpeech: samples => ipcRenderer.invoke('speech:recognise', samples),
  stopSpeech: () => ipcRenderer.invoke('speech:stop'),
  speechBackup: {
    available: () => ipcRenderer.invoke('speech:backup-available'),
    start: () => ipcRenderer.invoke('brightdesk:dictation:v1:start', { languageTag: 'en', device: { kind: 'system-default' } }),
    stop: sessionId => ipcRenderer.invoke('brightdesk:dictation:v1:stop', { sessionId }),
    onEvent: listener => {
      const forward = (_event, value) => listener(value);
      ipcRenderer.on('brightdesk:dictation:v1:event', forward);
      return () => ipcRenderer.removeListener('brightdesk:dictation:v1:event', forward);
    }
  },
  openFile: () => ipcRenderer.invoke('file:open'),
  onFileWaiting: tell => ipcRenderer.on('file:waiting', () => tell()),
  isFileWaiting: () => ipcRenderer.invoke('file:is-waiting'),
  openWaitingFile: () => ipcRenderer.invoke('file:open-waiting'),
  forgetWaitingFile: () => ipcRenderer.invoke('file:forget-waiting'),
  // Imported templates. The window refers to them only by id; it never sees where they are kept.
  templates: Object.freeze({
    list: () => ipcRenderer.invoke('templates:list'),
    import: () => ipcRenderer.invoke('templates:import'),
    open: id => ipcRenderer.invoke('templates:open', String(id)),
    preview: id => ipcRenderer.invoke('templates:preview', String(id)),
    rename: (id, name) => ipcRenderer.invoke('templates:rename', String(id), String(name)),
    remove: id => ipcRenderer.invoke('templates:remove', String(id)),
    findOnline: () => ipcRenderer.invoke('templates:find-online')
  }),
  exportFile: (payload) => ipcRenderer.invoke('file:export', payload),
  openExternal: (url) => ipcRenderer.invoke('links:open-external', url),
  addNoteAttachment: () => ipcRenderer.invoke('notes:attachment:add'),
  importNoteAttachment: (fileName, bytes) => ipcRenderer.invoke('notes:attachment:import', fileName, bytes),
  openNoteAttachment: (metadata) => ipcRenderer.invoke('notes:attachment:open', metadata),
  previewNoteAttachment: (metadata) => ipcRenderer.invoke('notes:attachment:preview', metadata),
  readNoteAttachmentText: (metadata) => ipcRenderer.invoke('notes:attachment:search-text', metadata),
  previewNoteAttachmentText: (metadata) => ipcRenderer.invoke('notes:attachment:preview-text', metadata),
  syncNotesReminders: (reminders) => ipcRenderer.invoke('notes:reminders:sync', reminders),
  inspectOneNote: () => ipcRenderer.invoke('notes:onenote:inspect'),
  validateOneNoteExportManifest: manifest => ipcRenderer.invoke('notes:onenote:validate-export-manifest', manifest),
  exportOneNoteNotebook: manifest => ipcRenderer.invoke('notes:onenote:export', manifest),
  cancelOneNoteExport: () => ipcRenderer.invoke('notes:onenote:cancel-export'),
  prepareNoteCraftImport: () => ipcRenderer.invoke('notes:notecraft:prepare-import'),
  exportNoteCraft: (plan) => ipcRenderer.invoke('notes:notecraft:export', plan),
  cancelNoteCraftImport: () => ipcRenderer.invoke('notes:notecraft:cancel'),
  cancelOneNoteImport: () => ipcRenderer.invoke('notes:onenote:cancel'),
  removeNoteAttachment: (metadata) => ipcRenderer.invoke('notes:attachment:remove', metadata),
  protectNotes: password => ipcRenderer.invoke('notes:vault:protect', password),
  unlockNotes: (protection, password) => ipcRenderer.invoke('notes:vault:unlock', protection, password),
  changeNotesPassword: (protection, password) => ipcRenderer.invoke('notes:vault:change', protection, password),
  lockNotes: protection => ipcRenderer.invoke('notes:vault:lock', protection),
  sealNotes: (protection, text) => ipcRenderer.sendSync('notes:vault:seal', protection, text),
  sealNoteFiles: (files, protection) => ipcRenderer.invoke('notes:vault:seal-files', files, protection),
  releaseNoteFiles: files => ipcRenderer.invoke('notes:vault:release-files', files),
  readPictureWords: picture => ipcRenderer.invoke('notes:read-picture', picture),
  readInkEquation: lines => ipcRenderer.invoke('notes:read-equation', lines),
  readNoteSound: metadata => ipcRenderer.invoke('notes:attachment:sound', metadata),
  armNotesCamera: () => window.navigator?.userActivation?.isActive === true
    ? ipcRenderer.invoke('camera:arm')
    : Promise.reject(new Error('Start a video from a direct user action.')),
  addNotePrintout: () => ipcRenderer.invoke('notes:printout:add'),
  readNotePdf: metadata => ipcRenderer.invoke('notes:attachment:pdf', metadata),
  dockNotes: on => ipcRenderer.invoke('notes:dock', on === true),
  copyNoteAttachment: metadata => ipcRenderer.invoke('notes:attachment:copy', metadata),
  readMarkdownFolder: () => ipcRenderer.invoke('notes:markdown-folder'),
  captureScreens: () => ipcRenderer.invoke('notes:capture-screens'),
  focusNotesWindow: () => ipcRenderer.invoke('notes:focus'),
  openNotePageWindow: state => ipcRenderer.invoke('notes:page-window:open', state),
  updateNotePageWindow: state => ipcRenderer.invoke('notes:page-window:update', state),
  closeNotePageWindow: pageId => ipcRenderer.invoke('notes:page-window:close', pageId),
  onNotePageMessage: take => ipcRenderer.on('notes:page-window:message', (_event, message) => take(message)),
  backUpNotes: (project, daily) => ipcRenderer.invoke('notes:backup:make', project, daily === true),
  listNoteBackups: () => ipcRenderer.invoke('notes:backup:list'),
  openNoteBackup: (id, project) => ipcRenderer.invoke('notes:backup:open', id, project),
  saveProject: (project) => ipcRenderer.invoke('project:save', project),
  loadProject: () => ipcRenderer.invoke('project:open'),
  exportPdf: (payload) => ipcRenderer.invoke('file:pdf', payload),
  checkForUpdates: () => ipcRenderer.invoke('updates:check'),
  downloadUpdate: () => ipcRenderer.invoke('updates:download'),
  installUpdate: () => ipcRenderer.invoke('updates:install'),
  onUpdateState: (callback) => ipcRenderer.on('updates:state', (_event, value) => callback(value)),
  listLanguagePacks: () => ipcRenderer.invoke('languages:list'),
  installLanguagePack: (code) => ipcRenderer.invoke('languages:install', code),
  setProofingLanguage: (code) => ipcRenderer.invoke('languages:set-proofing', code),
  onSpellingMenu: callback => { followOwnSpelling(); ipcRenderer.on('spelling:menu', (_event, place) => callback(withCorrections(place))); },
  useSpellingMenu: choice => ipcRenderer.invoke('spelling:use', choice),
  listDictionaries: () => ipcRenderer.invoke('dictionaries:list'),
  listDictionaryCatalogue: () => ipcRenderer.invoke('dictionaries:catalog'),
  checkSpelling: (payload) => ipcRenderer.invoke('dictionaries:check', payload),
  lookUpWord: word => ipcRenderer.invoke('notes:thesaurus', String(word))
});
