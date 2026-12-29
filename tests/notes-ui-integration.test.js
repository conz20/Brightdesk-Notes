'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('notebook service and Notes renderer are valid JavaScript', () => {
  assert.doesNotThrow(() => new vm.Script(read('src/notes-service.js'), { filename: 'notes-service.js' }));
  assert.doesNotThrow(() => new vm.Script(read('src/app.js'), { filename: 'app.js' }));
});

test('notebook service loads in both the browser renderer and Node tests', () => {
  const html = read('src/index.html');
  const serviceIndex = html.indexOf('<script src="notes-service.js"></script>');
  const rendererIndex = html.indexOf('<script src="app.js"></script>');
  assert.ok(serviceIndex >= 0, 'the local notebook service script must be included');
  assert.ok(rendererIndex > serviceIndex, 'the service must load before the renderer');
  const source = read('src/notes-service.js');
  assert.match(source, /typeof module !== 'undefined' && module\.exports/);
  assert.match(source, /typeof window !== 'undefined'\) window\.BrightdeskNotesService/);
});

test('Notes workspace exposes notebook, section, page and access controls', () => {
  const html = read('src/index.html');
  for (const id of [
    'notes-add-notebook', 'notes-add-section', 'notes-add-page', 'notes-add-subpage',
    'notes-notebook-list', 'notes-section-list', 'notes-page-list', 'notes-page-title',
    'notes-manage-access', 'notes-permission-form', 'notes-permission-list'
  ]) {
    assert.match(html, new RegExp(`id="${id}"`), `missing Notes control: ${id}`);
  }
  assert.match(html, /Offline settings do not sign in or authenticate another person/);
});

test('Notes renderer migrates legacy quick notes and saves the selected notebook page locally', () => {
  const app = read('src/app.js');
  assert.match(app, /migrateNotesDocument\(state\.docs\.notes,\s*\{ ownerId: 'local-owner' \}\)/);
  assert.match(app, /function renderNotesWorkspace\(/);
  assert.match(app, /\$\('notes-editor'\)\.innerHTML = page\.format === 'html'/);
  assert.match(app, /page\.content = safeHtml\(storedCopy\.innerHTML, true\)/);
  assert.match(app, /function submitNotesPermission\(/);
});

test('Notes page editor provides accessible rich text formatting and safe content storage', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  assert.match(html, /id="notes-editor" class="notes-rich-editor" contenteditable="true"/);
  assert.match(html, /aria-multiline="true"/);
  for (const command of ["formatNote('bold')", "formatNote('italic')", "formatNote('underline')", "formatNote('insertUnorderedList')", "formatNote('insertOrderedList')"]) {
    assert.ok(app.includes(command), `missing formatting command: ${command}`);
  }
  assert.match(app, /page\.content = safeHtml\(storedCopy\.innerHTML, true\)/);
  assert.match(app, /page\.format = 'html'/);
});

test('Notes supports local notebook-wide search and table insertion', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  assert.match(html, /id="notes-search" class="notes-search" type="search"/);
  assert.match(app, /function renderNotesSearchResults\(/);
  assert.match(app, /state\.notesSearchQuery/);
  assert.match(app, /addButton\(insert, 'Table'/);
  assert.match(app, /<table><tbody><tr><td>/);
});

test('Notes exposes section rename and safe page deletion controls', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  assert.match(html, /id="notes-rename-section"/);
  assert.match(html, /id="notes-delete-page"/);
  assert.match(app, /function renameNotesSection\(/);
  assert.match(app, /BrightdeskNotesService\.renameSection/);
  assert.match(app, /function deleteNotesPage\(/);
  assert.match(app, /BrightdeskNotesService\.recyclePage/);
});


test('Notes can move a page with its nested subpages between sections', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const service = read('src/notes-service.js');
  for (const id of ['notes-move-page-section', 'notes-move-page-parent', 'notes-move-page']) {
    assert.match(html, new RegExp(`id="${id}"`), `missing page-move control: ${id}`);
  }
  assert.match(app, /function renderNotesMovePageParents\(/);
  assert.match(app, /function moveNotesPage\(/);
  assert.match(app, /BrightdeskNotesService\.movePage/);
  assert.match(service, /function movePage\(/);
});

test('Notes exposes accessible page up/down reorder controls', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const service = read('src/notes-service.js');
  assert.match(html, /id="notes-move-page-up"/);
  assert.match(html, /id="notes-move-page-down"/);
  assert.match(app, /function renderNotesPageReorderControls\(/);
  assert.match(app, /function reorderNotesPage\(/);
  assert.match(service, /function movePageSibling\(/);
});

test('Notes supports page tags and includes them in local search', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const service = read('src/notes-service.js');
  assert.match(html, /id="notes-page-tags"/);
  assert.match(app, /BrightdeskNotesService\.setPageTags/);
  assert.match(app, /page\.tags \|\| \[\]/);
  assert.match(service, /function setPageTags\(/);
});

test('Notes permission controls support notebook, section and page scopes', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  assert.match(html, /option value="section">This section/);
  assert.match(app, /label: 'This section', type: 'section'/);
  assert.match(app, /scope === 'section' \? activeNotesSection\(\)\?\.id/);
});

test('Notes project import routes saved notebooks through structure validation', () => {
  const app = read('src/app.js');
  const fileService = read('src/file-service.js');
  assert.match(app, /migrateNotesDocument\(state\.docs\.notes, \{ ownerId: 'local-owner' \}\)/);
  assert.match(fileService, /validateNotesDocument\(doc\)/);
  assert.match(fileService, /Brightdesk Notes notebook data is invalid/);
});

test('Notes access list allows owners to change direct Editor and Viewer permissions', () => {
  const app = read('src/app.js');
  assert.match(app, /notes-permission-role-select/);
  assert.match(app, /BrightdeskNotesService\.setPermission\(notebook/);
  assert.match(app, /Effective: \${effectiveLabel}/);
});

test('Notes supports safe hyperlinks through the trusted desktop process', () => {
  const app = read('src/app.js');
  const main = read('src/main.js');
  const preload = read('src/preload.js');
  const linkSecurity = read('src/link-security.js');
  assert.match(app, /'A'\]\)/);
  assert.match(app, /function insertNotesLink\(/);
  assert.match(app, /window\.brightdesk\.openExternal\(anchor\.href\)/);
  assert.match(main, /ipcMain\.handle\('links:open-external'/);
  assert.match(main, /shell\.openExternal\(url\)/);
  assert.match(preload, /openExternal: \(url\) => ipcRenderer\.invoke\('links:open-external', url\)/);
  assert.match(linkSecurity, /function validateExternalLink\(/);
});

test('Notes section group controls create and filter section collections', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const service = read('src/notes-service.js');
  assert.match(html, /id="notes-add-section-group"/);
  assert.match(html, /id="notes-section-group-list"/);
  assert.match(app, /function createNotesSectionGroup\(/);
  assert.match(app, /notesSectionGroupId/);
  assert.match(app, /BrightdeskNotesService\.createSectionGroup/);
  assert.match(service, /function moveSectionToGroup\(/);
  assert.match(html, /id="notes-rename-section-group"/);
  assert.match(html, /id="notes-delete-section-group"/);
  assert.match(app, /function renameNotesSectionGroup\(/);
  assert.match(app, /function deleteNotesSectionGroup\(/);
  assert.match(service, /function renameSectionGroup\(/);
  assert.match(service, /function removeSectionGroup\(/);
});

test('Notes provides a stylus and pointer drawing surface saved per page', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const service = read('src/notes-service.js');
  assert.match(html, /id="notes-ink-canvas"/);
  assert.match(app, /function startNotesInk\(/);
  assert.match(app, /function continueNotesInk\(/);
  assert.match(app, /BrightdeskNotesService\.addInkStroke/);
  assert.match(service, /function addInkStroke\(/);
});

test('Notes can move a section into or out of a section group', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  assert.match(html, /id="notes-move-section-group"/);
  assert.match(html, /id="notes-move-section"/);
  assert.match(app, /BrightdeskNotesService\.moveSectionToGroup/);
  assert.match(app, /groupSelect\.value = section\.groupId \|\| ''/);
});

test('Notes drawing tools expose a translated, accessible whole-stroke eraser', () => {
  const app = read('src/app.js');
  const service = read('src/notes-service.js');
  const languages = ['en-AU', 'fr-FR', 'de-DE', 'es-ES'];
  assert.match(app, /function eraseNotesInkAt\(/);
  assert.match(app, /distanceToInkSegment\(/);
  assert.match(app, /BrightdeskNotesService\.removeInkStrokeAt/);
  assert.match(app, /aria-pressed/);
  assert.match(app, /notes\.eraserCanvasLabel/);
  assert.match(service, /function removeInkStrokeAt\(/);
  for (const language of languages) {
    const pack = JSON.parse(read(`src/languages/${language}.json`));
    for (const key of ['notes.eraser', 'notes.eraserActive', 'notes.drawHint', 'notes.eraserHint', 'notes.drawingCanvasLabel', 'notes.eraserCanvasLabel', 'notes.strokeErased', 'notes.noStrokeToErase']) {
      assert.equal(typeof pack.translations[key], 'string', `${language} is missing ${key}`);
    }
  }
});

test('Notes drawing tools expose undo-last-stroke and clear-ink commands', () => {
  const app = read('src/app.js');
  const service = read('src/notes-service.js');
  assert.match(app, /addButton\(drawing, 'Undo ink'/);
  assert.match(app, /BrightdeskNotesService\.removeLastInkStroke/);
  assert.match(app, /addButton\(drawing, 'Clear ink'/);
  assert.match(app, /BrightdeskNotesService\.clearInkStrokes/);
  assert.match(service, /function removeLastInkStroke\(/);
  assert.match(service, /function clearInkStrokes\(/);
});

test('Notes supports a fixed palette of section colours', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const service = read('src/notes-service.js');
  assert.match(html, /id="notes-section-color"/);
  assert.match(app, /BrightdeskNotesService\.setSectionColor/);
  assert.match(app, /button\.style\.borderLeft/);
  assert.match(service, /function setSectionColor\(/);
});

test('Notes supports saved notebook colours in its navigation', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const service = read('src/notes-service.js');
  assert.match(html, /id="notes-notebook-color"/);
  assert.match(app, /BrightdeskNotesService\.setNotebookColor/);
  assert.match(service, /function setNotebookColor\(/);
});

test('Notes page attachments use the trusted local file service and are listed per page', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const preload = read('src/preload.js');
  const main = read('src/main.js');
  assert.match(html, /id="notes-attach-file"/);
  assert.match(html, /id="notes-attachment-list"/);
  assert.match(app, /function attachNotesFile\(/);
  assert.match(app, /renderNotesAttachments\(/);
  assert.match(app, /window\.brightdesk\.addNoteAttachment\(\)/);
  assert.match(app, /window\.brightdesk\.openNoteAttachment\(attachment\)/);
  assert.match(app, /window\.brightdesk\.removeNoteAttachment\(attachment\)/);
  assert.match(preload, /notes:attachment:add/);
  assert.match(main, /createNotesAttachmentStore/);
  assert.match(main, /addAttachmentDataToProject/);
  assert.match(main, /restoreProjectAttachmentData/);
});

test('Notes stores page attachments locally and includes their bytes in project backups', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const main = read('src/main.js');
  const preload = read('src/preload.js');
  const attachmentStore = read('src/notes-attachment-store.js');
  assert.match(html, /id="notes-attach-file"/);
  assert.match(html, /id="notes-attachment-list"/);
  assert.match(app, /function attachNotesFile\(/);
  assert.match(app, /window\.brightdesk\.addNoteAttachment\(\)/);
  assert.match(app, /renderNotesAttachments\(/);
  assert.match(main, /notes:attachment:add/);
  assert.match(main, /notes:attachment:open/);
  assert.match(main, /notes:attachment:remove/);
  assert.match(main, /addAttachmentDataToProject/);
  assert.match(main, /restoreProjectAttachmentData/);
  assert.match(preload, /addNoteAttachment: \(\) => ipcRenderer\.invoke\('notes:attachment:add'/);
  assert.match(attachmentStore, /function createNotesAttachmentStore\(/);
  assert.match(attachmentStore, /function exportBase64\(/);
  assert.match(attachmentStore, /function importBase64\(/);
});

test('deleting a Notes page keeps its attachment files until the page is permanently deleted', () => {
  const app = read('src/app.js');
  const start = app.indexOf('async function deleteNotesPage()');
  const end = app.indexOf('function submitNotesPermission(event)', start);
  const deletion = app.slice(start, end);
  assert.match(deletion, /BrightdeskNotesService\.recyclePage\(/);
  assert.doesNotMatch(deletion, /removeNoteAttachment/);
  const permanentStart = app.indexOf('async function permanentlyDeleteRecycledNotesPage(');
  const permanent = app.slice(permanentStart, app.indexOf('function reorderNotesNotebook(', permanentStart));
  assert.match(permanent, /for \(const attachment of removed\.attachments\)/);
  assert.match(permanent, /await window\.brightdesk\.removeNoteAttachment\(attachment\)/);
  assert.ok(permanent.indexOf('confirm(') < permanent.indexOf('permanentlyDeleteRecycledPage('));
});

test('Notes blocks executable, script and shortcut attachment types from direct opening', () => {
  const main = read('src/main.js');
  assert.match(main, /BLOCKED_ATTACHMENT_OPEN_EXTENSIONS/);
  for (const extension of ["'.exe'", "'.lnk'", "'.url'", "'.ps1'", "'.vbs'", "'.html'", "'.svg'"]) {
    assert.ok(main.includes(extension), `missing blocked attachment extension ${extension}`);
  }
});

test('Notes can insert safe internal page links and navigate between notebooks', () => {
  const app = read('src/app.js');
  assert.match(app, /function insertNotesPageLink\(/);
  assert.ok(app.includes('brightdesk-notes:${target.page.id}'));
  assert.match(app, /function openNotesInternalPage\(/);
  assert.match(app, /openNotesInternalPage\(href\.slice\('brightdesk-notes:'\.length\)\)/);
  assert.match(app, /internalPageLink/);
});

test('Notes shows backlinks and opens the source page that links to the active page', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  assert.match(html, /id="notes-backlink-list"/);
  assert.match(app, /function renderNotesBacklinks\(/);
  assert.match(app, /querySelectorAll\('a\[href\]'\)/);
  assert.ok(app.includes('brightdesk-notes:${currentPage.id}'));
  assert.match(app, /renderNotesBacklinks\(\)/);
});

test('Notes provides offline version checkpoints and restore controls', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const service = read('src/notes-service.js');
  assert.match(html, /id="notes-save-version"/);
  assert.match(html, /id="notes-version-list"/);
  assert.match(app, /function renderNotesVersions\(/);
  assert.match(app, /function saveNotesVersion\(/);
  assert.match(app, /function restoreNotesVersion\(/);
  assert.match(service, /function createPageVersion\(/);
  assert.match(service, /function restorePageVersion\(/);
});


test('Notes image preview controls have translated and validated labels in every bundled language', () => {
  const { BASE_TRANSLATION_KEYS, validateLanguagePack } = require('../src/language-service');
  const keys = ['notes.previewImage', 'notes.hidePreview', 'notes.loadingPreview', 'notes.previewFailed'];
  const locales = ['en-AU', 'fr-FR', 'de-DE', 'es-ES'];

  for (const key of keys) assert.ok(BASE_TRANSLATION_KEYS.includes(key), key + ' is required by the language contract');
  for (const locale of locales) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const key of keys) assert.equal(typeof pack.translations[key], 'string', locale + ' must translate ' + key);
    assert.doesNotThrow(() => validateLanguagePack(pack), locale + ' language pack remains valid');
  }
});

test('Notes offers safe local image previews through the main-process attachment store', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const main = read('src/main.js');
  const preload = read('src/preload.js');
  const attachmentStore = read('src/notes-attachment-store.js');

  assert.match(app, /function isPreviewableNotesImage\(/);
  assert.match(app, /window\.brightdesk\.previewNoteAttachment\(attachment\)/);
  assert.match(app, /image\.alt =/);
  assert.match(app, /image\.src = `data:\$\{result\.mimeType\};base64,/);
  assert.match(main, /notes:attachment:preview/);
  assert.match(main, /getNotesAttachmentStore\(\)\.readImagePreview\(metadata\)/);
  assert.match(preload, /previewNoteAttachment: \(metadata\) => ipcRenderer\.invoke\('notes:attachment:preview', metadata\)/);
  assert.match(attachmentStore, /function readImagePreview\(metadata\)/);
  assert.match(attachmentStore, /IMAGE_PREVIEW_MIME_TYPES/);
  assert.match(attachmentStore, /hasValidImageSignature/);
  assert.match(html, /id="notes-attachment-list"/);
});


test('Notes drawing surface exposes accessible pen colour and thickness controls', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const languageService = read('src/language-service.js');
  assert.match(html, /id="notes-ink-controls"/);
  assert.match(html, /id="notes-ink-color"[^>]*type="color"/);
  assert.match(html, /id="notes-ink-width"[^>]*type="range"[^>]*min="1"[^>]*max="20"/);
  assert.match(html, /id="notes-ink-width-value"/);
  assert.match(app, /notesInkColor: '#287fa5'/);
  assert.match(app, /notesInkWidth: 2/);
  assert.match(app, /notes-ink-width'\)\.addEventListener\('input'/);
  assert.match(app, /notes-ink-color'\)\.addEventListener\('change'/);
  assert.match(app, /color: state\.notesInkTool === 'highlighter' \? state\.notesHighlighterColor : state\.notesInkColor,\s*width: state\.notesInkTool === 'highlighter' \? state\.notesHighlighterWidth : state\.notesInkWidth/);
  for (const key of ['notes.penColour', 'notes.penThickness', 'notes.penThicknessValue']) {
    assert.ok(languageService.includes(key), `missing translation validation key: ${key}`);
  }
});


test('Notes provides opt-in Automatic Shapes with pen-only recognition and a reversible original stroke', () => {
  const app = read('src/app.js');
  const shapes = read('vendor-notecraft/notes-shapes.js');
  const service = read('src/notes-service.js');
  const languageService = require('../src/language-service');

  assert.ok(app.includes("notesAutomaticShapesEnabled: localStorage.getItem('brightdesk-notes-automatic-shapes') === 'true'"));
  assert.match(app, /notes-auto-shapes-toggle/);
  assert.ok(app.includes('state.notesAutomaticShapesEnabled && stroke.tool === \'pen\''));
  assert.ok(app.includes('recogniseHandDrawnShape'));
  assert.ok(app.includes('originalPoints: stroke.points.map(point => [...point])'));
  assert.ok(app.includes('localStorage.setItem(\'brightdesk-notes-automatic-shapes\''));
  assert.ok(shapes.includes('function recogniseHandDrawnShape('));
  assert.ok(service.includes('recognition.originalPoints'));
  assert.ok(service.includes('delete strokes[update.index].recognition'));

  const keys = [
    'notes.automaticShapes',
    'notes.automaticShapesHelp',
    'notes.automaticShapesOn',
    'notes.automaticShapesOff',
    'notes.autoShapeRecognised'
  ];
  for (const key of keys) assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), 'missing required key: ' + key);
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const key of keys) assert.equal(typeof pack.translations[key], 'string', locale + ' is missing ' + key);
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack remains valid');
  }
});

test('Notes provides a separate persistent highlighter tool with local translucent rendering', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const service = read('src/notes-service.js');
  const languageService = require('../src/language-service');

  assert.match(app, /notesInkTool: 'pen'/);
  assert.ok(app.includes('tool: state.notesInkTool'));
  assert.ok(app.includes('function drawInkStroke(context, stroke, width, height)'));
  assert.ok(app.includes('context.globalAlpha = highlighter ? 0.35 : 1'));
  assert.ok(app.includes("state.notesInkTool === 'highlighter' ? 'notes.highlighterCanvasLabel'"));
  assert.match(app, /notes-highlighter-toggle/);
  assert.match(app, /notes-pen-tool/);
  assert.ok(service.includes("INK_TOOLS = Object.freeze(['pen', 'highlighter'])"));
  assert.ok(service.includes("const tool = input.tool === undefined ? 'pen' : input.tool"));
  assert.match(html, /id="notes-ink-color-label"/);
  assert.match(html, /id="notes-ink-width-label"/);

  const keys = [
    'notes.penTool',
    'notes.highlighter',
    'notes.highlighterActive',
    'notes.highlighterColour',
    'notes.highlighterThickness',
    'notes.highlighterThicknessValue',
    'notes.highlighterHelp',
    'notes.highlighterCanvasLabel'
  ];
  for (const key of keys) assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), 'missing required key: ' + key);
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const key of keys) assert.equal(typeof pack.translations[key], 'string', locale + ' is missing ' + key);
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack remains valid');
  }
});

test('Notes exposes accessible font size, text colour and highlight tools with safe inline formatting', () => {
  const app = read('src/app.js');
  const languageService = read('src/language-service.js');
  assert.match(app, /function applyNotesTextStyle\(/);
  assert.match(app, /function restoreNotesSelection\(/);
  assert.match(app, /notes-font-size/);
  assert.match(app, /notes-text-colour/);
  assert.match(app, /notes-highlight-colour/);
  assert.match(app, /command === 'hiliteColor'[\s\S]*?backColor/);
  assert.match(app, /font-size/);
  assert.match(app, /background-color/);
  assert.match(app, /safeNotesSpanStyle/);
  assert.match(app, /safeNotesInlineColour/);
  assert.match(app, /safeNotesFontSize/);
  assert.match(app, /notes-editor'\)\.addEventListener\('keyup'/);
  assert.match(app, /notes-editor'\)\.addEventListener\('mouseup'/);
  assert.match(app, /notes-editor'\)\.addEventListener\('touchend'/);
  for (const key of ['notes.fontSize', 'notes.textColour', 'notes.highlightColour', 'notes.formatSelectionRequired']) {
    assert.ok(languageService.includes(key), `missing translation validation key: ${key}`);
  }
  assert.match(app, /function safeNotesSpanStyle[\s\S]*?font-size[\s\S]*?background-color/);
});


test('Notes exposes paragraph alignment and indent controls with safe alignment persistence', () => {
  const app = read('src/app.js');
  const languageService = read('src/language-service.js');
  assert.match(app, /notes: \['home', 'insert', 'draw', 'layout', 'review', 'view'\]/);
  assert.match(app, /function formatNotesParagraph\(/);
  for (const command of ['justifyLeft', 'justifyCenter', 'justifyRight', 'justifyFull']) {
    assert.ok(app.includes(`'${command}'`), `missing paragraph alignment: ${command}`);
  }
  assert.match(app, /formatNotesParagraph\(command\)/);
  for (const command of ['indent', 'outdent']) {
    assert.ok(app.includes(`formatNotesParagraph('${command}')`), `missing paragraph command: ${command}`);
  }
  assert.match(app, /function safeNotesBlockStyle\(/);
  assert.match(app, /safeNotesBlockStyle/);
  assert.match(app, /text-align/);
  assert.ok((app.match(/safeNotesBlockStyle\(/g) || []).length >= 2, 'the block-style sanitiser must be called, not only defined');
  for (const key of ['common.indentation', 'common.indent', 'common.outdent']) {
    assert.ok(languageService.includes(key), `missing translation contract key: ${key}`);
  }
});


test('Notes sanitises rich clipboard HTML before inserting pasted content', () => {
  const app = read('src/app.js');
  assert.match(app, /function handleNotesPaste\(event\)/);
  assert.match(app, /notes-editor'\)\.addEventListener\('paste',\s*handleNotesPaste\)/);
  assert.match(app, /clipboardData\.getData\('text\/html'\)/);
  assert.match(app, /clipboardData\.getData\('text\/plain'\)/);
  assert.match(app, /event\.preventDefault\(\)/);
  assert.match(app, /const safeHtmlContent = safeHtml\(clipboardHtml\)/);
  assert.match(app, /document\.execCommand\('insertHTML', false, safeHtmlContent\)/);
  assert.match(app, /document\.execCommand\('insertText', false, plainText\)/);
  assert.match(app, /saveActiveNotesPage\(\)/);
});

test('Notes clipboard sanitiser keeps useful text structures but removes active embedded content', () => {
  const app = read('src/app.js');
  assert.match(app, /const allowed = new Set\(\[[\s\S]*?'H4'[\s\S]*?'H5'[\s\S]*?'H6'[\s\S]*?'S'[\s\S]*?'CODE'[\s\S]*?'PRE'[\s\S]*?'SUB'[\s\S]*?'SUP'/);
  assert.match(app, /const removedContents = new Set\(\[[\s\S]*?'SCRIPT'[\s\S]*?'STYLE'[\s\S]*?'IFRAME'[\s\S]*?'OBJECT'[\s\S]*?'EMBED'/);
  assert.match(app, /removedContents\.has\(child\.tagName\)/);
});


test('Notes imports Joplin archives locally after a count preview and explicit confirmation', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const parser = read('src/notes-joplin-import.js');
  const service = read('src/notes-service.js');
  assert.match(html, /id="notes-import-joplin"/);
  assert.match(html, /id="notes-joplin-file"[^>]*accept="\.jex/);
  assert.match(html, /src="notes-joplin-import\.js"/);
  assert.match(app, /function importNotesJoplinArchive\(event\)/);
  assert.match(app, /parseJoplinArchive\(await file\.arrayBuffer\(\), file\.name\)/);
  assert.match(app, /\\.jex\$\/i\.test\(file\.name\)/);
  assert.match(app, /Joplin import preview/);
  assert.match(app, /const approved = confirm/);
  assert.match(app, /const warningPreview = resourceWarnings\.length/);
  assert.match(app, /Import warnings:/);
  assert.match(app, /createNotesWorkspace/);
  assert.match(app, /createSectionGroup/);
  assert.match(app, /createSection/);
  assert.match(app, /createPage/);
  assert.match(app, /validateNotesDocument\(stagedWorkspace\)/);
  assert.match(app, /nothing was added/i);
  assert.match(app, /Nothing will be uploaded or shared online/);
  assert.match(parser, /function parseJoplinArchive/);
  assert.match(service, /function validateNotesDocument/);
});

test('Joplin import stores only referenced resources through the trusted local attachment service', () => {
  const app = read('src/app.js');
  const preload = read('src/preload.js');
  const main = read('src/main.js');
  const store = read('src/notes-attachment-store.js');
  const tests = read('tests/notes-attachment-store.test.js');
  assert.match(app, /window\.brightdesk\.importNoteAttachment\(resource\.fileName, resource\.data\)/);
  assert.match(app, /page\.attachments\.push\(metadata\)/);
  assert.match(app, /removeNoteAttachment\(metadata\)/);
  assert.match(preload, /importNoteAttachment: \(fileName, bytes\) => ipcRenderer\.invoke\('notes:attachment:import', fileName, bytes\)/);
  assert.match(main, /ipcMain\.handle\('notes:attachment:import'/);
  assert.match(main, /senderIsMain\(event\)/);
  assert.match(main, /getNotesAttachmentStore\(\)\.importBytes\(fileName, bytes\)/);
  assert.match(store, /async function importBytes\(fileNameValue, inputBytes\)/);
  assert.match(store, /sha256: hashBuffer\(buffer\)/);
  assert.match(tests, /imports raw Joplin resource bytes into the trusted local attachment store/);
});


test('Notes supports cancelling a running Joplin import and reports item-level failures', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const parser = read('src/notes-joplin-import.js');

  assert.match(html, /id="notes-cancel-joplin-import"[^>]*hidden[^>]*disabled/);
  assert.match(app, /function cancelNotesJoplinImport\(/);
  assert.match(app, /createImportSession\(\)/);
  assert.match(app, /activeNotesJoplinImportSession/);
  assert.match(app, /await new Promise\(resolve => window\.setTimeout\(resolve, 0\)\)/);
  assert.match(app, /throwIfCancelled\(\)/);
  assert.match(app, /attachmentFailures/);
  assert.match(app, /currentImportLocation/);
  assert.match(app, /removeNoteAttachment\(metadata\)/);
  assert.match(parser, /function createImportSession\(/);
  assert.match(parser, /const warningDetails = \{[\s\S]*?details:warningDetails/);
  assert.match(parser, /skippedItems,/);
  assert.match(app, /summary\.warnings\?\.skippedItems/);
});


test('Notes global search includes verified local text attachments only', () => {
  const app = read('src/app.js');
  const main = read('src/main.js');
  const preload = read('src/preload.js');
  const store = read('src/notes-attachment-store.js');

  assert.match(app, /async function performNotesSearch\(/);
  assert.match(app, /window\.brightdesk\.readNoteAttachmentText\(/);
  assert.match(app, /attachmentNames/);
  assert.match(app, /MAX_SEARCH_ATTACHMENT_COUNT/);
  assert.match(app, /MAX_SEARCH_ATTACHMENT_CANDIDATES/);
  assert.match(app, /MAX_SEARCH_ATTACHMENT_BYTES/);
  assert.match(app, /function createNotesSearchSnippet\(/);
  assert.match(app, /attachmentMatches\.push/);
  assert.match(main, /ipcMain\.handle\('notes:attachment:search-text'/);
  assert.match(main, /senderIsMain\(event\)/);
  assert.match(main, /readTextForSearch\(metadata\)/);
  assert.match(preload, /readNoteAttachmentText: \(metadata\) => ipcRenderer\.invoke\('notes:attachment:search-text', metadata\)/);
  assert.match(store, /async function readTextForSearch\(metadata\)/);
  assert.match(store, /hashBuffer\(buffer\) !== metadata\.sha256\.toLowerCase\(\)/);
});


test('Notes clearly identifies offline-only notebook storage in all bundled languages', () => {
  const html = read('src/index.html');
  const languageService = require('../src/language-service');
  const keys = ['notes.offlineMode', 'notes.offlineDescription'];
  assert.match(html, /class="notes-local-status" role="status" aria-live="polite"/);
  assert.match(html, /data-i18n="notes.offlineMode"/);
  assert.match(html, /data-i18n="notes.offlineDescription"/);
  for (const key of keys) assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), key);

  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const key of keys) assert.equal(typeof pack.translations[key], 'string', locale + ' must translate ' + key);
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack remains valid');
  }
});


test('Notes schedules local page reminders through a sender-checked native notification bridge', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const main = read('src/main.js');
  const preload = read('src/preload.js');
  const service = read('src/notes-service.js');
  const scheduler = read('src/notes-reminders.js');
  const languageService = require('../src/language-service');

  assert.ok(html.includes('id="notes-page-reminder" type="datetime-local"'));
  assert.ok(html.includes('id="notes-clear-reminder"'));
  assert.ok(app.includes("setPageReminder(notebook,page.id,reminderAt,'local-owner')"));
  assert.ok(app.includes('syncNotesReminders(true)'));
  assert.ok(app.includes('function collectNotesReminders()'));
  assert.ok(main.includes("ipcMain.handle('notes:reminders:sync'"));
  assert.ok(main.includes('senderIsMain(event)'));
  assert.ok(main.includes('new Notification('));
  assert.ok(preload.includes("syncNotesReminders: (reminders) => ipcRenderer.invoke('notes:reminders:sync', reminders)"));
  assert.ok(service.includes('function setPageReminder('));
  assert.ok(scheduler.includes('MAX_NOTES_REMINDERS = 5000'));
  for (const key of ['notes.pageReminder', 'notes.clearReminder', 'notes.reminderNone', 'notes.reminderUnavailable']) {
    assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), 'missing translation key: ' + key);
  }
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    assert.equal(typeof pack.translations['notes.reminderUnavailable'], 'string', locale + ' reminder translations missing');
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack remains valid');
  }
});


test('Notes creates pages from the selected built-in template and keeps subpages blank', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const templateSource = read('src/notes-page-templates.js');
  const templates = require('../src/notes-page-templates');
  const languageService = require('../src/language-service');

  assert.ok(html.includes('id="notes-page-template"'));
  for (const id of ['blank', 'meeting', 'project', 'study']) {
    assert.ok(html.includes('value="' + id + '"'), 'missing page template option: ' + id);
  }
  assert.ok(html.indexOf('src="notes-page-templates.js"') < html.indexOf('src="app.js"'));
  assert.ok(app.includes("getPageTemplate(parentPageId ? 'blank' : templateId)"));
  assert.ok(app.includes("createNotesPage(null,$('notes-page-template').value)"));
  assert.ok(templateSource.includes('function getPageTemplate('));
  const templateIds = templates.listPageTemplates().map(item => item.id);
  assert.deepEqual(templateIds.slice(0, 4), ['blank', 'meeting', 'project', 'study']);
  assert.equal(new Set(templateIds).size, templateIds.length);
  const picker = /<select id="notes-page-template"[\s\S]*?<\/select>/.exec(html)[0];
  assert.deepEqual([...picker.matchAll(/<option value="([^"]+)"/g)].map(match => match[1]).sort(), [...templateIds].sort());
  for (const key of ['notes.pageTemplate', 'notes.templateBlank', 'notes.templateMeeting', 'notes.templateProject', 'notes.templateStudy']) {
    assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), 'missing template translation contract: ' + key);
  }
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    assert.equal(typeof pack.translations['notes.templateStudy'], 'string', locale + ' template translation missing');
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack remains valid');
  }
});


test('Notes applies only the approved local page background presets', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const service = read('src/notes-service.js');
  const languageService = require('../src/language-service');

  assert.ok(html.includes('id="notes-page-background"'));
  for (const color of ['#ffffff', '#f6f8fb', '#fff8e8', '#edf6ff', '#eef8f0', '#f7f0ff']) {
    assert.ok(html.includes('value="' + color + '"'), 'missing page background option: ' + color);
  }
  assert.ok(app.includes("setPageBackground(notebook,page.id,$('notes-page-background').value,'local-owner')"));
  assert.ok(app.includes("$('notes-editor').style.backgroundColor = page.backgroundColor || '#ffffff'"));
  assert.ok(service.includes("PAGE_BACKGROUNDS = Object.freeze(['#ffffff', '#f6f8fb', '#fff8e8', '#edf6ff', '#eef8f0', '#f7f0ff'])"));
  for (const key of ['notes.pageBackground', 'notes.backgroundWhite', 'notes.backgroundMist', 'notes.backgroundCream', 'notes.backgroundSky', 'notes.backgroundMint', 'notes.backgroundLilac']) {
    assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), 'missing background translation key: ' + key);
  }
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const key of ['notes.pageBackground', 'notes.backgroundWhite', 'notes.backgroundLilac']) {
      assert.equal(typeof pack.translations[key], 'string', locale + ' missing ' + key);
    }
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack remains valid');
  }
});


test('Notes loads and inserts safe offline equations with accessible semantics', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const equations = read('src/notes-equations.js');
  const css = read('src/styles.css');
  const languageService = require('../src/language-service');
  const formatterIndex = html.indexOf('<script src="notes-equations.js"></script>');
  const editorIndex = html.indexOf('<script src="notes-equation-editor.js"></script>');
  const rendererIndex = html.indexOf('<script src="app.js"></script>');

  assert.ok(formatterIndex >= 0, 'the local equation formatter must be loaded');
  assert.ok(editorIndex > formatterIndex, 'the local equation editor helper must load after the equation formatter');
  assert.ok(rendererIndex > editorIndex, 'the equation editor helper must load before the Notes renderer');
  assert.match(app, /BrightdeskNotesEquationEditor\.insertToken/);
  assert.match(app, /function insertNotesEquation\(/);
  assert.match(app, /BrightdeskNotesEquations\.formatLinearEquation/);
  assert.match(app, /addButton\(insert, t\('notes\.insertEquation'\), insertNotesEquation\)/);
  assert.match(app, /child\.getAttribute\('class'\) === 'notes-equation'/);
  assert.match(app, /child\.setAttribute\('contenteditable', 'false'\)/);
  assert.match(app, /function isSafeNotesEquationChild\(/);
  assert.match(app, /SAFE_NOTES_EQUATION_SPAN_CLASSES/);
  assert.match(app, /budget\.textCharacters <= 500/);
  assert.match(app, /budget\.nodes > 100/);
  assert.match(app, /node\.nodeType === Node\.TEXT_NODE/);
  assert.match(app, /SAFE_NOTES_EQUATION_SPAN_CLASSES\.has\(className\)/);
  assert.match(equations, /MAX_EQUATION_LENGTH = 500/);
  assert.match(equations, /MAX_EQUATION_NESTING = 8/);
  assert.match(equations, /function isValidEquationSource\(/);
  for (const structure of [
    'notes-equation-fraction',
    'notes-equation-numerator',
    'notes-equation-denominator',
    'notes-equation-root',
    'notes-equation-radical',
    'notes-equation-radicand',
    'notes-equation-text'
  ]) {
    assert.ok(app.includes("'" + structure + "'"), 'sanitiser must allow only safe equation structure: ' + structure);
    assert.ok(css.includes('.notes-rich-editor .' + structure), 'missing equation style: ' + structure);
  }
  assert.match(css, /\.notes-rich-editor \.notes-equation/);

  const equationKeys = ['notes.insertEquation', 'notes.equationPrompt', 'notes.equationLabel'];
  for (const key of equationKeys) {
    assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), `missing Notes translation contract key: ${key}`);
  }
  for (const language of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read(`src/languages/${language}.json`));
    for (const key of equationKeys) {
      assert.equal(typeof pack.translations[key], 'string', `${language} is missing ${key}`);
    }
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), `${language} language pack must remain valid`);
  }
});


test('Notes prints only the saved current page through the native system print dialog', () => {
  const app = read('src/app.js');
  const css = read('src/styles.css');
  const languageService = require('../src/language-service');

  assert.match(app, /function printNotesPage\(/);
  assert.match(app, /function printNotesPage\(\)[\s\S]*?saveActiveNotesPage\(\)[\s\S]*?printing-notes-page[\s\S]*?window\.print\(\)/);
  assert.match(app, /addButton\(note, t\('notes\.printPage'\), printNotesPage\)/);
  assert.match(css, /body\.printing-notes-page \.notes-sidebar/);
  assert.match(css, /body\.printing-notes-page #notes-editor/);
  assert.match(css, /body\.printing-notes-page \.notes-attachments-panel/);
  assert.match(css, /body\.printing-notes-page \.notes-page-actions/);
  assert.ok(languageService.BASE_TRANSLATION_KEYS.includes('notes.printPage'));
  assert.match(css, /body\.printing-notes-page #notes-wrap/);
  assert.match(css, /body\.printing-notes-page #notes-location-label/);

  for (const language of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read(`src/languages/${language}.json`));
    assert.equal(typeof pack.translations['notes.printPage'], 'string', `${language} is missing notes.printPage`);
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), `${language} language pack must remain valid`);
  }
});


test('Notes places pen, selection, ink and shape commands in a dedicated Draw ribbon tab', () => {
  const app = read('src/app.js');
  const languageService = require('../src/language-service');

  assert.match(app, /notes: \['home', 'insert', 'draw', 'layout', 'review', 'view'\]/);
  const notesSection = app.slice(app.indexOf("  } else if (app === 'notes') {"));
  const drawBranch = notesSection.match(/} else if \(tab === 'draw'\) \{([\s\S]*?)\n    } else if \(tab === 'layout'\)/);
  assert.ok(drawBranch, 'Notes must render a dedicated Draw tab');
  const insertBranch = notesSection.match(/} else if \(tab === 'insert'\) \{([\s\S]*?)\n    } else if \(tab === 'draw'\)/);
  assert.ok(insertBranch, 'Insert and Draw commands must have separate tab branches');

  for (const feature of [
    "state.notesInkOpen ? 'Close drawing' : 'Draw'",
    "t('notes.eraser')",
    "t('notes.lassoSelect')",
    "t('notes.clearSelection')",
    "transformSelectedNotesInk('scale'",
    "transformSelectedNotesInk('rotate'",
    'removeLastInkStroke',
    'clearInkStrokes',
    'addNotesShape(shape)'
  ]) {
    assert.ok(drawBranch[1].includes(feature), 'Draw tab is missing ' + feature);
  }

  assert.doesNotMatch(insertBranch[1], /notes\.eraser|notes\.lassoSelect|notes\.clearSelection|transformSelectedNotesInk|removeLastInkStroke|clearInkStrokes|addNotesShape/);
  assert.ok(languageService.BASE_TRANSLATION_KEYS.includes('ribbon.draw'));
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    assert.equal(typeof pack.translations['ribbon.draw'], 'string', locale + ' is missing ribbon.draw');
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack remains valid');
  }
});

test('Notes provides local proofing controls in its Review ribbon', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const main = read('src/main.js');
  const dictionaryService = read('src/dictionary-service.js');
  const languageService = require('../src/language-service');
  assert.match(html, /id="notes-editor"[^>]*spellcheck="true"/);
  assert.match(app, /notes: \['home', 'insert', 'draw', 'layout', 'review', 'view'\]/);
  assert.match(app, /else if \(tab === 'review'\)[\s\S]*?notesEditor\.spellcheck = !notesEditor\.spellcheck/);
  assert.match(app, /currentDocumentText\(\)/);
  assert.match(app, /state\.app === 'notes'\) setStatus/);
  assert.match(app, /notes\.checkWithDictionary/);
  assert.match(app, /spellCheckButton\.setAttribute\('aria-pressed', String\(notesEditor\.spellcheck\)\)/);
  assert.match(app, /const count = \(currentDocumentText\(\)\.trim\(\)\.match\(/);
  assert.match(app, /function currentDocumentText\(\)[\s\S]*?state\.app === 'notes'\) return \$\('notes-editor'\)\.innerText/);
  assert.match(main, /ipcMain\.handle\('dictionaries:check'[\s\S]*?dictionaryService\.checkText\(payload\.locale, payload\.text\)/);
  assert.match(dictionaryService, /async checkText\(locale, text\)/);
  assert.match(dictionaryService, /MAX_TEXT_LENGTH = 200_000/);

  const keys = ['notes.spellCheckOn', 'notes.spellCheckOff', 'notes.checkWithDictionary'];
  for (const key of keys) {
    assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), `missing Notes translation contract key: ${key}`);
  }
  for (const language of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read(`src/languages/${language}.json`));
    for (const key of keys) {
      assert.equal(typeof pack.translations[key], 'string', `${language} is missing ${key}`);
    }
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), `${language} language pack must remain valid`);
  }
});


test('Notes previews TXT, Markdown, CSV and JSON attachments as safe bounded plain text', () => {
  const app = read('src/app.js');
  const main = read('src/main.js');
  const preload = read('src/preload.js');
  const store = read('src/notes-attachment-store.js');
  const languageService = require('../src/language-service');

  assert.match(app, /function isPreviewableNotesText\(/);
  assert.match(app, /previewNoteAttachmentText\(attachment\)/);
  assert.match(app, /textPreview\.textContent = result\.text/);
  assert.match(app, /preview\.setAttribute\('role', 'region'\)/);
  assert.match(app, /preview\.setAttribute\('aria-label'/);
  assert.match(app, /result\.text\.length > 20_000/);
  assert.match(main, /ipcMain\.handle\('notes:attachment:preview-text'[\s\S]*?readTextPreview\(metadata\)/);
  assert.match(preload, /previewNoteAttachmentText: \(metadata\) => ipcRenderer\.invoke\('notes:attachment:preview-text', metadata\)/);
  assert.match(store, /MAX_TEXT_PREVIEW_CHARS = 20_000/);
  assert.match(store, /async function readTextPreview\(metadata\)/);
  assert.match(store, /readTextForSearch\(metadata\)/);
  assert.ok(languageService.BASE_TRANSLATION_KEYS.includes('notes.previewText'));
  assert.ok(languageService.BASE_TRANSLATION_KEYS.includes('notes.previewTextTruncated'));

  for (const language of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read(`src/languages/${language}.json`));
    for (const key of ['notes.previewText', 'notes.previewTextTruncated']) {
      assert.equal(typeof pack.translations[key], 'string', `${language} is missing ${key}`);
    }
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), `${language} language pack must remain valid`);
  }
});

test('Notes provides fixed offline paper patterns with accessible translated labels', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const service = read('src/notes-service.js');
  const languageService = require('../src/language-service');
  const keys = [
    'notes.pagePattern',
    'notes.patternNone',
    'notes.patternDotsSmall',
    'notes.patternDotsMedium',
    'notes.patternDotsLarge',
    'notes.patternDotsTriangle'
  ];

  assert.ok(html.includes('id="notes-page-pattern"'));
  for (const pattern of ['none', 'dots-small', 'dots-medium', 'dots-large', 'dots-triangle']) {
    assert.ok(html.includes('value="' + pattern + '"'), 'missing paper pattern option: ' + pattern);
  }
  assert.ok(app.includes("setPageBackgroundPattern(notebook,page.id,$('notes-page-pattern').value,'local-owner')"));
  assert.match(app, /notes-editor'\)\.dataset\.backgroundPattern\s*=\s*page\.backgroundPattern/);
  const patterns = require('../src/notes-service').PAGE_BACKGROUND_PATTERNS;
  assert.ok(Object.isFrozen(patterns));
  assert.deepEqual(patterns.slice(0, 5), ['none', 'dots-small', 'dots-medium', 'dots-large', 'dots-triangle']);
  for (const pattern of patterns) assert.ok(html.includes(`<option value="${pattern}"`), 'missing paper pattern option: ' + pattern);
  for (const key of keys) {
    assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), 'missing paper pattern translation key: ' + key);
  }
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const key of keys) assert.equal(typeof pack.translations[key], 'string', locale + ' missing ' + key);
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack remains valid');
  }
  const css = read('src/styles.css');
  for (const pattern of patterns.slice(1)) {
    const group = pattern.slice(0, pattern.indexOf('-') + 1);
    assert.ok(css.includes(`data-background-pattern="${pattern}"`) || css.includes(`data-background-pattern^="${group}"`), 'missing paper pattern style: ' + pattern);
  }
});

test('Notes supports a safe, accessible movable and resizable page canvas', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const css = read('src/styles.css');
  const canvas = read('src/notes-canvas.js');
  const languageService = require('../src/language-service');
  const canvasScript = html.indexOf('src="notes-canvas.js"');
  const appScript = html.indexOf('src="app.js"');

  assert.ok(canvasScript >= 0 && canvasScript < appScript, 'canvas geometry must load before the Notes app');
  assert.match(app, /function addNotesCanvasBlock\(/);
  assert.match(app, /function returnNotesCanvasToFlow\(/);
  assert.match(app, /function bindNotesCanvasMove\(/);
  assert.match(app, /function bindNotesCanvasResize\(/);
  assert.match(app, /safeHtml\(page\.content, true\)/, 'saved canvas wrappers must survive reopening');
  assert.match(app, /safeHtml\(storedCopy\.innerHTML, true\)/, 'canvas wrapper geometry must be saved');
  assert.match(app, /data-notes-canvas-ui/);
  assert.match(app, /data-notes-canvas-block/);
  assert.match(app, /setPointerCapture/);
  assert.match(app, /aria-keyshortcuts/);
  assert.match(app, /editor\.contentEditable = blocks\.length \? 'false' : 'true'/);
  assert.match(app, /state\.notesCanvasCaretRange = range\.cloneRange\(\)/);
  assert.match(app, /focusNotesCanvasSelection\(editor\)/);
  assert.match(app, /notes\.addContainer/);
  assert.match(app, /notes\.returnToText/);
  assert.match(canvas, /MAX_CANVAS_BLOCKS = 100/);
  assert.match(css, /\.notes-rich-editor\.notes-canvas-layout/);
  assert.match(css, /\.notes-canvas-resize/);
  assert.match(css, /\.notes-canvas-move:focus-visible/);

  const keys = [
    'notes.addContainer',
    'notes.returnToText',
    'notes.canvasContainer',
    'notes.moveContainer',
    'notes.resizeContainer',
    'notes.canvasLimit'
  ];
  for (const key of keys) assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), 'missing translation key: ' + key);
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const key of keys) assert.equal(typeof pack.translations[key], 'string', locale + ' missing ' + key);
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack remains valid');
  }
});

test('Notes adds offline geometric shapes through the existing permission-checked ink service', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const shapes = read('vendor-notecraft/notes-shapes.js');
  const languageService = require('../src/language-service');
  const shapeScript = html.indexOf('src="../vendor-notecraft/notes-shapes.js"');
  const appScript = html.indexOf('src="app.js"');

  assert.ok(shapeScript >= 0 && shapeScript < appScript, 'shape geometry must load before app.js');
  assert.match(app, /function addNotesShape\(/);
  assert.match(app, /BrightdeskNotesShapes\.createShapePoints/);
  assert.match(app, /BrightdeskNotesService\.addInkStroke/);
  for (const type of ['rectangle', 'ellipse', 'triangle', 'diamond', 'line', 'arrow']) {
    assert.ok(shapes.includes("'" + type + "'"), 'missing shape geometry: ' + type);
  }
  const keys = [
    'notes.shapes',
    'notes.shapeRectangle',
    'notes.shapeEllipse',
    'notes.shapeTriangle',
    'notes.shapeDiamond',
    'notes.shapeLine',
    'notes.shapeArrow',
    'notes.shapeAdded'
  ];
  for (const key of keys) assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), 'missing shape translation contract: ' + key);
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const key of keys) assert.equal(typeof pack.translations[key], 'string', locale + ' missing ' + key);
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack remains valid');
  }
});



test('Notes offers a bounded read-only page source inspector with translated accessible controls', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const css = read('src/styles.css');
  const languageService = require('../src/language-service');
  const pageSource = require('../src/notes-page-source');

  assert.match(html, /id="notes-view-source"/);
  assert.match(html, /<dialog id="notes-source-dialog"/);
  assert.match(html, /id="notes-source-content"[^>]*readonly/);
  assert.match(html, /aria-describedby="notes-source-description notes-source-truncated"/);
  assert.ok(html.indexOf('src="notes-page-source.js"') < html.indexOf('src="app.js"'));
  assert.match(app, /function renderNotesPageSource\(/);
  assert.match(app, /BrightdeskNotesPageSource\.createNotesPageSourceSnapshot/);
  assert.match(app, /BrightdeskNotesPageSource\.formatNotesPageSource/);
  assert.match(app, /output\.value =/);
  assert.match(app, /dialog\.showModal\(\)/);
  assert.match(app, /notes-view-source'\)\.addEventListener\('click',renderNotesPageSource\)/);

  const start = app.indexOf('function renderNotesPageSource()');
  const end = app.indexOf('function renderNotesVersions()', start);
  const sourceHandler = app.slice(start, end);
  assert.doesNotMatch(sourceHandler, /saveActiveNotesPage\(|persist\(/, 'opening the source view must not modify saved notes');

  assert.equal(pageSource.MAX_PAGE_SOURCE_CONTENT_CHARS, 100_000);
  assert.match(css, /\.notes-source-dialog/);
  assert.match(css, /#notes-source-content:focus-visible/);
  assert.match(css, /\.notes-source-truncated\[hidden\]/);

  const keys = [
    'notes.viewSource',
    'notes.pageSourceTitle',
    'notes.pageSourceDescription',
    'notes.pageSourceContent',
    'notes.pageSourceClose',
    'notes.pageSourceTruncated'
  ];
  for (const key of keys) {
    assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), 'missing page source translation key: ' + key);
  }
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const key of keys) {
      assert.equal(typeof pack.translations[key], 'string', locale + ' missing ' + key);
    }
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack must remain valid');
  }
});


test('Notes inserts, saves, previews and edits validated offline diagrams and charts', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const diagrams = read('src/notes-diagrams.js');
  const css = read('src/styles.css');
  const languageService = require('../src/language-service');

  assert.ok(html.indexOf('src="notes-diagrams.js"') >= 0);
  assert.ok(html.indexOf('src="notes-diagrams.js"') < html.indexOf('src="app.js"'));
  assert.match(app, /function insertNotesDiagram\(/);
  assert.match(app, /function editNotesDiagramSource\(/);
  assert.match(app, /BrightdeskNotesDiagrams\.parseDiagramSource/);
  assert.match(app, /BrightdeskNotesDiagrams\.renderStoredDiagrams/);
  assert.match(app, /data-diagram-type=/);
  assert.match(app, /data-notes-diagram-render="1"/);
  assert.match(app, /notes\.insertDiagramChart/);

  const sanitizerStart = app.indexOf('function safeHtml(');
  const sanitizerEnd = app.indexOf('function letter(', sanitizerStart);
  const sanitizer = app.slice(sanitizerStart, sanitizerEnd);
  assert.match(sanitizer, /isNotesDiagramSource/);
  assert.match(sanitizer, /'sequence'/);
  assert.match(sanitizer, /'mindmap'/);
  assert.match(sanitizer, /'class'/);
  assert.match(sanitizer, /'er'/);
  assert.match(sanitizer, /'state'/);
  assert.match(sanitizer, /'gantt'/);
  assert.match(sanitizer, /'mindmap'/);
  assert.match(sanitizer, /parseDiagramSource\(child\.textContent/);
  assert.match(sanitizer, /data-diagram-type/);

  const saveStart = app.indexOf('function saveActiveNotesPage()');
  const saveEnd = app.indexOf('function handleNotesPaste(', saveStart);
  const save = app.slice(saveStart, saveEnd);
  assert.match(save, /storedCopy\.querySelectorAll\('\[data-notes-diagram-render="1"\]'\)/);
  assert.match(save, /safeHtml\(storedCopy\.innerHTML, true\)/);

  assert.match(diagrams, /documentRef\.createElementNS/);
  assert.match(diagrams, /node\.textContent = String\(text\)/);
  assert.match(diagrams, /MAX_DIAGRAM_SOURCE_CHARS = 4000/);
  assert.match(css, /\.notes-diagram-preview/);
  assert.match(css, /\.notes-diagram-source/);
  assert.match(css, /\.notes-diagram-svg\.notes-diagram-flowchart/);
  assert.match(css, /\.notes-diagram-svg\.notes-diagram-sequence/);
  assert.match(css, /\.notes-diagram-svg\.notes-diagram-mindmap/);
  assert.match(css, /\.notes-diagram-svg\.notes-diagram-er/);
  assert.match(css, /\.notes-diagram-svg\.notes-diagram-state/);
  assert.match(css, /\.notes-diagram-svg\.notes-diagram-gantt/);

  const keys = [
    'notes.insertDiagramChart',
    'notes.diagramSourcePrompt',
    'notes.diagramAdded',
    'notes.editDiagramSource',
    'notes.diagramUpdated'
  ];
  for (const key of keys) assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), 'missing Notes translation contract key: ' + key);
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const key of keys) assert.equal(typeof pack.translations[key], 'string', locale + ' missing ' + key);
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack must remain valid');
  }
});


test('Notes prints rendered diagram graphics without diagram source or edit controls', () => {
  const css = read('src/styles.css');
  const printStart = css.indexOf('@media print {');
  const printEnd = css.indexOf('\n}', printStart);
  const printRules = css.slice(printStart, printEnd);

  assert.ok(printStart >= 0);
  assert.match(printRules, /body\.printing-notes-page \.notes-diagram-source/);
  assert.match(printRules, /body\.printing-notes-page \.notes-diagram-edit-source/);
  assert.match(printRules, /body\.printing-notes-page \.notes-diagram-preview/);
  assert.match(printRules, /body\.printing-notes-page \.notes-diagram-svg/);
  assert.match(printRules, /break-inside:\s*avoid/);
});


test('Notes export retains validated diagram source but excludes generated SVG previews', () => {
  const app = read('src/app.js');
  const start = app.indexOf('function exportPayload()');
  const end = app.indexOf('async function exportCurrent()', start);
  const exportFunction = app.slice(start, end);

  assert.match(exportFunction, /notesEditorCopy\.querySelectorAll\('\[data-notes-diagram-render="1"\]'\)/);
  assert.match(exportFunction, /safeHtml\(notesEditorCopy\.innerHTML, true\)/);
  assert.match(exportFunction, /html:\s*notesHtml/);
  assert.match(exportFunction, /notebooks:\s*getNotesWorkspace\(\)\.notebooks/);
});


test('Notes supports lasso selection, grouped stroke movement and permission-checked saving', () => {
  const app = read('src/app.js');
  const canvas = read('src/notes-canvas.js');
  const service = read('src/notes-service.js');
  const languageService = require('../src/language-service');

  assert.match(app, /notesInkSelectionMode: false/);
  assert.match(app, /notesInkSelectedStrokeIndices: \[\]/);
  assert.match(app, /function drawInkSelectionLasso\(/);
  assert.match(app, /function startNotesInk\(/);
  assert.match(app, /function continueNotesInk\(/);
  assert.match(app, /function finishNotesInk\(/);
  assert.match(app, /function moveSelectedNotesInkByPixels\(/);
  assert.match(app, /function transformSelectedNotesInk\(/);
  assert.match(app, /BrightdeskNotesCanvas\.scaleStrokes/);
  assert.match(app, /BrightdeskNotesCanvas\.rotateStrokes/);
  assert.match(app, /id = 'notes-ink-scale-up'/);
  assert.match(app, /id = 'notes-ink-scale-down'/);
  assert.match(app, /id = 'notes-ink-rotate-left'/);
  assert.match(app, /id = 'notes-ink-rotate-right'/);
  assert.match(app, /function handleNotesInkKeydown\(/);
  assert.match(app, /ArrowLeft[\s\S]*ArrowRight[\s\S]*ArrowUp[\s\S]*ArrowDown/);
  assert.match(app, /function cancelNotesInkPointer\(/);
  assert.match(app, /addEventListener\('pointercancel',cancelNotesInkPointer\)/);
  assert.match(app, /addEventListener\('keydown',handleNotesInkKeydown\)/);
  assert.match(app, /BrightdeskNotesCanvas\.selectStrokesInPolygon/);
  assert.match(app, /BrightdeskNotesCanvas\.translateStrokes/);
  assert.match(app, /BrightdeskNotesService\.updateInkStrokePoints/);
  assert.match(app, /notes\.lassoSelect/);
  assert.match(app, /notes\.clearSelection/);

  assert.match(canvas, /function selectStrokesInPolygon\(/);
  assert.match(canvas, /function translateStrokes\(/);
  assert.match(canvas, /function scaleStrokes\(/);
  assert.match(canvas, /function rotateStrokes\(/);
  assert.match(service, /function updateInkStrokePoints\(/);
  assert.match(service, /can\(notebook, actorId, 'edit', \{ type: 'page', id: pageId \}\)/);
  assert.match(service, /Moved ink coordinates must be between 0 and 1/);

  const keys = [
    'notes.lassoCanvasLabel',
    'notes.lassoHint',
    'notes.inkMoveHint',
    'notes.lassoSelect',
    'notes.clearSelection',
    'notes.inkSelected',
    'notes.noInkSelection',
    'notes.lassoLimit',
    'notes.inkMoved',
    'notes.inkMoveCancelled',
    'notes.inkScaleUp',
    'notes.inkScaleDown',
    'notes.inkRotateLeft',
    'notes.inkRotateRight',
    'notes.inkTransformed',
    'notes.inkTransformNoChange'
  ];
  for (const key of keys) assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), 'missing lasso translation key: ' + key);
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const key of keys) assert.equal(typeof pack.translations[key], 'string', locale + ' missing ' + key);
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack must remain valid');
  }
});


test('Notes provides an accessible visual equation composer with safe live preview', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const css = read('src/styles.css');
  const languageService = require('../src/language-service');

  assert.match(html, /<dialog[^>]*id="notes-equation-dialog"/);
  for (const id of [
    'notes-equation-source',
    'notes-equation-preview',
    'notes-equation-error',
    'notes-equation-cancel',
    'notes-equation-insert'
  ]) {
    assert.ok(html.includes('id="' + id + '"'), 'missing equation composer element: ' + id);
  }
  assert.ok((html.match(/data-equation-token=/g) || []).length >= 8, 'equation structure and symbol tools must be available');
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /role="alert"/);

  assert.match(app, /function openNotesEquationEditor\(/);
  assert.match(app, /function updateNotesEquationPreview\(/);
  assert.match(app, /function insertNotesEquationToken\(/);
  assert.match(app, /function commitNotesEquation\(/);
  assert.match(app, /dialog\.showModal\(\)/);
  assert.match(app, /BrightdeskNotesEquations\.formatLinearEquation/);
  assert.match(app, /preview\.innerHTML = html/);
  assert.match(app, /function insertNotesEquation\(/);

  assert.match(css, /\.notes-equation-dialog/);
  assert.match(css, /\.notes-equation-preview/);
  assert.match(css, /\.notes-equation-tools/);

  const keys = [
    'notes.equationComposerTitle',
    'notes.equationComposerHelp',
    'notes.equationSourceLabel',
    'notes.equationToolsLabel',
    'notes.equationPreviewLabel',
    'notes.equationFraction',
    'notes.equationRoot',
    'notes.equationPower',
    'notes.equationSubscript',
    'notes.equationAlpha',
    'notes.equationPi',
    'notes.equationSum',
    'notes.equationIntegral',
    'notes.equationTimes',
    'notes.equationLessEqual',
    'notes.equationInfinity',
    'notes.equationInsert',
    'notes.equationCancel'
  ];
  for (const key of keys) {
    assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), 'missing equation composer translation key: ' + key);
  }
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const key of keys) assert.equal(typeof pack.translations[key], 'string', locale + ' missing ' + key);
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack must remain valid');
  }
});


test('Notes imports and exports Markdown pages locally without replacing notebook data', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const markdown = read('src/notes-markdown.js');
  const languageService = require('../src/language-service');
  const markdownIndex = html.indexOf('<script src="notes-markdown.js"></script>');
  const rendererIndex = html.indexOf('<script src="app.js"></script>');

  assert.ok(markdownIndex >= 0, 'the Markdown converter must be loaded locally');
  assert.ok(rendererIndex > markdownIndex, 'the Markdown converter must load before the Notes renderer');
  assert.match(markdown, /function markdownToHtml\(/);
  assert.match(markdown, /function htmlToMarkdown\(/);
  assert.match(app, /async function importNotesMarkdownFile\(/);
  assert.match(app, /async function exportNotesMarkdownFile\(/);
  assert.match(app, /BrightdeskNotesMarkdown\.markdownToHtml/);
  assert.match(app, /BrightdeskNotesMarkdown\.htmlToMarkdown/);
  assert.match(app, /new TextDecoder\('utf-8', \{ fatal: true \}\)/);
  assert.match(app, /BrightdeskNotesService\.createPage/);
  assert.match(app, /importedContent = safeHtml\(restoreNotesMarkdownDiagrams\(markdownHtml\)\)/);
  assert.match(app, /confirm\(/);
  assert.match(app, /window\.brightdesk\.exportFile\(\{ kind: 'notes', title, text: markdown \}\)/);
  assert.match(app, /notes-markdown-file/);
  assert.match(html, /id="notes-import-markdown"/);
  assert.match(html, /id="notes-export-markdown"/);
  assert.match(html, /id="notes-markdown-file"/);
  assert.match(html, /accept="\.md,\.markdown,[^"]*text\/markdown/);

  const keys = [
    'notes.importMarkdown',
    'notes.exportMarkdown',
    'notes.markdownImportPrompt',
    'notes.markdownImported',
    'notes.markdownExported',
    'notes.markdownImportFailed'
  ];
  for (const key of keys) {
    assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), 'missing Markdown translation key: ' + key);
  }
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const key of keys) assert.equal(typeof pack.translations[key], 'string', locale + ' missing ' + key);
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack must remain valid');
  }
});


test('Notes restores validated Brightdesk diagram fences when importing Markdown pages', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  assert.ok(html.indexOf('notes-diagrams.js') < html.indexOf('app.js'), 'the local diagram parser must load before the Notes renderer');
  assert.match(app, /function restoreNotesMarkdownDiagrams\(/);
  assert.match(app, /querySelectorAll\('pre > code\.language-brightdesk-diagram'\)/);
  assert.match(app, /BrightdeskNotesDiagrams\.parseDiagramSource/);
  assert.match(app, /data-notes-diagram/);
  assert.match(app, /data-diagram-type/);
  assert.match(app, /notes-diagram-source/);
  assert.match(app, /restoreNotesMarkdownDiagrams\(markdownHtml\)/);
  assert.match(app, /renderStoredDiagrams/);
});


test('Notes exposes cancellation for an active OneNote inspection and cleans temporary staging', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const main = read('src/main.js');
  const preload = read('src/preload.js');
  const staging = read('src/notes-onenote-staging.js');
  const helper = read('src/notes-onenote-helper.js');
  assert.match(html, /id="notes-cancel-onenote"/);
  assert.match(html, /data-i18n="notes\.cancelOneNoteImport"/);
  assert.match(html, /data-i18n-aria-label="notes\.cancelOneNoteImport"/);
  assert.match(app, /function cancelNotesOneNoteImport\(/);
  assert.match(app, /window\.brightdesk\.cancelOneNoteImport\?\.\(\)/);
  assert.match(main, /ipcMain\.handle\('notes:onenote:cancel'/);
  assert.match(main, /controller\.abort\(\)/);
  assert.match(main, /signal: controller\.signal/);
  assert.match(preload, /cancelOneNoteImport: \(\) => ipcRenderer\.invoke\('notes:onenote:cancel'\)/);
  assert.match(staging, /throwIfAborted\(options\.signal\)/);
  assert.match(helper, /error\.name = 'AbortError'/);
});


test('Notes exports a local OneNote notebook through the native writer with an explicit acceptance caveat', () => {
  const app = read('src/app.js');
  const html = read('src/index.html');
  const exporter = read('src/notes-onenote-export.js');
  const main = read('src/main.js');
  const preload = read('src/preload.js');
  const runtime = read('src/notes-onenote-export-runtime.js');
  const helper = read('src/notes-onenote-helper.js');
  const languageService = require('../src/language-service');
  const keys = [
    'notes.previewOneNoteExport',
    'notes.oneNoteExportPreviewTitle',
    'notes.oneNoteExportPreviewStats',
    'notes.oneNoteExportNotReady',
    'notes.oneNoteExportWarningList',
    'notes.oneNoteExportPreviewReady',
    'notes.oneNoteExportPreviewFailed',
    'notes.oneNoteExportNativeValidation',
    'notes.exportToOneNote',
    'notes.cancelOneNoteExport',
    'notes.oneNoteExportConfirmPrompt',
    'notes.oneNoteExportAcceptanceNote',
    'notes.oneNoteExportValidating',
    'notes.oneNoteExportProgress',
    'notes.oneNoteExportCancelling',
    'notes.oneNoteExportCancelled',
    'notes.oneNoteExportComplete',
    'notes.oneNoteExportFailed'
  ];

  assert.match(html, /id="notes-preview-onenote-export"[^>]*data-i18n="notes\.previewOneNoteExport"/);
  assert.match(html, /id="notes-export-onenote"[^>]*data-i18n="notes\.exportToOneNote"/);
  assert.match(html, /id="notes-cancel-onenote-export"[^>]*data-i18n="notes\.cancelOneNoteExport"/);
  assert.ok(html.includes('notes-onenote-export.js'));
  assert.match(exporter, /window\.BrightdeskNotesOneNoteExport\s*=/);
  assert.match(app, /async function previewNotesOneNoteExport\(\)/);
  assert.match(app, /BrightdeskNotesOneNoteExport/);
  assert.ok(app.includes('exporter?.createOneNoteExportManifest'));
  assert.ok(app.includes('exporter?.serialiseOneNoteExportManifest'));
  assert.ok(app.includes('await window.brightdesk.validateOneNoteExportManifest(manifest)'));
  assert.match(app, /notes\.oneNoteExportNotReady/);
  assert.ok(main.includes("ipcMain.handle('notes:onenote:validate-export-manifest'"));
  assert.ok(main.includes("ipcMain.handle('notes:onenote:export'"));
  assert.ok(main.includes("ipcMain.handle('notes:onenote:cancel-export'"));
  const exportHandlerStart = main.indexOf("ipcMain.handle('notes:onenote:export'");
  const exportHandlerEnd = main.indexOf("ipcMain.handle('notes:onenote:cancel-export'", exportHandlerStart);
  const exportHandler = main.slice(exportHandlerStart, exportHandlerEnd);
  assert.ok(exportHandler.indexOf('activeOneNoteExports.set(senderId, controller)') < exportHandler.indexOf('dialog.showOpenDialog'));
  assert.match(exportHandler, /event\.sender\.once\('destroyed', onSenderDestroyed\)/);
  assert.match(exportHandler, /controller\.signal\.aborted \|\| selection\.canceled/);
  assert.ok(main.includes('writeOneNoteExportNotebook'));
  assert.ok(preload.includes("validateOneNoteExportManifest: manifest => ipcRenderer.invoke('notes:onenote:validate-export-manifest', manifest)"));
  assert.ok(preload.includes("exportOneNoteNotebook: manifest => ipcRenderer.invoke('notes:onenote:export', manifest)"));
  assert.ok(preload.includes("cancelOneNoteExport: () => ipcRenderer.invoke('notes:onenote:cancel-export')"));
  assert.ok(runtime.includes('runOneNoteHelper'));
  assert.ok(runtime.includes('finally'));
  assert.ok(helper.includes("'validate-export-manifest'"));
  assert.ok(helper.includes("'export-notebook'"));
  assert.match(app, /notes-preview-onenote-export'\)\.addEventListener/);
  assert.match(app, /async function exportNotesToOneNote\(\)/);
  assert.match(app, /window\.brightdesk\.exportOneNoteNotebook/);
  assert.match(app, /cancelNotesOneNoteExport/);
  assert.ok(app.includes("if (error?.name === 'AbortError')"));
  assert.ok(app.includes("setStatus(t('notes.oneNoteExportCancelled'))"));
  assert.match(app, /notes-export-onenote'\)\.addEventListener/);
  assert.match(app, /notes-cancel-onenote-export'\)\.addEventListener/);
  assert.ok(runtime.includes('async function writeOneNoteExportNotebook'));
  assert.ok(helper.includes("'export-notebook'"));

  for (const key of keys) assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), 'missing OneNote export preview translation: ' + key);
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const key of keys) assert.equal(typeof pack.translations[key], 'string', locale + ' is missing ' + key);
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack remains valid');
  }
});

test('OneNote helper preserves parsed notebook, section and group file identities', () => {
  const nativeHelper = read('vendor-onenote/src/main.rs');

  const sectionStart = nativeHelper.indexOf('fn section_value(');
  const groupStart = nativeHelper.indexOf('fn section_entries_value(');
  const notebookStart = nativeHelper.indexOf('Operation::InspectNotebook => {');
  assert.ok(sectionStart >= 0 && groupStart > sectionStart && notebookStart > groupStart);

  const sectionSerialiser = nativeHelper.slice(sectionStart, groupStart);
  const groupSerialiser = nativeHelper.slice(groupStart, nativeHelper.indexOf('fn run_export_manifest_validation(', groupStart));
  const notebookSerialiser = nativeHelper.slice(notebookStart, nativeHelper.indexOf('Operation::ValidateExportManifest', notebookStart));

  assert.match(sectionSerialiser, /"id": section\.file_identity\(\)\.to_string\(\)/);
  assert.match(groupSerialiser, /"id": group\.file_identity\(\)\.to_string\(\)/);
  assert.match(notebookSerialiser, /"id":\s*notebook\.file_identity\(\)\.to_string\(\)/);
  assert.doesNotMatch(sectionSerialiser, /Uuid::new_v4/);
  assert.doesNotMatch(groupSerialiser, /Uuid::new_v4/);
  assert.doesNotMatch(notebookSerialiser, /Uuid::new_v4/);
});

test('Notes imports OneNote sections and notebooks through a preview-first native helper bridge', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const main = read('src/main.js');
  const preload = read('src/preload.js');
  const helper = read('src/notes-onenote-helper.js');
  const runtime = read('src/notes-onenote-runtime.js');
  const importer = read('src/notes-onenote-import.js');
  const languageService = require('../src/language-service');

  assert.ok(html.includes('id="notes-import-onenote"'));
  assert.match(html, /notes-onenote-import\.js/);
  assert.ok(html.indexOf('notes-service.js') < html.indexOf('notes-onenote-import.js'));
  assert.ok(html.indexOf('notes-onenote-import.js') < html.indexOf('app.js'));

  assert.match(preload, /inspectOneNote: \(\) => ipcRenderer\.invoke\('notes:onenote:inspect'\)/);
  assert.match(main, /ipcMain\.handle\('notes:onenote:inspect'/);
  assert.match(main, /senderIsMain\(event\)/);
  assert.match(main, /extensions: \['one', 'onetoc2', 'onepkg'\]/);
  assert.match(main, /resolveOneNoteHelperPath/);
  assert.match(main, /inspectOneNoteFile/);
  assert.match(main, /app\.getPath\('temp'\)/);
  assert.match(main, /standaloneAppId !== 'notes'/);
  assert.match(helper, /shell: false/);
  assert.match(runtime, /finally/);
  assert.match(runtime, /prepared\?\.cleanup/);

  assert.match(app, /async function importNotesOneNote\(/);
  assert.match(app, /window\.brightdesk\.inspectOneNote\(\)/);
  assert.match(app, /BrightdeskNotesOneNoteImport\.createOneNoteImportPlan/);
  assert.match(app, /confirm\(/);
  assert.match(app, /warning\.pageTitle/);
  assert.match(app, /Page "/);
  assert.match(app, /BrightdeskNotesService\.validateNotesDocument/);
  assert.match(app, /state\.docs\.notes = stagedWorkspace/);
  assert.match(app, /safeHtml\(page\.content\)/);

  const keys = [
    'notes.importOneNote',
    'notes.cancelOneNoteImport',
    'notes.oneNoteImportPrompt',
    'notes.oneNoteImported',
    'notes.oneNoteImportCancelled',
    'notes.oneNoteImportCancelling',
    'notes.oneNoteCancelFailed',
    'notes.oneNoteImportFailed'
  ];
  for (const key of keys) assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), 'missing OneNote translation key: ' + key);
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const key of keys) assert.equal(typeof pack.translations[key], 'string', locale + ' missing ' + key);
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack must remain valid');
  }
});


test('Notes saves extracted OneNote images and files into page attachments with rollback cleanup', () => {
  const app = read('src/app.js');
  const importStart = app.indexOf('async function importNotesOneNote()');
  const importEnd = app.indexOf('let activeNotesJoplinImportSession', importStart);
  const importer = app.slice(importStart, importEnd);
  assert.match(importer, /plan\.attachments/);
  assert.match(importer, /window\.brightdesk\.importNoteAttachment\(/);
  assert.match(importer, /plan\.attachmentAssignments/);
  assert.match(importer, /BrightdeskNotesService\.getPage/);
  assert.match(importer, /page\.attachments\.push\(/);
  assert.match(importer, /importedAttachmentMetadata/);
  assert.match(importer, /window\.brightdesk\.removeNoteAttachment\(/);
  assert.match(importer, /safeHtml\(page\.content\)/);
  assert.match(importer, /validateNotesDocument\(stagedWorkspace\)/);
  assert.match(importer, /catch \(error\)[\s\S]*removeNoteAttachment/);
});


test('Notes imports OneNote handwriting into the existing editable ink-stroke model', () => {
  const app = read('src/app.js');
  const importer = read('src/notes-onenote-import.js');
  const service = read('src/notes-service.js');

  assert.match(importer, /function normaliseOneNoteInkStrokes\(/);
  assert.match(importer, /kind === 'ink'/);
  assert.match(importer, /page\.inkStrokes = importedInkStrokes/);
  assert.match(importer, /ink_position_approximated/);
  assert.match(importer, /maxInkStrokesPerPage/);
  assert.match(importer, /maxTotalInkPointsPerPage/);
  assert.match(service, /page\.inkStrokes\.length > 500/);
  assert.match(service, /page exceeds the 100,000 ink-point limit/);
  assert.match(app, /function renderNotesInk\(/);
  assert.match(app, /\(page\.inkStrokes \|\| \[\]\)\.forEach/);
  assert.match(app, /renderNotesInk\(\);/);
});


test('Notes displays imported OneNote handwriting through its existing editable ink canvas', () => {
  const app = read('src/app.js');
  const importer = read('src/notes-onenote-import.js');
  const service = read('src/notes-service.js');

  assert.match(importer, /function normaliseOneNoteInkStrokes\(/);
  assert.match(importer, /block\.kind === 'ink'/);
  assert.match(importer, /page\.inkStrokes = importedInkStrokes/);
  assert.match(importer, /ink_position_approximated/);
  assert.match(importer, /maxInkStrokesPerPage/);
  assert.match(importer, /maxTotalInkPointsPerPage/);
  assert.match(service, /page\.inkStrokes\.length > 500/);
  assert.match(service, /page exceeds the 100,000 ink-point limit/);
  assert.match(app, /function renderNotesInk\(/);
  assert.match(app, /\(page\.inkStrokes \|\| \[\]\)\.forEach/);
  assert.match(app, /renderNotesInk\(\);/);
  assert.match(app, /Handwriting will be converted into editable strokes/);
});


test('Notes reports OneNote inline math when parser tokens lack safe formula positions', () => {
  const helper = read('vendor-onenote/src/main.rs');
  const guide = read('docs/NOTES_ONENOTE_IMPORT_IMPLEMENTATION.md');
  assert.match(helper, /math_inline_objects\(\)\.len\(\)/);
  assert.match(helper, /inline_math_not_reconstructed/);
  assert.match(helper, /parser did not expose a complete formula string and reliable text positions/);
  assert.match(guide, /does not invent a formula by concatenating out-of-position tokens/);
});

test('Notes preview identifies the persistent OneNote import report page', () => {
  const app = read('src/app.js');
  assert.match(app, /plan\.summary\.reportPages/);
  assert.match(app, /Import report page:/);
  assert.match(app, /reportLabels:/);
  const languageService = require('../src/language-service');
  const keys = ["notes.oneNoteReportTitle","notes.oneNoteReportIntro","notes.oneNoteReportTotalWarnings","notes.oneNoteReportDetailsListed","notes.oneNoteReportAdditionalTitle","notes.oneNoteReportAdditionalDescription","notes.oneNoteReportPageLabel","notes.oneNoteReportSourcePageIdLabel","notes.oneNoteReportCodeLabel"];
  for (const key of keys) assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), 'missing OneNote report translation key: ' + key);
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const key of keys) assert.equal(typeof pack.translations[key], 'string', locale + ' missing ' + key);
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack must remain valid');
  }
});

test('Notes keeps OneNote cancellation active during attachment storage and rolls back before commit', () => {
  const app = read('src/app.js');
  const start = app.indexOf('async function importNotesOneNote()');
  const end = app.indexOf('let activeNotesJoplinImportSession', start);
  const importFunction = app.slice(start, end);
  const loopStart = importFunction.indexOf('for (let index = 0; index < plan.attachments.length; index += 1)');
  const loopEnd = importFunction.indexOf('const storedBySourceId', loopStart);
  const attachmentLoop = importFunction.slice(loopStart, loopEnd);

  assert.match(app, /let activeNotesOneNoteCancellationRequested = false/);
  assert.match(app, /function throwIfNotesOneNoteImportCancelled\(/);
  assert.match(app, /activeNotesOneNoteCancellationRequested = true/);
  assert.ok(loopStart >= 0 && loopEnd > loopStart, 'the attachment storage loop must remain identifiable');
  assert.match(attachmentLoop, /throwIfNotesOneNoteImportCancelled\(\)/);
  assert.match(attachmentLoop, /await window\.brightdesk\.importNoteAttachment/);
  assert.doesNotMatch(attachmentLoop, /cancelButton\.disabled = true/);
  assert.match(importFunction, /Promise\.allSettled\([\s\S]*removeNoteAttachment/);
  assert.match(importFunction, /throwIfNotesOneNoteImportCancelled\(\)[\s\S]*validateNotesDocument[\s\S]*state\.docs\.notes = stagedWorkspace/);
});

test('Notes exposes notebook and cross-notebook section ordering controls with confirmation', () => {
  const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '../src/app.js'), 'utf8');
  const service = fs.readFileSync(path.join(__dirname, '../src/notes-service.js'), 'utf8');
  for (const id of [
    'notes-move-notebook-up', 'notes-move-notebook-down',
    'notes-move-section-up', 'notes-move-section-down',
    'notes-move-section-notebook', 'notes-move-section-to-notebook'
  ]) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(service, /function moveNotebook\(/);
  assert.match(service, /function moveSectionSibling\(/);
  assert.match(service, /function moveSectionToNotebook\(/);
  assert.match(app, /BrightdeskNotesService\.moveNotebook/);
  assert.match(app, /BrightdeskNotesService\.moveSectionSibling/);
  assert.match(app, /BrightdeskNotesService\.moveSectionToNotebook/);
  assert.match(app, /People who can access the destination notebook may also gain access/);
});

test('Notes imports Markdown, plain-text and sanitised HTML as separate new pages', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const languageService = require('../src/language-service');
  const start = app.indexOf('async function importNotesMarkdownFile(event)');
  const end = app.indexOf('async function exportNotesMarkdownFile()', start);
  const importer = app.slice(start, end);

  assert.match(html, /id="notes-import-markdown"[^>]*data-i18n="notes.importFile"/);
  assert.match(html, /id="notes-markdown-file"[^>]*accept="[^"]*\.txt[^"]*\.html/);
  assert.match(importer, /\['md', 'markdown', 'txt', 'html', 'htm'\]/);
  assert.match(importer, /window\.BrightdeskNotesMarkdown\.markdownToHtml/);
  assert.match(importer, /extension === 'txt'[\s\S]*importedFormat = 'text'/);
  assert.match(importer, /else \{\s*const parsed = new DOMParser\(\)\.parseFromString\(source, 'text\/html'\)/);
  assert.match(importer, /querySelectorAll\('script,style,iframe,object,embed,svg,math/);
  assert.match(importer, /querySelectorAll\('img'\)/);
  assert.match(importer, /importedContent = safeHtml\(parsed\.body\.innerHTML\)/);
  assert.match(importer, /BrightdeskNotesService\.createPage\(notebook, section\.id/);
  assert.match(importer, /format: importedFormat/);
  assert.match(importer, /The import file exceeds the 10 MB limit/);
  assert.match(importer, /This preview does not change your notebook/);

  const keys = ['notes.importFile', 'notes.fileImportPrompt', 'notes.fileImported', 'notes.fileImportFailed'];
  for (const key of keys) assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), 'missing file-import translation key: ' + key);
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const key of keys) assert.equal(typeof pack.translations[key], 'string', locale + ' missing ' + key);
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack must remain valid');
  }
});



test('Notes provides a preview-first local NoteCraft notebook import with validation and rollback', () => {
  const app = read('src/app.js');
  const html = read('src/index.html');
  const main = read('src/main.js');
  const preload = read('src/preload.js');
  const runtime = read('vendor-notecraft/notes-notecraft-runtime.js');
  const importRuntime = read('vendor-notecraft/notes-notecraft-import.js');
  const exportPlanner = read('vendor-notecraft/notes-notecraft-export.js');
  const exportRuntime = read('vendor-notecraft/notes-notecraft-export-runtime.js');
  const languageService = require('../src/language-service');
  const keys = [
    'notes.importNoteCraft',
    'notes.cancelNoteCraftImport',
    'notes.noteCraftPreviewTitle',
    'notes.noteCraftPreviewComplete',
    'notes.noteCraftInspectionFailed',
    'notes.noteCraftPreviewStats',
    'notes.noteCraftFormatWarning',
    'notes.noteCraftReadOnlyNotice',
    'notes.noteCraftWarningList',
    'notes.noteCraftImportPrompt',
    'notes.noteCraftImportProgress',
    'notes.noteCraftImported',
    'notes.noteCraftImportCancelled',
    'notes.noteCraftImportFailed',
    'notes.noteCraftWarningsAfterImport',
    'notes.exportToNoteCraft',
    'notes.noteCraftExportPrompt',
    'notes.noteCraftExportProgress',
    'notes.noteCraftExported',
    'notes.noteCraftExportCancelled',
    'notes.noteCraftExportFailed',
    'notes.noteCraftExportWarningList'
  ];

  assert.doesNotMatch(html, />[^<]*NoteCraft[^<]*<\/button>/);
  assert.match(html, /id="notes-import-notecraft"[^>]*data-i18n="notes\.importNoteCraft"/);
  assert.match(html, /id="notes-export-notecraft"[^>]*data-i18n="notes\.exportToNoteCraft"/);
  assert.ok(html.includes('notes-notecraft-export.js'));
  assert.match(html, /id="notes-cancel-notecraft-import"[^>]*data-i18n="notes\.cancelNoteCraftImport"/);
  assert.match(app, /async function importNotesFromNoteCraftFolder\(\)/);
  assert.match(app, /async function importNotesNoteCraftPlan\(/);
  assert.match(app, /async function exportNotesToNoteCraft\(/);
  assert.match(app, /const exporter = window\.BrightdeskNoteCraftExport;[\s\S]*?exporter\.createNoteCraftExportPlan\(/);
  assert.match(app, /exportNoteCraft\(plan\)/);
  assert.match(app, /notes-export-notecraft.*addEventListener/);
  assert.match(app, /brightdesk\.prepareNoteCraftImport\(\)/);
  assert.match(app, /BrightdeskNotesService\.validateNotesDocument\(stagedWorkspace\)/);
  assert.match(app, /BrightdeskNotesService\.createSectionGroup/);
  assert.match(app, /BrightdeskNotesService\.createSection/);
  assert.match(app, /BrightdeskNotesService\.createPage/);
  assert.match(app, /removeNoteAttachment\(metadata\)/);
  assert.match(app, /sourceMetadata/);
  assert.match(app, /notes-import-notecraft'\)\.addEventListener/);
  assert.match(app, /notes-cancel-notecraft-import'\)\.addEventListener/);
  assert.match(main, /ipcMain\.handle\('notes:notecraft:prepare-import'/);
  assert.match(main, /prepareNoteCraftImport\(/);
  assert.match(main, /ipcMain\.handle\('notes:notecraft:export'/);
  assert.match(main, /writeNoteCraftExport\(/);
  assert.match(main, /ipcMain\.handle\('notes:notecraft:cancel'/);
  assert.match(preload, /prepareNoteCraftImport: \(\) => ipcRenderer\.invoke\('notes:notecraft:prepare-import'\)/);
  assert.match(preload, /exportNoteCraft: \(plan\) => ipcRenderer\.invoke\('notes:notecraft:export', plan\)/);
  assert.match(preload, /cancelNoteCraftImport: \(\) => ipcRenderer\.invoke\('notes:notecraft:cancel'\)/);
  assert.match(runtime, /readOnlyInspection: true/);
  assert.match(runtime, /prepareNoteCraftImport/);
  assert.match(importRuntime, /createNoteCraftImportPlan/);
  assert.match(importRuntime, /parentSourcePath/);
  assert.match(importRuntime, /MAX_NOTECRAFT_IMPORT_TOTAL_ATTACHMENT_BYTES/);
  assert.match(exportPlanner, /createNoteCraftExportPlan/);
  assert.match(exportPlanner, /MAX_NOTECRAFT_EXPORT_TOTAL_ATTACHMENT_BYTES/);
  assert.match(exportRuntime, /validateExportPlan/);
  assert.match(exportRuntime, /writeNoteCraftExport/);
  assert.match(exportRuntime, /sha256/);

  for (const key of keys) assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), 'missing NoteCraft import translation: ' + key);
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const key of keys) assert.equal(typeof pack.translations[key], 'string', locale + ' is missing ' + key);
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), locale + ' language pack remains valid');
  }
});

test('Notes presents notebook sections as accessible horizontal tabs above the page editor', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  const css = read('src/styles.css');
  const sidebarStart = html.indexOf('<aside class="notes-sidebar"');
  const editorStart = html.indexOf('<section class="notes-editor-panel"');
  const sidebar = html.slice(sidebarStart, editorStart);

  assert.match(html, /class="notes-section-strip"/);
  assert.match(html, /<nav id="notes-section-list" class="notes-section-tabs" aria-label="Notebook sections"><\/nav>/);
  assert.match(html, /id="notes-add-section"/);
  assert.match(html, /id="notes-move-section-up"/);
  assert.match(html, /id="notes-move-section-down"/);
  assert.ok(sidebarStart >= 0 && editorStart > sidebarStart, 'the Notes sidebar and editor panel must remain present');
  assert.doesNotMatch(sidebar, /id="notes-section-list"/, 'section tabs must not remain buried in the left sidebar');

  assert.match(app, /button\.className = `notes-section-tab\$\{item\.id === section\.id \? ' active' : ''\}`/);
  assert.match(app, /button\.setAttribute\('aria-current', 'page'\)/);
  assert.match(css, /\.notes-section-strip/);
  assert.match(css, /\.notes-section-tabs/);
  assert.match(css, /\.notes-section-tab\.active/);
});


test('Notes section tab controls provide translated accessible labels in every bundled language', () => {
  const html = read('src/index.html');
  const languageService = require('../src/language-service');
  const keys = ['notes.createSection', 'notes.moveSectionUp', 'notes.moveSectionDown'];
  for (const [id, key] of [
    ['notes-add-section', 'notes.createSection'],
    ['notes-move-section-up', 'notes.moveSectionUp'],
    ['notes-move-section-down', 'notes.moveSectionDown']
  ]) {
    assert.match(html, new RegExp(`id="${id}"[^>]*data-i18n-aria-label="${key}"`));
    assert.ok(languageService.BASE_TRANSLATION_KEYS.includes(key), `missing base translation key: ${key}`);
  }
  for (const locale of ['en-AU', 'fr-FR', 'de-DE', 'es-ES']) {
    const pack = JSON.parse(read('src/languages/' + locale + '.json'));
    for (const key of keys) assert.equal(typeof pack.translations[key], 'string', `${locale} missing ${key}`);
    assert.doesNotThrow(() => languageService.validateLanguagePack(pack), `${locale} language pack must remain valid`);
  }
});


test('Notes lists pinned pages from every notebook, newest pin first, and hides pages in locked sections', () => {
  const html = read('src/index.html');
  const app = read('src/app.js');
  assert.match(html, /id="notes-toggle-page-pin"[^>]*aria-pressed="false"/);
  assert.match(html, /<section id="notes-pinned-pages"[^>]* hidden /);
  assert.match(html, /id="notes-pinned-page-list"/);
  assert.match(app, /\$\('notes-toggle-page-pin'\)\.addEventListener\('click',toggleNotesPagePin\)/);
  assert.match(app, /BrightdeskNotesService\.setPagePinned\(notebook, page\.id, !page\.pinnedAt, 'local-owner'\)/);
  assert.match(app, /BrightdeskNotesLock\?\.isLocked\(section\)\) continue;/);
  assert.match(app, /Date\.parse\(right\.page\.pinnedAt\) - Date\.parse\(left\.page\.pinnedAt\)/);
  assert.match(app, /renderNotesPinnedPages\(\);\n  workspace\.notebooks\.forEach/);
  // The window rebuilds the page header and drops buttons it does not move, so Pin page must be moved to the pane.
  assert.match(read('src/notes-window.js'), /'This page',\n\s+\$\('notes-toggle-page-pin'\),/);
});
