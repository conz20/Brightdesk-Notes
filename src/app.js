const $ = (id) => document.getElementById(id);
const t = (key) => window.BrightdeskI18n.t(key);
// True the first time Notes opens, before anybody has chosen a language.
let firstLanguageChoice = false;
const defaults = {
  pages: { title: 'Untitled document', html: '' },
  sheets: { title: 'Untitled spreadsheet', cells: Array.from({ length: 20 }, () => Array(12).fill('')) },
  slides: { title: 'Untitled presentation', slides: [{ title: 'Your presentation title', body: 'Add a subtitle or a few words to introduce your idea.' }], current: 0 },
  notes: { title: 'Untitled note', text: '' },
  todo: { title: 'My tasks', tasks: [] },
  lists: { title: 'My lists', lists: [] },
  forms: { title: 'My forms' },
  planner: { title: 'My plans' },
  database: { title: 'My database' },
  loop: { title: 'My workspace' }
};
const configs = {
  pages: { title: 'Brightdesk Pages', heading: 'Make room for your ideas.', desc: 'Write letters, reports and documents.' },
  sheets: { title: 'Brightdesk Sheets', heading: 'Make numbers make sense.', desc: 'Organise information, use formulas and build tables.' },
  slides: { title: 'Brightdesk Decks', heading: 'Bring your ideas to life.', desc: 'Build a presentation one slide at a time.' },
  notes: { title: 'Brightdesk Notes', heading: 'Catch that thought.', desc: 'Keep quick notes and reminders together.' },
  todo: { title: 'Brightdesk To Do', heading: 'Make time for what matters.', desc: 'Plan your day, keep track of tasks and celebrate what you finish.' },
  lists: { title: 'Brightdesk Lists', heading: 'Track the details that matter.', desc: 'Create structured lists, custom columns and records.' },
  forms: { title: 'Brightdesk Forms', heading: 'Ask. Collect. Understand.', desc: 'Create forms and surveys, then review responses.' },
  planner: { title: 'Brightdesk Planner', heading: 'Turn plans into progress.', desc: 'Organise work into buckets, tasks and priorities.' },
  database: { title: 'Brightdesk Database', heading: 'Give your information structure.', desc: 'Build tables, define fields and manage records on your device.' },
  loop: { title: 'Brightdesk Workspace', heading: 'Bring your work together.', desc: 'Create pages, notes, checklists and project information in one place.' }
};
const genericConfigs = Object.fromEntries((window.BrightdeskAppCatalog || []).filter(item => !['pages','sheets','slides','notes'].includes(item.id)).map(item => [item.id, { title: item.name, heading: item.name, desc: item.description }]));
const fullCatalog = window.BrightdeskAppCatalog || [];
const launchAppId = window.brightdesk.launchAppId || null;
const catalog = fullCatalog;
const installableCatalog = catalog.filter(item => item.availability === 'available');
const state = {
  app: launchAppId || 'pages', view: 'workspace', docs: structuredClone(defaults),
  todoView: 'my-day', todoQuery: '',
  selectedCell: { row: 0, col: 0 }, update: null, ribbonTab: 'home',
  installedApps: [], setupComplete: false, firstRunSelection: new Set(installableCatalog.map(item => item.id)),
  slideTheme: 'lavender', focusMode: false, editorZoom: 100, sheetZoom: 100,
  languageCatalog: [], installedLanguagePacks: [], spellCheckerLanguages: [], usesNativeMacSpellChecker: false,
  displayLanguage: 'en-AU', proofingLanguage: 'en-AU', notesAccessOpen: false, notesReminderNotificationSupported: null, notesInkOpen: false, notesInkEraserMode: false, notesInkSelectionMode: false, notesInkSelectedStrokeIndices: [], notesInkSelectionPageId: null, notesInkLassoPoints: [], notesActiveInkLasso: null, notesActiveInkMove: null, notesInkColor: '#287fa5', notesInkWidth: 2, notesInkTool: 'pen', notesAutomaticShapesEnabled: localStorage.getItem('brightdesk-notes-automatic-shapes') === 'true', notesHighlighterColor: '#fff2a8', notesHighlighterWidth: 12, notesFontSize: '14', notesTextColour: '#202338', notesHighlightColour: '#fff2a8', notesSelectionRange: null, notesActiveInkStroke: null, notesSectionGroupId: null, notesSearchQuery: '',
  installedDictionaries: [], dictionaryCatalogue: [], selectedDictionary: localStorage.getItem('brightdesk-selected-dictionary') || '',
  languageCatalogue: [], computerLanguages: null, computerLanguage: null, fontFamilies: [], typingFont: localStorage.getItem('brightdesk-typing-font') || ''
};
const editor = $('editor'), sheetWrap = $('sheet-wrap'), slideWrap = $('slide-wrap'), notesWrap = $('notes-wrap');
if (launchAppId === 'notes') {
  document.documentElement.classList.add('is-product-window');
  $('sidebar-toggle').hidden = false;
}

function setProductNavigationCompact(collapsed) {
  const sidebar = document.querySelector('.sidebar');
  const toggle = $('sidebar-toggle');
  if (!sidebar || !toggle) return false;

  const isCompact = Boolean(collapsed);
  sidebar.classList.toggle('is-compact', isCompact);
  const expanded = !isCompact;
  const label = expanded ? t('notes.navigationCollapse') : t('notes.navigationExpand');
  toggle.setAttribute('aria-expanded', String(expanded));
  toggle.setAttribute('aria-label', label);
  toggle.title = label;

  const icon = toggle.querySelector('[data-sidebar-toggle-icon]');
  if (icon) icon.textContent = expanded ? '‹' : '›';
  return true;
}
const pageLayout = window.BrightdeskPageLayout;
const commonJsonStorage = window.BrightdeskCommonLibs;
if (!commonJsonStorage) throw new Error('Brightdesk common storage helper was not loaded.');

function clone(value) { return commonJsonStorage.cloneJsonValue(value); }
function activeDoc() { return state.docs[state.app]; }
function getNotesWorkspace() {
  const notes = state.docs.notes;
  state.docs.notes = window.BrightdeskNotesService.migrateNotesDocument(notes, { ownerId: 'local-owner' });
  return state.docs.notes;
}
function activeNotesNotebook() {
  const workspace = getNotesWorkspace();
  let notebook = workspace.notebooks.find(item => item.id === workspace.activeNotebookId);
  if (!notebook) {
    notebook = workspace.notebooks[0];
    workspace.activeNotebookId = notebook?.id || null;
  }
  return notebook || null;
}
function activeNotesSection() {
  const workspace = getNotesWorkspace(), notebook = activeNotesNotebook();
  if (!notebook) return null;
  let section = notebook.sections.find(item => item.id === workspace.activeSectionId);
  if (!section) {
    section = notebook.sections[0];
    workspace.activeSectionId = section?.id || null;
  }
  return section || null;
}
function localReminderInputValue(value) {
  if (typeof value !== 'string' || !value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}
function renderNotesReminderStatus(page) {
  $('notes-page-reminder').value = localReminderInputValue(page.reminderAt);
  $('notes-clear-reminder').disabled = !page.reminderAt;
  const status = $('notes-reminder-status');
  if (!page.reminderAt) status.textContent = t('notes.reminderNone');
  else if (Date.parse(page.reminderAt) <= Date.now()) status.textContent = t('notes.reminderOverdue');
  else if (state.notesReminderNotificationSupported === false) status.textContent = t('notes.reminderUnavailable');
  else status.textContent = t('notes.reminderScheduled');
}
function collectNotesReminders() {
  const reminders = [];
  for (const notebook of getNotesWorkspace().notebooks) {
    for (const section of notebook.sections || []) for (const page of section.pages || []) {
      if (page.reminderAt && Date.parse(page.reminderAt) > Date.now()) {
        reminders.push({ pageId: page.id, pageTitle: page.title, notebookTitle: notebook.title, reminderAt: page.reminderAt });
      }
    }
  }
  for (const notebook of getNotesWorkspace().notebooks) {
    for (const section of notebook.sections) for (const page of section.pages) reminders.push(...window.BrightdeskNotesTags.reminders(page, notebook.title));
  }
  return reminders;
}
async function syncNotesReminders(showStatus = false) {
  try {
    const reminders = collectNotesReminders();
    const result = await window.brightdesk.syncNotesReminders(reminders.slice(0, 5000));
    state.notesReminderNotificationSupported = result?.supported === true;
    if (state.app === 'notes' && activeNotesPage()) renderNotesReminderStatus(activeNotesPage());
    if (showStatus) {
      if (!result?.supported) setStatus(t('notes.reminderUnavailable'));
      else setStatus(reminders.length > 5000 ? 'Only the first 5,000 page reminders can be scheduled.' : t('notes.reminderSaved'));
    }
    return result;
  } catch (error) {
    state.notesReminderNotificationSupported = false;
    if (state.app === 'notes' && activeNotesPage()) renderNotesReminderStatus(activeNotesPage());
    if (showStatus) setStatus('The reminder could not be scheduled. Your saved reminder time is still on this device.');
    console.warn('Notes reminders could not be scheduled.', error);
    return null;
  }
}
function activeNotesPage() {
  const workspace = getNotesWorkspace(), notebook = activeNotesNotebook(), section = activeNotesSection();
  if (!notebook || !section) return null;
  let page = window.BrightdeskNotesService.getPage(notebook, workspace.activePageId);
  if (!page || !section.pages.some(item => item.id === page.id)) {
    page = section.pages[0] || null;
    workspace.activePageId = page?.id || null;
  }
  return page;
}

function renderNotesPageReorderControls() {
  const section = activeNotesSection(), page = activeNotesPage();
  const up = $('notes-move-page-up'), down = $('notes-move-page-down');
  if (!up || !down) return;
  if (!section || !page) { up.disabled = true; down.disabled = true; return; }
  const siblings = section.pages
    .filter(item => (item.parentPageId || null) === (page.parentPageId || null))
    .sort((left, right) => left.order - right.order);
  const index = siblings.findIndex(item => item.id === page.id);
  up.disabled = index <= 0;
  down.disabled = index < 0 || index >= siblings.length - 1;
}

function renderNotesMovePageParents(targetSectionId) {
  const notebook = activeNotesNotebook(), sourceSection = activeNotesSection(), page = activeNotesPage();
  const sectionSelect = $('notes-move-page-section'), parentSelect = $('notes-move-page-parent');
  if (!notebook || !sourceSection || !page || !sectionSelect || !parentSelect) return;
  const selectedSectionId = targetSectionId || sourceSection.id;
  sectionSelect.replaceChildren();
  notebook.sections.slice().sort((a, b) => a.order - b.order).forEach(item => {
    const option = document.createElement('option');
    const group = (notebook.sectionGroups || []).find(candidate => candidate.id === item.groupId);
    option.value = item.id;
    option.textContent = group ? `${group.title} · ${item.title}` : item.title;
    sectionSelect.append(option);
  });
  sectionSelect.value = selectedSectionId;
  const targetSection = notebook.sections.find(item => item.id === sectionSelect.value);
  parentSelect.replaceChildren();
  const topLevel = document.createElement('option');
  topLevel.value = '';
  topLevel.textContent = 'Top-level page';
  parentSelect.append(topLevel);
  if (!targetSection) return;

  const movingIds = new Set([page.id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const candidate of sourceSection.pages) {
      if (candidate.parentPageId && movingIds.has(candidate.parentPageId) && !movingIds.has(candidate.id)) {
        movingIds.add(candidate.id);
        changed = true;
      }
    }
  }
  targetSection.pages.slice().sort((a, b) => a.order - b.order).forEach(candidate => {
    if (movingIds.has(candidate.id)) return;
    const option = document.createElement('option');
    option.value = candidate.id;
    option.textContent = candidate.title;
    parentSelect.append(option);
  });
  parentSelect.value = targetSection.id === sourceSection.id ? (page.parentPageId || '') : '';
}

function renderNotesPageSource() {
  const notebook = activeNotesNotebook();
  const section = activeNotesSection();
  const page = activeNotesPage();
  const dialog = $('notes-source-dialog');
  const output = $('notes-source-content');
  const truncationNotice = $('notes-source-truncated');
  if (!notebook || !section || !page || !dialog || !output || !truncationNotice) return;

  try {
    const snapshot = window.BrightdeskNotesPageSource.createNotesPageSourceSnapshot({ notebook, section, page });
    output.value = window.BrightdeskNotesPageSource.formatNotesPageSource(snapshot);
    truncationNotice.hidden = !snapshot.content.truncated;
    if (!dialog.open) dialog.showModal();
    output.focus();
    output.select();
  } catch (error) {
    setStatus(error.message || 'Could not inspect this page.');
  }
}

function renderNotesVersions() {
  const host = $('notes-version-list'), page = activeNotesPage();
  if (!host) return;
  host.replaceChildren();
  const versions = page?.versions || [];
  if (!versions.length) {
    const empty = document.createElement('small'); empty.className = 'notes-version-empty';
    empty.textContent = 'No saved versions yet.'; host.append(empty); return;
  }
  [...versions].reverse().forEach(version => {
    const row = document.createElement('div'); row.className = 'notes-version-row';
    const details = document.createElement('span'); details.className = 'notes-version-details';
    const title = document.createElement('strong'); title.textContent = version.title || 'Untitled page';
    const date = document.createElement('small');
    const parsedDate = new Date(version.createdAt);
    date.textContent = Number.isNaN(parsedDate.getTime()) ? 'Saved version' : parsedDate.toLocaleString();
    details.append(title,date); row.append(details);
    const restore = document.createElement('button'); restore.type = 'button'; restore.className = 'notes-version-restore'; restore.textContent = 'Restore';
    restore.addEventListener('click', () => restoreNotesVersion(version.id));
    row.append(restore); host.append(row);
  });
}
function saveNotesVersion() {
  const notebook = activeNotesNotebook(), page = activeNotesPage();
  if (!notebook || !page) return;
  try {
    saveActiveNotesPage();
    const version = window.BrightdeskNotesService.createPageVersion(notebook,page.id,'local-owner');
    persist(); renderNotesVersions();
    setStatus(version ? 'Page version saved on this device.' : 'This page already matches its latest saved version.');
  } catch(error) { setStatus(error.message); }
}
function restoreNotesVersion(versionId) {
  const notebook = activeNotesNotebook(), page = activeNotesPage();
  if (!notebook || !page) return;
  const version = (page.versions || []).find(item => item.id === versionId);
  if (!version) { setStatus('This saved version is no longer available.'); return; }
  if (!confirm(`Restore the version saved ${version.createdAt}? Your current page will be saved as a version first.`)) return;
  try {
    window.BrightdeskNotesService.restorePageVersion(notebook,page.id,versionId,'local-owner');
    persist(); renderNotesWorkspace();
    setStatus('Saved version restored.');
  } catch(error) { setStatus(error.message); }
}
function renderNotesBacklinks() {
  const host = $('notes-backlink-list'), count = $('notes-backlink-count');
  const currentPage = activeNotesPage();
  if (!host || !count) return;
  host.replaceChildren();
  if (!currentPage) { count.textContent = '0 pages'; return; }
  const target = `brightdesk-notes:${currentPage.id}`;
  const matches = [];
  getNotesWorkspace().notebooks.forEach(notebook => {
    (notebook.sections || []).forEach(section => {
      (section.pages || []).forEach(page => {
        if (page.id === currentPage.id) return;
        if (page.format !== 'html' || typeof page.content !== 'string') return;
        const parsed = new DOMParser().parseFromString(page.content, 'text/html');
        const links = [...parsed.querySelectorAll('a[href]')];
        if (links.some(link => link.getAttribute('href') === target)) {
          matches.push({ notebook, section, page });
        }
      });
    });
  });
  count.textContent = `${matches.length} page${matches.length === 1 ? '' : 's'}`;
  if (!matches.length) {
    const empty = document.createElement('small'); empty.className = 'notes-backlink-empty';
    empty.textContent = 'No other pages link here yet.'; host.append(empty); return;
  }
  matches.forEach(result => {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'notes-backlink-item';
    button.textContent = `${result.notebook.title} · ${result.section.title} — ${result.page.title}`;
    button.addEventListener('click', () => {
      const workspace = getNotesWorkspace();
      workspace.activeNotebookId = result.notebook.id;
      workspace.activeSectionId = result.section.id;
      workspace.activePageId = result.page.id;
      state.notesSectionGroupId = result.section.groupId || null;
      persist(); renderNotesWorkspace();
    });
    host.append(button);
  });
}
function isPreviewableNotesImage(attachment) {
  const extension = String(attachment?.fileName || '').toLowerCase().split('.').pop();
  return ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(extension);
}
function isPreviewableNotesText(attachment) {
  const extension = String(attachment?.fileName || '').toLowerCase().split('.').pop();
  return ['txt', 'md', 'csv', 'json'].includes(extension);
}

function renderNotesAttachments() {
  const host = $('notes-attachment-list'), page = activeNotesPage();
  if (!host) return;
  host.replaceChildren();
  const attachments = page?.attachments || [];
  if (!attachments.length) {
    const empty = document.createElement('small'); empty.className = 'notes-attachment-empty';
    empty.textContent = 'No files attached to this page yet.'; host.append(empty); return;
  }
  attachments.forEach((attachment,index) => {
    const item = document.createElement('div'); item.className = 'notes-attachment-item';
    const row = document.createElement('div'); row.className = 'notes-attachment-row';
    const details = document.createElement('span'); details.className = 'notes-attachment-details';
    const name = document.createElement('strong'); name.textContent = attachment.fileName;
    const size = document.createElement('small');
    size.textContent = attachment.sizeBytes < 1024 * 1024
      ? `${Math.max(1,Math.round(attachment.sizeBytes/1024))} KB`
      : `${(attachment.sizeBytes/(1024*1024)).toFixed(1)} MB`;
    details.append(name,size); row.append(details);

    if (isPreviewableNotesImage(attachment)) {
      const previewButton = document.createElement('button');
      previewButton.type = 'button';
      previewButton.className = 'notes-attachment-preview-toggle';
      previewButton.textContent = t('notes.previewImage');
      previewButton.setAttribute('aria-expanded', 'false');
      previewButton.setAttribute('aria-label', `${t('notes.previewImage')}: ${attachment.fileName}`);

      const preview = document.createElement('div');
      preview.className = 'notes-attachment-preview';
      preview.hidden = true;

      previewButton.addEventListener('click', async () => {
        if (!preview.hidden) {
          preview.hidden = true;
          previewButton.textContent = t('notes.previewImage');
          previewButton.setAttribute('aria-expanded', 'false');
          return;
        }

        previewButton.disabled = true;
        previewButton.textContent = t('notes.loadingPreview');
        try {
          const result = await window.brightdesk.previewNoteAttachment(attachment);
          if (!item.isConnected) return;
          if (!result || !['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(result.mimeType) ||
              typeof result.dataBase64 !== 'string' || !result.dataBase64 ||
              result.dataBase64.length > 14 * 1024 * 1024) {
            throw new Error('The local image preview data is invalid.');
          }

          const image = document.createElement('img');
          image.className = 'notes-attachment-preview-image';
          image.alt = `${t('notes.previewImage')}: ${attachment.fileName}`;
          image.src = `data:${result.mimeType};base64,${result.dataBase64}`;
          image.loading = 'lazy';
          image.decoding = 'async';
          preview.replaceChildren(image);
          preview.hidden = false;
          previewButton.textContent = t('notes.hidePreview');
          previewButton.setAttribute('aria-expanded', 'true');
        } catch(error) {
          setStatus(`${t('notes.previewFailed')}: ${error.message}`);
        } finally {
          previewButton.disabled = false;
          if (preview.hidden) previewButton.textContent = t('notes.previewImage');
        }
      });

      row.append(previewButton);
      item.append(row, preview);
    } else if (isPreviewableNotesText(attachment)) {
      const previewButton = document.createElement('button');
      previewButton.type = 'button';
      previewButton.className = 'notes-attachment-preview-toggle';
      previewButton.textContent = t('notes.previewText');
      previewButton.setAttribute('aria-expanded', 'false');
      previewButton.setAttribute('aria-label', `${t('notes.previewText')}: ${attachment.fileName}`);

      const preview = document.createElement('div');
      preview.className = 'notes-attachment-preview notes-attachment-text-preview';
      preview.setAttribute('role', 'region');
      preview.setAttribute('aria-label', `${t('notes.previewText')}: ${attachment.fileName}`);
      preview.hidden = true;

      previewButton.addEventListener('click', async () => {
        if (!preview.hidden) {
          preview.hidden = true;
          previewButton.textContent = t('notes.previewText');
          previewButton.setAttribute('aria-expanded', 'false');
          return;
        }

        previewButton.disabled = true;
        previewButton.textContent = t('notes.loadingPreview');
        try {
          const result = await window.brightdesk.previewNoteAttachmentText(attachment);
          if (!item.isConnected) return;
          if (!result || result.fileName !== attachment.fileName ||
              typeof result.text !== 'string' || result.text.length > 20_000 ||
              !Number.isSafeInteger(result.sizeBytes) || result.sizeBytes < 0 ||
              result.sizeBytes > 1024 * 1024 || typeof result.truncated !== 'boolean') {
            throw new Error('The local text preview data is invalid.');
          }

          const textPreview = document.createElement('pre');
          textPreview.className = 'notes-attachment-preview-text';
          textPreview.textContent = result.text;
          preview.replaceChildren(textPreview);
          if (result.truncated) {
            const note = document.createElement('small');
            note.className = 'notes-attachment-preview-truncated';
            note.textContent = t('notes.previewTextTruncated');
            preview.append(note);
          }
          preview.hidden = false;
          previewButton.textContent = t('notes.hidePreview');
          previewButton.setAttribute('aria-expanded', 'true');
        } catch(error) {
          setStatus(`${t('notes.previewFailed')}: ${error.message}`);
        } finally {
          previewButton.disabled = false;
          if (preview.hidden) previewButton.textContent = t('notes.previewText');
        }
      });

      row.append(previewButton);
      item.append(row, preview);
    } else {
      item.append(row);
    }

    const addMore = (caption, action) => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'notes-attachment-open'; button.textContent = caption;
      button.setAttribute('aria-label', `${caption}: ${attachment.fileName}`);
      button.addEventListener('click', () => action(button));
      row.append(button);
    };
    if (window.BrightdeskNotesWords.isPicture(attachment)) {
      addMore('Copy words', () => void window.BrightdeskNotesWords.copyWords(attachment));
      addMore('Show on page', () => { if (!window.BrightdeskNotesLock.refuse()) window.BrightdeskNotesPartsWindow.insertFile('picture', attachment); });
    } else if (/\.pdf$/i.test(attachment.fileName)) {
      addMore('Show on page', () => { if (!window.BrightdeskNotesLock.refuse()) window.BrightdeskNotesPartsWindow.insertFile('printout', attachment); });
    } else if (window.BrightdeskNotesRecorder.isSound(attachment)) {
      addMore('Play', async button => {
        button.disabled = true;
        try {
          const player = await window.BrightdeskNotesRecorder.open(attachment);
          button.remove(); item.append(player); await player.play();
        } catch(error) { button.disabled = false; setStatus(`Could not play the sound: ${error.message}`); }
      });
      addMore('Write out words', () => void window.BrightdeskNotesTools.writeOut(attachment));
    }

    const open = document.createElement('button'); open.type = 'button'; open.className = 'notes-attachment-open'; open.textContent = 'Open';
    open.addEventListener('click',async()=>{
      try { await window.brightdesk.openNoteAttachment(attachment); }
      catch(error) { setStatus(`Could not open attachment: ${error.message}`); }
    });
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'notes-attachment-remove'; remove.textContent = 'Remove';
    remove.addEventListener('click',async()=>{
      if(!confirm(`Remove “${attachment.fileName}” from this page?`))return;
      try {
        await window.brightdesk.removeNoteAttachment(attachment);
        page.attachments.splice(index,1); persist(); renderNotesAttachments();
      } catch(error) { setStatus(`Could not remove attachment: ${error.message}`); }
    });
    row.append(open,remove); host.append(item);
  });
}
async function attachNotesFile() {
  if (window.BrightdeskNotesLock.refuse()) return;
  const workspace = getNotesWorkspace(), notebook = activeNotesNotebook(), page = activeNotesPage();
  if (!notebook || !page) return;
  const notebookId = notebook.id, pageId = page.id;
  try {
    const metadata = await window.brightdesk.addNoteAttachment();
    if (!metadata) return;
    const targetNotebook = workspace.notebooks.find(item => item.id === notebookId);
    const targetPage = targetNotebook ? window.BrightdeskNotesService.getPage(targetNotebook,pageId) : null;
    if (!targetPage) {
      await window.brightdesk.removeNoteAttachment(metadata);
      throw new Error('The original page no longer exists.');
    }
    if (!Array.isArray(targetPage.attachments)) targetPage.attachments = [];
    if (targetPage.attachments.length >= 20) {
      await window.brightdesk.removeNoteAttachment(metadata);
      throw new Error('A page can contain no more than 20 attachments.');
    }
    targetPage.attachments.push(metadata);
    persist();
    if (activeNotesPage()?.id === pageId) renderNotesAttachments();
    if (window.BrightdeskNotesWords.isPicture(metadata)) void window.BrightdeskNotesWords.readAll();
  } catch(error) { setStatus(`Could not attach file: ${error.message}`); }
}
function renderNotesPermissions() {
  const panel = $('notes-permissions-panel'), list = $('notes-permission-list');
  if (!panel || !list) return;
  panel.hidden = !state.notesAccessOpen;
  $('notes-manage-access').setAttribute('aria-expanded', String(state.notesAccessOpen));
  if (!state.notesAccessOpen) return;
  const notebook = activeNotesNotebook(), page = activeNotesPage(), section = activeNotesSection();
  list.replaceChildren();
  const groups = [
    { label: 'Notebook access', type: 'notebook', id: null, entries: notebook?.permissions || [] },
    { label: 'This section', type: 'section', id: section?.id, entries: section?.permissions || [] },
    { label: 'This page', type: 'page', id: page?.id, entries: page?.permissions || [] }
  ];
  groups.forEach(group => {
    const heading = document.createElement('h4'); heading.textContent = group.label; list.append(heading);
    if (!group.entries.length) {
      const empty = document.createElement('p'); empty.className = 'notes-permission-empty'; empty.textContent = 'No additional permissions set.'; list.append(empty);
    }
    group.entries.forEach(entry => {
      const row = document.createElement('div'); row.className = 'notes-permission-row';
      const directLabel = entry.role === 'owner' ? 'Owner' : entry.role === 'editor' ? 'Can edit' : 'Can view';
      const effective = window.BrightdeskNotesService.getEffectiveRole(notebook, entry.principalId, { type: group.type, id: group.id });
      const effectiveLabel = effective === 'owner' ? 'Owner' : effective === 'editor' ? 'Can edit' : effective === 'viewer' ? 'Can view' : 'No access';
      const label = document.createElement('span');
      label.textContent = effectiveLabel === directLabel ? `${entry.principalId} · ${directLabel}` : `${entry.principalId} · Rule: ${directLabel} · Effective: ${effectiveLabel}`;
      row.append(label);
      if (entry.principalId !== 'local-owner' && entry.role !== 'owner') {
        const roleSelect = document.createElement('select'); roleSelect.className = 'notes-permission-role-select';
        roleSelect.setAttribute('aria-label', `Permission for ${entry.principalId}`);
        [['editor', 'Can edit'], ['viewer', 'Can view']].forEach(([value, caption]) => {
          const option = document.createElement('option'); option.value = value; option.textContent = caption; roleSelect.append(option);
        });
        roleSelect.value = entry.role;
        roleSelect.addEventListener('change', () => {
          try {
            window.BrightdeskNotesService.setPermission(notebook, {
              principalId: entry.principalId, role: roleSelect.value, resourceType: group.type, resourceId: group.id
            }, 'local-owner');
            $('notes-permission-status').textContent = 'Permission updated on this device.';
            persist(); renderNotesWorkspace();
          } catch (error) { $('notes-permission-status').textContent = error.message; roleSelect.value = entry.role; }
        });
        row.append(roleSelect);
        const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'notes-permission-remove'; remove.textContent = 'Remove';
        remove.addEventListener('click', () => {
          try {
            window.BrightdeskNotesService.removePermission(notebook, {
              principalId: entry.principalId, resourceType: group.type, resourceId: group.id
            }, 'local-owner');
            $('notes-permission-status').textContent = 'Permission removed from this device.';
            persist(); renderNotesWorkspace();
          } catch (error) { $('notes-permission-status').textContent = error.message; }
        });
        row.append(remove);
      }
      list.append(row);
    });
  });
}
function drawInkStroke(context, stroke, width, height) {
  if (!stroke || !Array.isArray(stroke.points) || stroke.points.length < 2) return;
  const highlighter = stroke.tool === 'highlighter';
  context.save();
  context.globalAlpha = highlighter ? 0.35 : 1;
  context.beginPath();
  context.strokeStyle = stroke.color || '#287fa5';
  context.lineWidth = stroke.width || 2;
  context.lineCap = highlighter ? 'square' : 'round';
  context.lineJoin = highlighter ? 'bevel' : 'round';
  stroke.points.forEach((point,index) => {
    const x = point[0] * width, y = point[1] * height;
    if (index === 0) context.moveTo(x,y); else context.lineTo(x,y);
  });
  context.stroke();
  context.restore();
}

function selectNotesInkTool(tool) {
  if (!['pen', 'highlighter'].includes(tool)) return;
  state.notesInkTool = tool;
  state.notesInkOpen = true;
  state.notesInkEraserMode = false;
  state.notesInkSelectionMode = false;
  state.notesInkSelectedStrokeIndices = [];
  state.notesInkSelectionPageId = null;
  state.notesInkLassoPoints = [];
  state.notesActiveInkLasso = null;
  state.notesActiveInkMove = null;
  renderNotesInk();
  renderToolbar();
}
function addNotesShape(type) {
  const notebook = activeNotesNotebook(), page = activeNotesPage();
  if (!notebook || !page) return false;
  try {
    const points = window.BrightdeskNotesShapes.createShapePoints(type);
    state.notesInkOpen = true;
    state.notesInkEraserMode = false;
    state.notesInkTool = 'pen';
    state.notesInkSelectionMode = false;
    state.notesInkSelectedStrokeIndices = [];
    state.notesInkSelectionPageId = null;
    window.BrightdeskNotesService.addInkStroke(notebook, page.id, {
      color: state.notesInkColor,
      width: state.notesInkWidth,
      tool: 'pen',
      points
    }, 'local-owner');
    persist();
    renderNotesInk();
    renderToolbar();
    setStatus(t('notes.shapeAdded'));
    return true;
  } catch (error) {
    setStatus(error.message);
    renderNotesInk();
    return false;
  }
}

function drawInkSelectionLasso(context, points, width, height) {
  if (!Array.isArray(points) || points.length < 2) return;
  context.save();
  context.beginPath();
  points.forEach((point, index) => {
    const x = point[0] * width, y = point[1] * height;
    if (index === 0) context.moveTo(x, y); else context.lineTo(x, y);
  });
  if (points.length >= 3) context.closePath();
  context.fillStyle = 'rgba(49, 95, 206, 0.08)';
  context.strokeStyle = '#315fce';
  context.lineWidth = 1.5;
  context.setLineDash([6, 4]);
  if (points.length >= 3) context.fill();
  context.stroke();
  context.restore();
}

function renderNotesInk() {
  const canvas = $('notes-ink-canvas'), hint = $('notes-ink-hint'), page = activeNotesPage();
  if (!canvas || !hint) return;
  if (page && state.notesInkSelectionPageId && state.notesInkSelectionPageId !== page.id) {
    state.notesInkSelectedStrokeIndices = [];
    state.notesInkSelectionPageId = null;
    state.notesInkLassoPoints = [];
    state.notesActiveInkLasso = null;
    state.notesActiveInkMove = null;
  }
  canvas.hidden = !state.notesInkOpen;
  hint.hidden = !state.notesInkOpen;
  $('notes-ink-controls').hidden = !state.notesInkOpen;
  const highlighter = state.notesInkTool === 'highlighter';
  // With ink selected, the controls show the first selected stroke and change the selection.
  const selectedStroke = hasNotesInkSelectionHere() ? (activeNotesPage().inkStrokes || [])[state.notesInkSelectedStrokeIndices[0]] : null;
  const inkColour = selectedStroke ? selectedStroke.color : highlighter ? state.notesHighlighterColor : state.notesInkColor;
  const inkWidth = selectedStroke ? selectedStroke.width : highlighter ? state.notesHighlighterWidth : state.notesInkWidth;
  const colourWords = t(selectedStroke ? 'notes.selectedInkColour' : highlighter ? 'notes.highlighterColour' : 'notes.penColour');
  const widthWords = t(selectedStroke ? 'notes.selectedInkThickness' : highlighter ? 'notes.highlighterThickness' : 'notes.penThickness');
  $('notes-ink-color').value = inkColour;
  $('notes-ink-color-label').textContent = colourWords;
  $('notes-ink-color').setAttribute('aria-label', colourWords);
  $('notes-ink-width').min = highlighter && !selectedStroke ? '8' : '1';
  $('notes-ink-width').value = String(inkWidth);
  $('notes-ink-width-label').textContent = widthWords;
  $('notes-ink-width').setAttribute('aria-label', widthWords);
  $('notes-ink-width-value').textContent = t(highlighter ? 'notes.highlighterThicknessValue' : 'notes.penThicknessValue').replace('{value}', String(inkWidth));
  canvas.classList.toggle('is-erasing', Boolean(state.notesInkEraserMode));
  canvas.classList.toggle('is-lassoing', Boolean(state.notesInkSelectionMode));
  const hasInkSelection = Boolean(state.notesInkSelectedStrokeIndices.length);
  ['notes-ink-scale-up', 'notes-ink-scale-down', 'notes-ink-rotate-left', 'notes-ink-rotate-right'].forEach(id => {
    const button = $(id);
    if (button) button.disabled = !hasInkSelection;
  });
  canvas.setAttribute('aria-label', t(
    state.notesInkSelectionMode ? 'notes.lassoCanvasLabel' :
      state.notesInkEraserMode ? 'notes.eraserCanvasLabel' :
        state.notesInkTool === 'highlighter' ? 'notes.highlighterCanvasLabel' : 'notes.drawingCanvasLabel'
  ));
  hint.textContent = state.notesInkSelectionMode
    ? (state.notesInkSelectedStrokeIndices.length ? t('notes.inkMoveHint') : t('notes.lassoHint'))
    : state.notesInkEraserMode ? t('notes.eraserHint')
      : state.notesInkTool === 'highlighter' ? t('notes.highlighterHelp') : t('notes.drawHint');
  if (!state.notesInkOpen || !page) return;
  const width = Math.max(320, canvas.clientWidth || 320), height = Math.max(160, canvas.clientHeight || 180);
  const ratio = Math.max(1, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
  const context = canvas.getContext('2d');
  context.setTransform(ratio,0,0,ratio,0,0);
  context.clearRect(0,0,width,height);

  let previewUpdates = new Map();
  if (state.notesActiveInkMove?.pageId === page.id && state.notesInkSelectedStrokeIndices.length) {
    try {
      const preview = window.BrightdeskNotesCanvas.translateStrokes(
        page.inkStrokes || [],
        state.notesInkSelectedStrokeIndices,
        state.notesActiveInkMove.deltaX,
        state.notesActiveInkMove.deltaY
      );
      previewUpdates = new Map(preview.updates.map(item => [item.index, item.points]));
    } catch {}
  }
  const selected = new Set(state.notesInkSelectedStrokeIndices || []);
  (page.inkStrokes || []).forEach((stroke, index) => {
    const points = previewUpdates.get(index) || stroke.points;
    if (selected.has(index)) {
      drawInkStroke(context, { ...stroke, points, color: '#f0b44a', width: Math.min(20, (stroke.width || 2) + 5) }, width, height);
    }
    drawInkStroke(context, { ...stroke, points }, width, height);
  });
  if (state.notesActiveInkStroke?.pageId === page.id) drawInkStroke(context,state.notesActiveInkStroke,width,height);
  if (state.notesActiveInkLasso?.pageId === page.id) {
    drawInkSelectionLasso(context,state.notesInkLassoPoints,width,height);
  }
}

function inkPointFromEvent(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
  const y = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
  return [x,y];
}
function distanceToInkSegment(point, start, end, width, height) {
  const px = point[0] * width, py = point[1] * height;
  const ax = start[0] * width, ay = start[1] * height;
  const bx = end[0] * width, by = end[1] * height;
  const dx = bx - ax, dy = by - ay, lengthSquared = dx * dx + dy * dy;
  const projection = lengthSquared ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / lengthSquared)) : 0;
  return Math.hypot(px - (ax + projection * dx), py - (ay + projection * dy));
}
function eraseNotesInkAt(event) {
  const notebook = activeNotesNotebook(), page = activeNotesPage(), canvas = $('notes-ink-canvas');
  if (!notebook || !page || !canvas) return false;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return false;
  const point = inkPointFromEvent(event, canvas), strokes = page.inkStrokes || [];
  for (let index = strokes.length - 1; index >= 0; index -= 1) {
    const stroke = strokes[index];
    if (!Array.isArray(stroke.points) || stroke.points.length < 2) continue;
    const threshold = 14 + (Number(stroke.width) || 2) / 2;
    let nearest = Infinity;
    for (let pointIndex = 1; pointIndex < stroke.points.length; pointIndex += 1) {
      nearest = Math.min(nearest, distanceToInkSegment(point, stroke.points[pointIndex - 1], stroke.points[pointIndex], rect.width, rect.height));
      if (nearest <= threshold) break;
    }
    if (nearest <= threshold) {
      try {
        const removed = window.BrightdeskNotesService.removeInkStrokeAt(notebook, page.id, index, 'local-owner');
        if (removed) { persist(); setStatus(t('notes.strokeErased')); renderNotesInk(); }
        return Boolean(removed);
      } catch (error) { setStatus(error.message); return false; }
    }
  }
  setStatus(t('notes.noStrokeToErase'));
  return false;
}
function startNotesInk(event) {
  if (!state.notesInkOpen || event.button !== 0) return;
  const page = activeNotesPage();
  const notebook = activeNotesNotebook();
  if (!page || !notebook) return;
  event.preventDefault();
  const canvas = $('notes-ink-canvas');
  if (state.notesInkEraserMode) { eraseNotesInkAt(event); return; }

  const point = inkPointFromEvent(event, canvas);
  canvas.setPointerCapture?.(event.pointerId);

  if (state.notesInkSelectionMode) {
    if (state.notesInkSelectedStrokeIndices.length &&
        state.notesInkSelectionPageId === page.id) {
      state.notesActiveInkMove = {
        notebookId: notebook.id,
        pageId: page.id,
        strokeIndexes: [...state.notesInkSelectedStrokeIndices],
        startPoint: point,
        deltaX: 0,
        deltaY: 0
      };
    } else {
      state.notesInkSelectedStrokeIndices = [];
      state.notesInkSelectionPageId = page.id;
      state.notesInkLassoPoints = [point];
      state.notesActiveInkLasso = { notebookId: notebook.id, pageId: page.id };
    }
    renderNotesInk();
    return;
  }

  state.notesActiveInkStroke = {
    notebookId: notebook.id,
    pageId: page.id,
    color: state.notesInkTool === 'highlighter' ? state.notesHighlighterColor : state.notesInkColor,
    width: state.notesInkTool === 'highlighter' ? state.notesHighlighterWidth : state.notesInkWidth,
    tool: state.notesInkTool,
    points: [point]
  };
  const rect = canvas.getBoundingClientRect(), context = canvas.getContext('2d');
  context.save();
  context.globalAlpha = state.notesActiveInkStroke.tool === 'highlighter' ? 0.35 : 1;
  context.fillStyle = state.notesActiveInkStroke.color;
  context.beginPath();
  context.arc(point[0] * rect.width, point[1] * rect.height, Math.max(1, state.notesActiveInkStroke.width / 2), 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function continueNotesInk(event) {
  if (state.notesActiveInkLasso) {
    event.preventDefault();
    const canvas = $('notes-ink-canvas');
    const point = inkPointFromEvent(event, canvas);
    const points = state.notesInkLassoPoints;
    const previous = points[points.length - 1];
    if (Math.hypot(point[0] - previous[0], point[1] - previous[1]) >= 0.002) {
      if (points.length < window.BrightdeskNotesCanvas.MAX_LASSO_POINTS) points.push(point);
      else setStatus(t('notes.lassoLimit'));
    }
    renderNotesInk();
    return;
  }

  if (state.notesActiveInkMove) {
    event.preventDefault();
    const point = inkPointFromEvent(event, $('notes-ink-canvas'));
    state.notesActiveInkMove.deltaX = point[0] - state.notesActiveInkMove.startPoint[0];
    state.notesActiveInkMove.deltaY = point[1] - state.notesActiveInkMove.startPoint[1];
    renderNotesInk();
    return;
  }

  const stroke = state.notesActiveInkStroke;
  if (!stroke) return;
  event.preventDefault();
  if (stroke.points.length >= 5000) { finishNotesInk(); return; }
  const canvas = $('notes-ink-canvas'), rect = canvas.getBoundingClientRect();
  const previous = stroke.points[stroke.points.length - 1], next = inkPointFromEvent(event,canvas);
  stroke.points.push(next);
  drawInkStroke(canvas.getContext('2d'), { ...stroke, points: [previous, next] }, rect.width, rect.height);
}

function moveSelectedNotesInkByPixels(deltaX, deltaY) {
  const notebook = activeNotesNotebook();
  const page = activeNotesPage();
  const canvas = $('notes-ink-canvas');
  if (!notebook || !page || !canvas || state.notesInkSelectionPageId !== page.id ||
      !state.notesInkSelectedStrokeIndices.length) return false;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return false;
  try {
    const moved = window.BrightdeskNotesCanvas.translateStrokes(
      page.inkStrokes || [],
      state.notesInkSelectedStrokeIndices,
      deltaX / rect.width,
      deltaY / rect.height
    );
    const changed = window.BrightdeskNotesService.updateInkStrokePoints(
      notebook, page.id, moved.updates, 'local-owner'
    );
    if (changed) {
      persist();
      renderNotesInk();
      setStatus(t('notes.inkMoved').replace('{count}', String(changed)));
    }
    return Boolean(changed);
  } catch (error) {
    setStatus(error.message || 'Could not move the selected ink.');
    return false;
  }
}

// While ink is selected, the colour and thickness controls change the selected strokes instead of the pen.
function hasNotesInkSelectionHere() {
  const page = activeNotesPage();
  return Boolean(state.notesInkOpen && page && state.notesInkSelectionPageId === page.id && state.notesInkSelectedStrokeIndices.length);
}
function restyleSelectedNotesInk(style) {
  const notebook = activeNotesNotebook();
  const page = activeNotesPage();
  if (!notebook || !hasNotesInkSelectionHere()) return false;
  try {
    const changed = window.BrightdeskNotesService.restyleInkStrokes(
      notebook, page.id, state.notesInkSelectedStrokeIndices, style, 'local-owner'
    );
    if (changed) {
      persist();
      setStatus(t('notes.inkRestyled').replace('{count}', String(changed)));
    }
    renderNotesInk();
  } catch (error) {
    setStatus(error.message || 'Could not change the selected ink.');
  }
  return true;
}

function transformSelectedNotesInk(kind, value) {
  const notebook = activeNotesNotebook();
  const page = activeNotesPage();
  if (!notebook || !page || state.notesInkSelectionPageId !== page.id ||
      !state.notesInkSelectedStrokeIndices.length) return false;
  try {
    const transform = kind === 'scale'
      ? window.BrightdeskNotesCanvas.scaleStrokes
      : window.BrightdeskNotesCanvas.rotateStrokes;
    if (typeof transform !== 'function') throw new Error('This drawing transform is not available.');
    const result = transform(page.inkStrokes || [], state.notesInkSelectedStrokeIndices, value);
    const unchanged = result.updates.every(update =>
      JSON.stringify(update.points) === JSON.stringify(page.inkStrokes[update.index]?.points)
    );
    if (unchanged) {
      setStatus(t('notes.inkTransformNoChange'));
      return false;
    }
    const changed = window.BrightdeskNotesService.updateInkStrokePoints(
      notebook, page.id, result.updates, 'local-owner'
    );
    if (changed) {
      persist();
      renderNotesInk();
      setStatus(t('notes.inkTransformed').replace('{count}', String(changed)));
    }
    return Boolean(changed);
  } catch (error) {
    setStatus(error.message || 'Could not transform the selected ink.');
    return false;
  }
}

function handleNotesInkKeydown(event) {
  if (!state.notesInkOpen || !state.notesInkSelectionMode ||
      !state.notesInkSelectedStrokeIndices.length) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    state.notesInkSelectedStrokeIndices = [];
    state.notesInkSelectionPageId = null;
    renderNotesInk();
    setStatus(t('notes.noInkSelection'));
    return;
  }
  const step = event.shiftKey ? 20 : 4;
  const offsets = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step]
  };
  const offset = offsets[event.key];
  if (!offset) return;
  event.preventDefault();
  moveSelectedNotesInkByPixels(offset[0], offset[1]);
}

function cancelNotesInkPointer() {
  if (!state.notesActiveInkLasso && !state.notesActiveInkMove && !state.notesActiveInkStroke) return;
  state.notesActiveInkLasso = null;
  state.notesActiveInkMove = null;
  state.notesActiveInkStroke = null;
  state.notesInkLassoPoints = [];
  renderNotesInk();
  setStatus(t('notes.inkMoveCancelled'));
}

function finishNotesInk() {
  if (state.notesActiveInkLasso) {
    const active = state.notesActiveInkLasso;
    const polygon = state.notesInkLassoPoints;
    state.notesActiveInkLasso = null;
    state.notesInkLassoPoints = [];
    const notebook = getNotesWorkspace().notebooks.find(item => item.id === active.notebookId);
    const page = notebook && window.BrightdeskNotesService.getPage(notebook, active.pageId);
    try {
      const selected = page
        ? window.BrightdeskNotesCanvas.selectStrokesInPolygon(page.inkStrokes || [], polygon)
        : [];
      state.notesInkSelectedStrokeIndices = selected;
      state.notesInkSelectionPageId = active.pageId;
      setStatus(selected.length
        ? t('notes.inkSelected').replace('{count}', String(selected.length))
        : t('notes.noInkSelection'));
    } catch (error) {
      state.notesInkSelectedStrokeIndices = [];
      setStatus(error.message || t('notes.noInkSelection'));
    }
    renderNotesInk();
    return;
  }

  if (state.notesActiveInkMove) {
    const active = state.notesActiveInkMove;
    state.notesActiveInkMove = null;
    const notebook = getNotesWorkspace().notebooks.find(item => item.id === active.notebookId);
    const page = notebook && window.BrightdeskNotesService.getPage(notebook, active.pageId);
    if (notebook && page && (Math.abs(active.deltaX) > 0.0001 || Math.abs(active.deltaY) > 0.0001)) {
      try {
        const moved = window.BrightdeskNotesCanvas.translateStrokes(
          page.inkStrokes || [],
          active.strokeIndexes,
          active.deltaX,
          active.deltaY
        );
        const changed = window.BrightdeskNotesService.updateInkStrokePoints(
          notebook,
          active.pageId,
          moved.updates,
          'local-owner'
        );
        if (changed) {
          persist();
          setStatus(t('notes.inkMoved').replace('{count}', String(changed)));
        }
      } catch (error) {
        setStatus(error.message || 'Could not move the selected ink.');
      }
    }
    renderNotesInk();
    return;
  }

  const stroke = state.notesActiveInkStroke;
  if (!stroke) return;
  state.notesActiveInkStroke = null;
  const notebook = getNotesWorkspace().notebooks.find(item => item.id === stroke.notebookId);
  try {
    if (stroke.points.length >= 2 && notebook) {
      let completedStroke = stroke;
      if (state.notesAutomaticShapesEnabled && stroke.tool === 'pen' && stroke.points.length >= 4) {
        const rect = $('notes-ink-canvas').getBoundingClientRect();
        const recognised = window.BrightdeskNotesShapes.recogniseHandDrawnShape(
          stroke.points,
          { width: rect.width, height: rect.height }
        );
        if (recognised) {
          completedStroke = {
            ...stroke,
            points: recognised.points,
            recognition: {
              type: recognised.type,
              originalPoints: stroke.points.map(point => [...point])
            }
          };
          const labelKeys = {
            line: 'notes.shapeLine',
            rectangle: 'notes.shapeRectangle',
            ellipse: 'notes.shapeEllipse',
            triangle: 'notes.shapeTriangle'
          };
          setStatus(t('notes.autoShapeRecognised').replace('{shape}', t(labelKeys[recognised.type])));
        }
      }
      window.BrightdeskNotesService.addInkStroke(notebook, stroke.pageId, completedStroke, 'local-owner');
    }
    persist(); renderNotesInk();
  } catch (error) { setStatus(error.message); renderNotesInk(); }
}
let notesSearchRequestId = 0;
let notesSearchTimer = null;
const MAX_SEARCH_ATTACHMENT_COUNT = 1000;
const MAX_SEARCH_ATTACHMENT_CANDIDATES = 5000;
const MAX_SEARCH_ATTACHMENT_BYTES = 20 * 1024 * 1024;
const MAX_SEARCHABLE_ATTACHMENT_BYTES = 1024 * 1024;

function createNotesSearchSnippet(value, needle) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  const index = text.toLocaleLowerCase().indexOf(needle);
  if (index < 0) return '';
  const start = Math.max(0, index - 48);
  const end = Math.min(text.length, index + needle.length + 72);
  return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
}

function renderNotesSearchResults(query) {
  const requestId = ++notesSearchRequestId;
  if (notesSearchTimer !== null) window.clearTimeout(notesSearchTimer);
  notesSearchTimer = null;
  const needle = String(query || '').trim().toLocaleLowerCase();
  const host = $('notes-page-list');
  if (!needle) return;
  host.replaceChildren();
  const heading = document.createElement('small');
  heading.className = 'notes-search-summary';
  heading.textContent = 'Searching notebook pages and text attachments…';
  host.append(heading);
  notesSearchTimer = window.setTimeout(() => {
    notesSearchTimer = null;
    performNotesSearch(needle, requestId).catch(() => {
      if (requestId !== notesSearchRequestId) return;
      host.replaceChildren();
      const error = document.createElement('small');
      error.className = 'notes-search-summary';
      error.textContent = 'Search could not be completed. Your local notebook data has not been changed.';
      host.append(error);
    });
  }, 180);
}

async function performNotesSearch(needle, requestId) {
  const workspace = getNotesWorkspace();
  const resultsByPage = new Map();
  const attachmentCandidates = [];
  let unreadableAttachments = 0;
  let notSearchedAttachments = 0;
  let unreadPictures = 0;

  const addResult = (notebook, section, page, attachmentName = null) => {
    let result = resultsByPage.get(page.id);
    if (!result) {
      result = { notebook, section, page, attachmentNames: [], attachmentMatches: [], pageSnippet: '' };
      resultsByPage.set(page.id, result);
    }
    if (attachmentName && !result.attachmentNames.includes(attachmentName)) {
      result.attachmentNames.push(attachmentName);
    }
    return result;
  };

  workspace.notebooks.forEach(notebook => {
    (notebook.sections || []).forEach(section => {
      (section.pages || []).forEach(page => {
        const plainContent = String(page.content || '').replace(/<[^>]*>/g, ' ');
        const haystack = `${notebook.title} ${section.title} ${page.title} ${(page.tags || []).join(' ')} ${plainContent}`.toLocaleLowerCase();
        if (haystack.includes(needle)) {
          addResult(notebook, section, page);
          const snippet = createNotesSearchSnippet(plainContent, needle);
          if (snippet) resultsByPage.get(page.id).pageSnippet = snippet;
          return;
        }
        (page.attachments || []).forEach(attachment => {
          if (window.BrightdeskNotesWords.isPicture(attachment)) {
            if (typeof attachment.words !== 'string') unreadPictures += 1;
            else if (attachment.words.toLocaleLowerCase().includes(needle)) {
              addResult(notebook, section, page, attachment.fileName)
                .attachmentMatches.push({ fileName: attachment.fileName, snippet: createNotesSearchSnippet(attachment.words, needle) });
            }
            return;
          }
          if (!/\.(?:txt|md|csv|json)$/i.test(String(attachment.fileName || ''))) return;
          if (!Number.isSafeInteger(attachment.sizeBytes) || attachment.sizeBytes < 0 ||
              attachment.sizeBytes > MAX_SEARCHABLE_ATTACHMENT_BYTES) {
            notSearchedAttachments += 1;
            return;
          }
          if (attachmentCandidates.length >= MAX_SEARCH_ATTACHMENT_CANDIDATES) {
            notSearchedAttachments += 1;
            return;
          }
          attachmentCandidates.push({ notebook, section, page, attachment });
        });
      });
    });
  });

  attachmentCandidates.sort((a, b) => a.attachment.sizeBytes - b.attachment.sizeBytes);
  const selectedAttachments = [];
  let selectedBytes = 0;
  for (const candidate of attachmentCandidates) {
    const size = candidate.attachment.sizeBytes;
    if (selectedAttachments.length >= MAX_SEARCH_ATTACHMENT_COUNT ||
        selectedBytes + size > MAX_SEARCH_ATTACHMENT_BYTES) {
      notSearchedAttachments += 1;
      continue;
    }
    selectedAttachments.push(candidate);
    selectedBytes += size;
  }

  for (let offset = 0; offset < selectedAttachments.length; offset += 4) {
    if (requestId !== notesSearchRequestId) return;
    const batch = selectedAttachments.slice(offset, offset + 4);
    const outcomes = await Promise.all(batch.map(async candidate => {
      try {
        const value = await window.brightdesk.readNoteAttachmentText(candidate.attachment);
        return { candidate, text: String(value?.text || '') };
      } catch {
        return { candidate, error: true };
      }
    }));
    if (requestId !== notesSearchRequestId) return;
    outcomes.forEach(outcome => {
      if (outcome.error) {
        unreadableAttachments += 1;
        return;
      }
      const matchIndex = outcome.text.toLocaleLowerCase().indexOf(needle);
      if (matchIndex >= 0) {
        const result = addResult(outcome.candidate.notebook, outcome.candidate.section, outcome.candidate.page,
          outcome.candidate.attachment.fileName);
        const snippet = createNotesSearchSnippet(outcome.text, needle);
        result.attachmentMatches.push({ fileName: outcome.candidate.attachment.fileName, snippet });
      }
    });
  }

  if (requestId !== notesSearchRequestId || needle !== String(state.notesSearchQuery || '').trim().toLocaleLowerCase()) return;
  const results = [...resultsByPage.values()];
  const host = $('notes-page-list');
  host.replaceChildren();
  const heading = document.createElement('small');
  heading.className = 'notes-search-summary';
  heading.textContent = `${results.length} result${results.length === 1 ? '' : 's'}`;
  host.append(heading);
  results.slice(0, 100).forEach(result => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `notes-nav-item notes-search-result${result.page.id === activeNotesPage()?.id ? ' active' : ''}`;
    const location = `${result.notebook.title} · ${result.section.title} — ${result.page.title}`;
    button.textContent = result.attachmentNames.length
      ? `${location} · Attachment: ${result.attachmentNames.join(', ')}`
      : location;
    const snippetParts = [
      result.pageSnippet ? `Page: ${result.pageSnippet}` : '',
      ...result.attachmentMatches.map(match => `${match.fileName}: ${match.snippet}`)
    ].filter(Boolean);
    if (snippetParts.length) {
      button.title = `${button.textContent}\\n${snippetParts.join('\\n')}`;
      button.setAttribute('aria-label', `${button.textContent}. ${snippetParts.join('. ')}`);
    } else button.title = button.textContent;
    button.addEventListener('click', () => {
      const currentWorkspace = getNotesWorkspace();
      currentWorkspace.activeNotebookId = result.notebook.id;
      state.notesSectionGroupId = result.section.groupId || null;
      currentWorkspace.activeSectionId = result.section.id;
      currentWorkspace.activePageId = result.page.id;
      persist();
      renderNotesWorkspace();
    });
    host.append(button);
    if (snippetParts.length) {
      const snippet = document.createElement('small');
      snippet.className = 'notes-search-summary';
      snippet.textContent = snippetParts.join(' · ');
      host.append(snippet);
    }
  });
  if (results.length > 100) {
    const note = document.createElement('small');
    note.className = 'notes-search-summary';
    note.textContent = 'Showing the first 100 matches. Refine your search to see more.';
    host.append(note);
  }
  if (unreadPictures) {
    const note = document.createElement('small');
    note.className = 'notes-search-summary';
    note.textContent = `${unreadPictures} ${unreadPictures === 1 ? 'picture was' : 'pictures were'} not read yet. More results may follow.`;
    host.append(note);
    void window.BrightdeskNotesWords.readAll();
  }
  if (workspace.notebooks.some(notebook => notebook.sections.some(window.BrightdeskNotesLock.isLocked))) {
    const note = document.createElement('small');
    note.className = 'notes-search-summary';
    note.textContent = 'Locked sections were not searched.';
    host.append(note);
  }
  if (notSearchedAttachments) {
    const note = document.createElement('small');
    note.className = 'notes-search-summary';
    note.textContent = `${notSearchedAttachments} text attachment(s) were not checked because they exceed the per-file, item-count or overall search-size limit.`;
    host.append(note);
  }
  if (unreadableAttachments) {
    const note = document.createElement('small');
    note.className = 'notes-search-summary';
    note.textContent = `${unreadableAttachments} text attachment(s) could not be read or failed their integrity check.`;
    host.append(note);
  }
}

const NOTES_PINNED_PAGES_SHOWN = 50;
// Lists pinned pages from every notebook, newest pin first. Pages in locked sections are left out so their names stay hidden.
function renderNotesPinnedPages() {
  const workspace = getNotesWorkspace();
  const group = $('notes-pinned-pages'), host = $('notes-pinned-page-list');
  if (!group || !host) return;
  host.replaceChildren();
  const entries = [];
  for (const notebook of workspace.notebooks || []) {
    for (const section of notebook.sections || []) {
      if (window.BrightdeskNotesLock?.isLocked(section)) continue;
      for (const page of section.pages || []) if (page.pinnedAt) entries.push({ notebook, section, page });
    }
  }
  entries.sort((left, right) => Date.parse(right.page.pinnedAt) - Date.parse(left.page.pinnedAt));
  group.hidden = entries.length === 0;
  entries.slice(0, NOTES_PINNED_PAGES_SHOWN).forEach(({ notebook, section, page }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `notes-nav-item notes-pinned-page-item${page.id === workspace.activePageId ? ' active' : ''}`;
    button.textContent = page.title;
    button.title = `${page.title} — ${notebook.title} · ${section.title}`;
    button.addEventListener('click', () => {
      saveActiveNotesPage();
      workspace.activeNotebookId = notebook.id;
      workspace.activeSectionId = section.id;
      workspace.activePageId = page.id;
      state.notesSectionGroupId = section.groupId || null;
      persist();
      renderNotesWorkspace();
    });
    host.append(button);
  });
  if (entries.length > NOTES_PINNED_PAGES_SHOWN) {
    const note = document.createElement('small');
    note.className = 'notes-pinned-page-overflow';
    note.textContent = `Showing the ${NOTES_PINNED_PAGES_SHOWN} most recently pinned pages.`;
    host.append(note);
  }
}

function toggleNotesPagePin() {
  const notebook = activeNotesNotebook(), page = activeNotesPage();
  if (!notebook || !page) return;
  try {
    const pinnedAt = window.BrightdeskNotesService.setPagePinned(notebook, page.id, !page.pinnedAt, 'local-owner');
    persist();
    renderNotesWorkspace();
    setStatus(pinnedAt ? 'Page pinned' : 'Page unpinned');
  } catch (error) {
    setStatus(error.message || 'The page could not be pinned.');
  }
}

function renderNotesWorkspace() {
  const workspace = getNotesWorkspace(), notebook = activeNotesNotebook(), section = activeNotesSection(), page = activeNotesPage();
  const notebookList = $('notes-notebook-list'), groupList = $('notes-section-group-list'), sectionList = $('notes-section-list'), pageList = $('notes-page-list');
  if (!notebook || !section || !page) return;
  $('doc-title').value = notebook.title;
  $('notes-page-title').value = page.title;
  $('notes-page-tags').value = (page.tags || []).join(', ');
  renderNotesReminderStatus(page);
  const pinButton = $('notes-toggle-page-pin');
  pinButton.textContent = page.pinnedAt ? 'Unpin page' : 'Pin page';
  pinButton.setAttribute('aria-pressed', String(Boolean(page.pinnedAt)));
  $('notes-editor').innerHTML = page.format === 'html' ? safeHtml(page.content, true) : (page.content ? `<p>${escapeHtml(page.content).replace(/\n/g, '<br>')}</p>` : '');
  activateNotesCanvasBlocks($('notes-editor'));
  window.BrightdeskNotesDiagrams.renderStoredDiagrams($('notes-editor'), t('notes.editDiagramSource'));
  window.BrightdeskNotesPartsWindow.draw($('notes-editor'));
  $('notes-editor').style.backgroundColor = page.backgroundColor || '#ffffff';
  $('notes-editor').dataset.backgroundPattern = page.backgroundPattern || 'none';
  $('notes-page-background').value = page.backgroundColor || '#ffffff';
  $('notes-page-pattern').value = page.backgroundPattern || 'none';
  const activeGroup = (notebook.sectionGroups || []).find(group => group.id === section.groupId);
  $('notes-location-label').textContent = activeGroup ? `${notebook.title} · ${activeGroup.title} · ${section.title}` : `${notebook.title} · ${section.title}`;
  const groupSelect = $('notes-move-section-group');
  groupSelect.replaceChildren();
  const ungroupedOption = document.createElement('option'); ungroupedOption.value = ''; ungroupedOption.textContent = 'All sections'; groupSelect.append(ungroupedOption);
  (notebook.sectionGroups || []).forEach(group => {
    const option = document.createElement('option'); option.value = group.id; option.textContent = group.title; groupSelect.append(option);
  });
  groupSelect.value = section.groupId || '';
  renderNotesMovePageParents(section.id);
  renderNotesPageReorderControls();
  $('notes-notebook-color').value = notebook.color || '';
  $('notes-section-color').value = section.color || '';
  notebookList.replaceChildren(); sectionList.replaceChildren(); pageList.replaceChildren();
  renderNotesPinnedPages();
  workspace.notebooks.forEach(item => {
    const button = document.createElement('button'); button.type = 'button';
    button.className = `notes-nav-item${item.id === notebook.id ? ' active' : ''}`; button.textContent = item.title;
    if (item.color) button.style.borderLeft = `3px solid ${item.color}`;
    button.addEventListener('click', () => {
      workspace.activeNotebookId = item.id;
      state.notesSectionGroupId = null;
      workspace.activeSectionId = item.sections[0]?.id || null;
      workspace.activePageId = item.sections[0]?.pages[0]?.id || null;
      state.docs.notes.title = item.title; persist(); renderNotesWorkspace();
    });
    notebookList.append(button);
  });
  const activeNotebookIndex = workspace.notebooks.findIndex(item => item.id === notebook.id);
  $('notes-move-notebook-up').disabled = activeNotebookIndex <= 0;
  $('notes-move-notebook-down').disabled = activeNotebookIndex < 0 || activeNotebookIndex >= workspace.notebooks.length - 1;
  const sectionDestination = $('notes-move-section-notebook');
  sectionDestination.replaceChildren();
  const sectionDestinationPlaceholder = document.createElement('option');
  sectionDestinationPlaceholder.value = '';
  sectionDestinationPlaceholder.textContent = 'Choose destination notebook';
  sectionDestination.append(sectionDestinationPlaceholder);
  workspace.notebooks.filter(item => item.id !== notebook.id).forEach(item => {
    const option = document.createElement('option');
    option.value = item.id;
    option.textContent = item.title;
    sectionDestination.append(option);
  });
  $('notes-move-section-to-notebook').disabled = notebook.sections.length <= 1 || !workspace.notebooks.some(item => item.id !== notebook.id);
  groupList.replaceChildren();
  const allSections = document.createElement('button'); allSections.type = 'button';
  allSections.className = `notes-nav-item${state.notesSectionGroupId === null ? ' active' : ''}`;
  allSections.textContent = 'All sections';
  allSections.addEventListener('click', () => { state.notesSectionGroupId = null; workspace.activeSectionId = notebook.sections[0]?.id || null; workspace.activePageId = notebook.sections[0]?.pages[0]?.id || null; persist(); renderNotesWorkspace(); });
  groupList.append(allSections);
  (notebook.sectionGroups || []).slice().sort((a,b) => a.order - b.order).forEach(group => {
    const button = document.createElement('button'); button.type = 'button';
    button.className = `notes-nav-item${group.id === state.notesSectionGroupId ? ' active' : ''}`;
    button.textContent = group.title;
    button.addEventListener('click', () => {
      state.notesSectionGroupId = group.id;
      let first = notebook.sections.find(item => item.groupId === group.id);
      if (!first) {
        first = window.BrightdeskNotesService.createSection(notebook, { title: 'General', groupId: group.id });
        const page = window.BrightdeskNotesService.createPage(notebook, first.id, { title: 'New page' });
        workspace.activePageId = page.id;
      } else workspace.activePageId = first.pages[0]?.id || null;
      workspace.activeSectionId = first.id;
      persist(); renderNotesWorkspace();
    });
    groupList.append(button);
  });
  const selectedGroupExists = (notebook.sectionGroups || []).some(group => group.id === state.notesSectionGroupId);
  $('notes-rename-section-group').disabled = !selectedGroupExists;
  $('notes-delete-section-group').disabled = !selectedGroupExists;
  sectionList.replaceChildren();
  notebook.sections.filter(item => state.notesSectionGroupId === null || item.groupId === state.notesSectionGroupId).slice().sort((a,b) => a.order - b.order).forEach(item => {
    const button = document.createElement('button'); button.type = 'button';
    button.className = `notes-section-tab${item.id === section.id ? ' active' : ''}`; button.textContent = item.title;
    if (item.id === section.id) button.setAttribute('aria-current', 'page');
    if (item.color) button.style.setProperty('--notes-section-accent', item.color);
    button.addEventListener('click', () => {
      workspace.activeSectionId = item.id;
      workspace.activePageId = item.pages[0]?.id || null;
      if (!item.pages.length) window.BrightdeskNotesService.createPage(notebook, item.id, { title: 'New page' });
      workspace.activePageId = item.pages[0]?.id || item.pages[item.pages.length - 1]?.id || null;
      persist(); renderNotesWorkspace();
    });
    sectionList.append(button);
  });
  const orderedSections = notebook.sections.slice().sort((left, right) => left.order - right.order);
  const activeSectionIndex = orderedSections.findIndex(item => item.id === section.id);
  $('notes-move-section-up').disabled = activeSectionIndex <= 0;
  $('notes-move-section-down').disabled = activeSectionIndex < 0 || activeSectionIndex >= orderedSections.length - 1;
  const addPageTree = (parentId, depth) => {
    section.pages.filter(item => (item.parentPageId || null) === parentId).sort((a,b) => a.order - b.order).forEach(item => {
      const button = document.createElement('button'); button.type = 'button';
      button.className = `notes-nav-item notes-page-nav-item${item.id === page.id ? ' active' : ''}`;
      button.style.paddingLeft = `${10 + depth * 16}px`; button.textContent = item.title;
      button.addEventListener('click', () => { workspace.activePageId = item.id; persist(); renderNotesWorkspace(); });
      pageList.append(button); addPageTree(item.id, depth + 1);
    });
  };
  addPageTree(null, 0);
  renderNotesRecycleBin(notebook);
  if (state.notesSearchQuery) renderNotesSearchResults(state.notesSearchQuery);
  else {
    notesSearchRequestId += 1;
    if (notesSearchTimer !== null) window.clearTimeout(notesSearchTimer);
    notesSearchTimer = null;
  }
  $('notes-add-subpage').disabled = !page;
  renderNotesInk();
  renderNotesAttachments();
  renderNotesBacklinks();
  renderNotesVersions();
  renderNotesPermissions();
  if (window.BrightdeskFrame?.isStarted()) window.BrightdeskProductWindow.arrange();
}
function renderNotesRecycleBin(notebook) {
  const host = $('notes-recycle-list');
  const count = $('notes-recycle-count');
  const entries = window.BrightdeskNotesService.listRecycledPages(notebook);
  const notebooks = window.BrightdeskNotesService.listRecycledNotebooks(getNotesWorkspace());
  count.textContent = String(entries.length + notebooks.length);
  host.replaceChildren(...notebooks.map(drawDeletedNotesNotebook));
  if (!entries.length && !notebooks.length) {
    const empty = document.createElement('p');
    empty.className = 'notes-recycle-empty';
    empty.textContent = t('notes.recycleBinEmpty');
    host.append(empty);
    return;
  }
  entries.forEach(entry => {
    const row = document.createElement('article');
    row.className = 'notes-recycle-item';
    const details = document.createElement('div');
    details.className = 'notes-recycle-item-details';
    const title = document.createElement('strong');
    title.textContent = entry.title;
    const meta = document.createElement('small');
    const deleted = new Date(entry.deletedAt);
    const when = Number.isFinite(deleted.getTime()) ? deleted.toLocaleString() : entry.deletedAt;
    meta.textContent = `${entry.originalSectionTitle} · ${entry.pageCount} ${entry.pageCount === 1 ? 'page' : 'pages'} · ${when}`;
    details.append(title, meta);
    const actions = document.createElement('div');
    actions.className = 'notes-recycle-actions';
    const restore = document.createElement('button');
    restore.type = 'button';
    restore.className = 'secondary';
    restore.textContent = t('notes.restorePage');
    restore.addEventListener('click', () => {
      try {
        const result = window.BrightdeskNotesService.restoreRecycledPage(notebook, entry.id, 'local-owner');
        const workspace = getNotesWorkspace();
        workspace.activeSectionId = result.sectionId;
        workspace.activePageId = result.pageId;
        const section = notebook.sections.find(item => item.id === result.sectionId);
        state.notesSectionGroupId = section?.groupId || null;
        persist();
        renderNotesWorkspace();
        setStatus(t('notes.recycleBinRestored'));
      } catch (error) { setStatus(error.message); }
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'secondary danger';
    remove.textContent = t('notes.deletePermanently');
    remove.addEventListener('click', () => permanentlyDeleteRecycledNotesPage(entry.id));
    actions.append(restore, remove);
    row.append(details, actions);
    host.append(row);
  });
}

function drawDeletedNotesNotebook(entry) {
  const row = document.createElement('article');
  row.className = 'notes-recycle-item';
  const details = document.createElement('div');
  details.className = 'notes-recycle-item-details';
  const title = document.createElement('strong');
  title.textContent = entry.title;
  const meta = document.createElement('small');
  meta.textContent = `Notebook · ${entry.pageCount} ${entry.pageCount === 1 ? 'page' : 'pages'} · ${new Date(entry.deletedAt).toLocaleString()}`;
  details.append(title, meta);
  const actions = document.createElement('div');
  actions.className = 'notes-recycle-actions';
  const restore = document.createElement('button');
  restore.type = 'button';
  restore.className = 'secondary';
  restore.textContent = 'Restore notebook';
  restore.addEventListener('click', () => {
    try {
      const notebook = window.BrightdeskNotesService.restoreRecycledNotebook(getNotesWorkspace(), entry.id, 'local-owner');
      openNotesNotebook(notebook);
      setStatus(`${notebook.title} restored.`);
    } catch (error) { setStatus(error.message); }
  });
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'secondary danger';
  remove.textContent = t('notes.deletePermanently');
  remove.addEventListener('click', async () => {
    if (!confirm(`Permanently delete the notebook “${entry.title}”, all its pages and their attachments? This cannot be undone.`)) return;
    try {
      const removed = window.BrightdeskNotesService.permanentlyDeleteRecycledNotebook(getNotesWorkspace(), entry.id, 'local-owner');
      persist();
      renderNotesWorkspace();
      const kept = await removeNotesAttachmentFiles(removed.attachments);
      setStatus(kept ? 'Notebook deleted, but some attachment files could not be cleaned up.' : 'Notebook permanently deleted.');
    } catch (error) { setStatus(error.message); }
  });
  actions.append(restore, remove);
  row.append(details, actions);
  return row;
}

function openNotesNotebook(notebook) {
  const workspace = getNotesWorkspace(), section = notebook.sections[0];
  state.notesSectionGroupId = section.groupId || null;
  workspace.activeNotebookId = notebook.id;
  workspace.activeSectionId = section.id;
  workspace.activePageId = section.pages[0]?.id || null;
  persist();
  renderNotesWorkspace();
}

// Says how many files could not be removed.
async function removeNotesAttachmentFiles(attachments) {
  let failures = 0;
  for (const attachment of attachments) {
    try { await window.brightdesk.removeNoteAttachment(attachment); }
    catch (error) { failures++; console.warn('A recycled Notes attachment could not be cleaned up.', error); }
  }
  return failures;
}

async function deleteNotesSection() {
  const notebook = activeNotesNotebook(), section = activeNotesSection();
  if (!notebook || !section || window.BrightdeskNotesLock.refuse()) return;
  const forGood = Boolean(section.protection);
  if (!confirm(`Delete the section “${section.title}”? ${forGood ? 'It has a password, so its pages are deleted for good. They do not go to the recycle bin.' : 'Its pages go to the recycle bin, and restoring one brings the section back.'}`)) return;
  try {
    saveActiveNotesPage();
    const result = forGood
      ? window.BrightdeskNotesService.deleteProtectedSection(notebook, section.id, 'local-owner')
      : window.BrightdeskNotesService.recycleSection(notebook, section.id, 'local-owner');
    openNotesNotebook(notebook);
    await syncNotesReminders();
    if (forGood) await removeNotesAttachmentFiles(result.attachments);
    setStatus(forGood ? `${section.title} is deleted.` : `${result.title} deleted. ${result.pageCount} ${result.pageCount === 1 ? 'page is' : 'pages are'} in the recycle bin.`);
  } catch (error) { alert(error.message); }
}

async function deleteNotesNotebook() {
  const notebook = activeNotesNotebook();
  if (!notebook) return;
  if (!confirm(`Delete the notebook “${notebook.title}”? You can restore it from the recycle bin.`)) return;
  try {
    saveActiveNotesPage();
    // Open protected sections are locked first, so the recycle bin never holds their pages.
    await window.BrightdeskNotesLock.lockNotebook(notebook);
    const workspace = getNotesWorkspace();
    window.BrightdeskNotesService.recycleNotebook(workspace, notebook.id, 'local-owner');
    openNotesNotebook(workspace.notebooks[0]);
    await syncNotesReminders();
    setStatus(`${notebook.title} is in the recycle bin.`);
  } catch (error) { alert(error.message); }
}

async function permanentlyDeleteRecycledNotesPage(recycledId) {
  const notebook = activeNotesNotebook();
  if (!notebook || !confirm(t('notes.recycleBinConfirmDelete'))) return;
  try {
    const removed = window.BrightdeskNotesService.permanentlyDeleteRecycledPage(notebook, recycledId, 'local-owner');
    persist();
    renderNotesWorkspace();
    let cleanupFailures = 0;
    for (const attachment of removed.attachments) {
      try { await window.brightdesk.removeNoteAttachment(attachment); }
      catch (error) { cleanupFailures++; console.warn('A recycled Notes attachment could not be cleaned up.', error); }
    }
    setStatus(cleanupFailures ? t('notes.recycleBinDeletedWithOrphanedFiles') : t('notes.recycleBinDeleted'));
  } catch (error) { setStatus(error.message); }
}

function reorderNotesNotebook(direction) {
  const workspace = getNotesWorkspace(), notebook = activeNotesNotebook();
  if (!workspace || !notebook) return;
  try {
    const result = window.BrightdeskNotesService.moveNotebook(workspace, notebook.id, direction, 'local-owner');
    if (!result.moved) {
      setStatus(direction < 0 ? 'This notebook is already first.' : 'This notebook is already last.');
      return;
    }
    persist();
    renderNotesWorkspace();
    setStatus(direction < 0 ? 'Notebook moved up.' : 'Notebook moved down.');
  } catch (error) { setStatus(error.message); }
}

function reorderNotesSection(direction) {
  const notebook = activeNotesNotebook(), section = activeNotesSection();
  if (!notebook || !section) return;
  try {
    const result = window.BrightdeskNotesService.moveSectionSibling(notebook, section.id, direction, 'local-owner');
    if (!result.moved) {
      setStatus(direction < 0 ? 'This section is already first.' : 'This section is already last.');
      return;
    }
    persist();
    renderNotesWorkspace();
    setStatus(direction < 0 ? 'Section moved up.' : 'Section moved down.');
  } catch (error) { setStatus(error.message); }
}

function moveNotesSectionToNotebook() {
  const workspace = getNotesWorkspace();
  const source = activeNotesNotebook();
  const section = activeNotesSection();
  const page = activeNotesPage();
  const targetId = $('notes-move-section-notebook').value;
  const target = workspace?.notebooks?.find(item => item.id === targetId);
  if (!workspace || !source || !section || !target || source.id === target.id) return;
  const confirmed = confirm(
    `Move “${section.title}” from “${source.title}” to “${target.title}”?

People who can access the destination notebook may also gain access to this section. Its previous section-group placement will be cleared. Only an owner of both notebooks can complete this move.`
  );
  if (!confirmed) return;
  try {
    saveActiveNotesPage();
    const result = window.BrightdeskNotesService.moveSectionToNotebook(
      workspace, source.id, section.id, target.id, 'local-owner'
    );
    workspace.activeNotebookId = target.id;
    workspace.activeSectionId = result.section.id;
    if (page) workspace.activePageId = page.id;
    state.notesSectionGroupId = null;
    state.docs.notes.title = target.title;
    persist();
    renderNotesWorkspace();
    setStatus(`Moved “${result.section.title}” to “${target.title}”.`);
  } catch (error) {
    setStatus(error.message);
    renderNotesWorkspace();
  }
}

async function createNotesNotebook() {
  const title = await askNotes('Notebook name', 'My notebook');
  if (title === null) return;
  try {
    const created = window.BrightdeskNotesService.createNotesWorkspace({ ownerId: 'local-owner', notebookTitle: title, pageTitle: 'Welcome' });
    const workspace = getNotesWorkspace();
    const notebook = created.notebooks[0];
    workspace.notebooks.push(notebook);
    state.notesSectionGroupId = null;
    workspace.activeNotebookId = notebook.id; workspace.activeSectionId = notebook.sections[0].id; workspace.activePageId = notebook.sections[0].pages[0].id;
    state.docs.notes.title = notebook.title; state.docs.notes.text = '';
    persist(); renderNotesWorkspace();
  } catch (error) { setStatus(error.message); }
}
function uniqueImportedNotebookTitle(title, usedTitles) {
  const base = String(title || 'Imported notebook').trim().slice(0, 200) || 'Imported notebook';
  let candidate = base, suffix = 2;
  while (usedTitles.has(candidate.toLocaleLowerCase())) {
    const tail = ` (${suffix++})`;
    candidate = base.slice(0, 200 - tail.length).trimEnd() + tail;
  }
  usedTitles.add(candidate.toLocaleLowerCase());
  return candidate;
}

function setImportedPageContent(page, importedPage) {
  page.title = importedPage.title;
  page.content = safeHtml(importedPage.content);
  page.format = 'html';
  page.tags = Array.isArray(importedPage.tags) ? importedPage.tags.slice(0, 20) : [];
  page.updatedAt = new Date().toISOString();
}

function restoreNotesMarkdownDiagrams(markdownHtml) {
  const parsed = new DOMParser().parseFromString(String(markdownHtml || ''), 'text/html');
  const sourceBlocks = parsed.querySelectorAll('pre > code.language-brightdesk-diagram');
  for (const code of sourceBlocks) {
    const source = code.textContent || '';
    try {
      const model = window.BrightdeskNotesDiagrams.parseDiagramSource(source);
      const diagram = parsed.createElement('pre');
      diagram.className = 'notes-diagram-source';
      diagram.setAttribute('data-notes-diagram', '1');
      diagram.setAttribute('data-diagram-type', model.type);
      diagram.setAttribute('contenteditable', 'false');
      diagram.textContent = source;
      code.parentElement.replaceWith(diagram);
    } catch {
      // Keep invalid or unsupported fenced content as ordinary, escaped code.
    }
  }
  return parsed.body.innerHTML;
}

async function importNotesMarkdownFile(event) {
  const input = event?.target || $('notes-markdown-file');
  const file = input.files?.[0];
  if (!file) return;

  try {
    const fileName = String(file.name || '');
    const extension = fileName.split('.').pop().toLowerCase();
    if (!['md', 'markdown', 'txt', 'html', 'htm'].includes(extension)) {
      throw new Error('Choose a Markdown (.md), text (.txt) or HTML (.html) file.');
    }
    if (file.size > 10 * 1024 * 1024) throw new Error('The import file exceeds the 10 MB limit.');

    const bytes = await file.arrayBuffer();
    const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
    let importedContent = '';
    let importedFormat = 'html';
    let previewSource = source;

    if (extension === 'md' || extension === 'markdown') {
      if (!window.BrightdeskNotesMarkdown?.markdownToHtml) throw new Error('The local Markdown importer is not available.');
      const markdownHtml = window.BrightdeskNotesMarkdown.markdownToHtml(source);
      importedContent = safeHtml(restoreNotesMarkdownDiagrams(markdownHtml));
    } else if (extension === 'txt') {
      importedContent = source;
      importedFormat = 'text';
    } else {
      const parsed = new DOMParser().parseFromString(source, 'text/html');
      parsed.querySelectorAll('script,style,iframe,object,embed,svg,math,template,noscript,form,input,button,video,audio,source,meta,link')
        .forEach(element => element.remove());
      parsed.querySelectorAll('img').forEach(image => {
        const alt = String(image.getAttribute('alt') || '').trim();
        image.replaceWith(document.createTextNode(alt ? `[Image: ${alt}]` : '[Image]'));
      });
      previewSource = parsed.body.textContent || '';
      importedContent = safeHtml(parsed.body.innerHTML);
    }

    const preview = previewSource.split(/\r?\n/).filter(line => line.trim()).slice(0, 10).join('\n').slice(0, 900);
    const approved = confirm(
      t('notes.fileImportPrompt') + '\n\n' +
      fileName + '\n\n' +
      (preview || '(Empty file)') + '\n\n' +
      'This preview does not change your notebook.'
    );
    if (!approved) return;

    const notebook = activeNotesNotebook();
    const section = activeNotesSection();
    if (!notebook || !section) throw new Error('Open a notebook section before importing a file.');
    if (!window.BrightdeskNotesService.can(notebook, 'local-owner', 'edit', { type: 'section', id: section.id })) {
      throw new Error('You do not have permission to add pages to this section.');
    }

    saveActiveNotesPage();
    const title = fileName.replace(/\.(?:md|markdown|txt|html|htm)$/i, '').trim().slice(0, 180) || 'Imported page';
    const page = window.BrightdeskNotesService.createPage(notebook, section.id, {
      title,
      content: importedContent,
      format: importedFormat
    });
    const workspace = getNotesWorkspace();
    workspace.activeSectionId = section.id;
    workspace.activePageId = page.id;
    state.notesSectionGroupId = section.groupId || null;
    persist();
    renderNotesWorkspace();
    window.BrightdeskNotesDiagrams.renderStoredDiagrams($('notes-editor'), t('notes.editDiagramSource'));
    setStatus(t('notes.fileImported').replace('{name}', fileName));
  } catch (error) {
    setStatus(t('notes.fileImportFailed') + ' ' + (error.message || ''));
  } finally {
    if (input) input.value = '';
  }
}

async function exportNotesMarkdownFile() {
  const page = activeNotesPage();
  if (!page) return;
  try {
    if (!window.BrightdeskNotesMarkdown?.htmlToMarkdown) throw new Error('The local Markdown exporter is not available.');
    saveActiveNotesPage();
    const currentPage = activeNotesPage();
    const markdown = window.BrightdeskNotesMarkdown.htmlToMarkdown(currentPage.content || '', {
      equationLabelPrefix: t('notes.equationLabel')
    });
    const title = currentPage.title || 'Brightdesk Notes page';
    const result = await window.brightdesk.exportFile({ kind: 'notes', title, text: markdown });
    if (!result?.canceled) setStatus(t('notes.markdownExported'));
  } catch (error) {
    setStatus(t('notes.markdownImportFailed') + ' ' + (error.message || ''));
  }
}

let activeNotesOneNoteImport = false;
let activeNotesOneNoteCancellationRequested = false;

function throwIfNotesOneNoteImportCancelled() {
  if (!activeNotesOneNoteCancellationRequested) return;
  const error = new Error('OneNote import was cancelled.');
  error.name = 'AbortError';
  throw error;
}

async function cancelNotesOneNoteImport() {
  if (!activeNotesOneNoteImport) return;
  activeNotesOneNoteCancellationRequested = true;
  const cancelButton = $('notes-cancel-onenote');
  cancelButton.disabled = true;
  setStatus(t('notes.oneNoteImportCancelling'));
  try {
    await window.brightdesk.cancelOneNoteImport?.();
  } catch (error) {
    setStatus(t('notes.oneNoteCancelFailed') + ' ' + (error.message || 'Unknown error.'));
  }
}

async function importNotesOneNote() {
  const button = $('notes-import-onenote');
  const cancelButton = $('notes-cancel-onenote');
  if (button.disabled) return;
  button.disabled = true;
  activeNotesOneNoteImport = true;
  activeNotesOneNoteCancellationRequested = false;
  cancelButton.hidden = false;
  cancelButton.disabled = false;
  let originalWorkspace = null;
  let workspaceCommitted = false;
  const importedAttachmentMetadata = [];

  try {
    if (!window.brightdesk?.inspectOneNote || !window.BrightdeskNotesOneNoteImport?.createOneNoteImportPlan) {
      throw new Error('The local OneNote import helper is not available in this Brightdesk build.');
    }
    setStatus('Choose a OneNote .one section, .onetoc2 notebook index or .onepkg notebook package. It will be inspected locally.');
    const inspected = await window.brightdesk.inspectOneNote();
    throwIfNotesOneNoteImportCancelled();
    if (!inspected || inspected.canceled) {
      setStatus(t('notes.oneNoteImportCancelled'));
      return;
    }

    throwIfNotesOneNoteImportCancelled();
    const plan = window.BrightdeskNotesOneNoteImport.createOneNoteImportPlan(inspected.response, {
      reportLabels: {
        title: t('notes.oneNoteReportTitle'),
        intro: t('notes.oneNoteReportIntro'),
        totalWarnings: t('notes.oneNoteReportTotalWarnings'),
        detailsListed: t('notes.oneNoteReportDetailsListed'),
        additionalTitle: t('notes.oneNoteReportAdditionalTitle'),
        additionalDescription: t('notes.oneNoteReportAdditionalDescription'),
        pageLabel: t('notes.oneNoteReportPageLabel'),
        sourcePageIdLabel: t('notes.oneNoteReportSourcePageIdLabel'),
        codeLabel: t('notes.oneNoteReportCodeLabel')
      }
    });
    const importedNotebook = plan.workspace.notebooks[0];
    if (!importedNotebook) throw new Error('The OneNote parser did not return an importable notebook.');
    const warningPreview = plan.warnings.slice(0, 6)
      .map(warning => {
        const location = warning.pageTitle
          ? 'Page "' + warning.pageTitle + '": '
          : warning.scope && warning.scope !== 'notebook'
            ? warning.scope + ': '
            : '';
        return '• ' + location + warning.message;
      })
      .join('\n');
    const omittedWarnings = plan.warnings.length > 6
      ? '\n…' + (plan.warnings.length - 6) + ' more warning(s).'
      : '';
    const warningSummary = plan.warnings.length
      ? '\n\nImport warnings (' + plan.warnings.length + '):\n' + warningPreview + omittedWarnings
      : '';
    const attachmentBytes = plan.attachments.reduce((sum, item) => sum + item.sizeBytes, 0);
    const importDetails =
      'File: ' + inspected.fileName + '\n' +
      'Notebook: ' + importedNotebook.title + '\n' +
      'Sections: ' + plan.summary.sections + '\n' +
      'Section groups: ' + plan.summary.sectionGroups + '\n' +
      'Pages: ' + plan.summary.pages + '\n' +
      'Import report page: ' + (plan.summary.reportPages ? 'Included' : plan.summary.reportOmitted ? 'Omitted because the notebook page limit was reached' : 'Not needed; no warnings were found') + '\n' +
      'Attachments: ' + plan.summary.attachments + ' (' + (attachmentBytes / (1024 * 1024)).toFixed(1) + ' MB)\n' +
      'Staged files: ' + inspected.fileCount + '\n' +
      'Staged size: ' + (inspected.totalBytes / (1024 * 1024)).toFixed(1) + ' MB';

    const approved = confirm(
      t('notes.oneNoteImportPrompt') + '\n\n' + importDetails + warningSummary +
      '\n\nThe selected OneNote source will not be modified. Supported images and embedded files will be copied into the local Notes attachment store and linked to their pages. Handwriting will be converted into editable strokes; exact page placement and some pen effects may be approximated. Other unsupported OneNote objects will be listed as warnings. Nothing will be uploaded or shared online.\n\nImport this notebook?'
    );
    if (!approved) {
      setStatus(t('notes.oneNoteImportCancelled'));
      return;
    }
    throwIfNotesOneNoteImportCancelled();

    const existingWorkspace = getNotesWorkspace();
    originalWorkspace = clone(existingWorkspace);
    if (existingWorkspace.notebooks.length >= 200) {
      throw new Error('This import would exceed the 200-notebook limit. Remove or export a notebook before importing.');
    }

    const stagedWorkspace = clone(existingWorkspace);
    const stagedNotebook = clone(importedNotebook);
    const existingIds = new Set(stagedWorkspace.notebooks.map(notebook => notebook.id));
    if (existingIds.has(stagedNotebook.id)) {
      throw new Error('A notebook with the imported identity already exists. The source was not added.');
    }
    for (const section of stagedNotebook.sections) {
      for (const page of section.pages) {
        page.content = safeHtml(page.content);
        page.format = 'html';
      }
    }

    // The helper has already validated and hashed every staged payload. Import each
    // byte sequence into the trusted local store, then link it only to its owning page.
    for (let index = 0; index < plan.attachments.length; index += 1) {
      throwIfNotesOneNoteImportCancelled();
      const attachment = plan.attachments[index];
      setStatus('Saving OneNote attachment ' + (index + 1) + ' of ' + plan.attachments.length + ' locally…');
      const metadata = await window.brightdesk.importNoteAttachment(attachment.fileName, attachment.data);
      importedAttachmentMetadata.push(metadata);
      throwIfNotesOneNoteImportCancelled();
    }
    throwIfNotesOneNoteImportCancelled();
    const storedBySourceId = new Map(plan.attachments.map((item, index) => [
      item.id, importedAttachmentMetadata[index]
    ]));
    throwIfNotesOneNoteImportCancelled();
    for (const assignment of plan.attachmentAssignments) {
      const section = stagedNotebook.sections.find(item => item.id === assignment.sectionId);
      const page = section && window.BrightdeskNotesService.getPage(stagedNotebook, assignment.pageId);
      const metadata = storedBySourceId.get(assignment.attachmentId);
      if (!page || !metadata) throw new Error('A OneNote attachment could not be linked to its imported page.');
      if (!Array.isArray(page.attachments)) page.attachments = [];
      if (!page.attachments.some(item => item.id === metadata.id)) page.attachments.push(metadata);
    }

    stagedWorkspace.notebooks.push(stagedNotebook);
    stagedWorkspace.activeNotebookId = stagedNotebook.id;
    stagedWorkspace.activeSectionId = plan.sectionId;
    stagedWorkspace.activePageId = plan.pageId;
    stagedWorkspace.title = stagedNotebook.title;
    stagedWorkspace.text = '';

    throwIfNotesOneNoteImportCancelled();
    window.BrightdeskNotesService.validateNotesDocument(stagedWorkspace);
    throwIfNotesOneNoteImportCancelled();
    state.docs.notes = stagedWorkspace;
    workspaceCommitted = true;
    state.notesSectionGroupId = null;
    persist();
    renderNotesWorkspace();
    const warningSuffix = plan.warnings.length
      ? ' ' + plan.warnings.length + ' item(s) need review in the import warnings.'
      : '';
    setStatus(t('notes.oneNoteImported') + warningSuffix);
  } catch (error) {
    if (importedAttachmentMetadata.length) {
      const cleanupResults = await Promise.allSettled(
        importedAttachmentMetadata.map(metadata => window.brightdesk.removeNoteAttachment(metadata))
      );
      if (cleanupResults.some(result => result.status === 'rejected')) {
        console.warn('OneNote import rollback could not remove every staged attachment.');
      }
    }
    if (workspaceCommitted && originalWorkspace) {
      state.docs.notes = originalWorkspace;
      try { persist(); } catch {}
      renderNotesWorkspace();
    }
    if (error?.name === 'AbortError') {
      setStatus(t('notes.oneNoteImportCancelled'));
    } else {
      const message = error?.message || 'Unknown OneNote import error.';
      setStatus(t('notes.oneNoteImportFailed') + ' ' + message);
      alert(t('notes.oneNoteImportFailed') + '\n\n' + message);
    }
  } finally {
    activeNotesOneNoteImport = false;
    activeNotesOneNoteCancellationRequested = false;
    cancelButton.hidden = true;
    cancelButton.disabled = true;
    button.disabled = false;
  }
}


let activeNotesNoteCraftOperation = false;
let activeNotesNoteCraftInspection = false;
let activeNotesNoteCraftCancelled = false;

function throwIfNotesNoteCraftCancelled() {
  if (!activeNotesNoteCraftCancelled) return;
  const error = new Error('Source import cancelled.');
  error.name = 'AbortError';
  throw error;
}

async function yieldNotesNoteCraftImport() {
  await new Promise(resolve => window.setTimeout(resolve, 0));
  throwIfNotesNoteCraftCancelled();
}

async function cancelNotesNoteCraftImport() {
  if (!activeNotesNoteCraftOperation) return;
  activeNotesNoteCraftCancelled = true;
  const cancelButton = $('notes-cancel-notecraft-import');
  if (cancelButton) cancelButton.disabled = true;
  if (activeNotesNoteCraftInspection) {
    try { await window.brightdesk.cancelNoteCraftImport?.(); }
    catch (error) {
      setStatus(t('notes.noteCraftImportFailed') + ' ' + (error.message || ''));
    }
  }
}

function decodeNoteCraftAttachment(resource) {
  if (!resource || typeof resource.dataBase64 !== 'string' ||
      resource.dataBase64.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(resource.dataBase64)) {
    throw new Error('A source attachment payload is invalid.');
  }
  const binary = atob(resource.dataBase64);
  if (binary.length !== resource.sizeBytes || binary.length > 10 * 1024 * 1024) {
    throw new Error('A source attachment size does not match its preview.');
  }
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function importNotesNoteCraftPlan(plan) {
  if (!plan?.notebook || !Array.isArray(plan.notebook.sectionGroups) ||
      !Array.isArray(plan.notebook.sections) || !plan.summary) {
    throw new Error('The prepared source import plan is invalid.');
  }

  const existingWorkspace = getNotesWorkspace();
  const originalWorkspace = clone(existingWorkspace);
  if (existingWorkspace.notebooks.length >= 200) {
    throw new Error('This import would exceed the 200-notebook limit. Remove or export a notebook before importing.');
  }

  const stagedWorkspace = clone(existingWorkspace);
  const usedTitles = new Set(stagedWorkspace.notebooks.map(item => item.title.toLocaleLowerCase()));
  const notebookTitle = uniqueImportedNotebookTitle(plan.notebook.title, usedTitles);
  const created = window.BrightdeskNotesService.createNotesWorkspace({
    ownerId: 'local-owner',
    notebookTitle,
    sectionTitle: 'General',
    pageTitle: 'Untitled page'
  });
  const notebook = created.notebooks[0];
  notebook.id = plan.notebook.id;
  notebook.title = notebookTitle;
  notebook.color = plan.notebook.color || null;
  notebook.sections = [];
  notebook.sectionGroups = [];
  notebook.sourceMetadata = plan.notebook.sourceMetadata || null;

  const existingIds = new Set();
  stagedWorkspace.notebooks.forEach(existingNotebook => {
    existingIds.add(existingNotebook.id);
    (existingNotebook.sectionGroups || []).forEach(group => existingIds.add(group.id));
    (existingNotebook.sections || []).forEach(section => {
      existingIds.add(section.id);
      (section.pages || []).forEach(page => existingIds.add(page.id));
    });
  });
  const incomingIds = [
    notebook.id,
    ...plan.notebook.sectionGroups.map(group => group.id),
    ...plan.notebook.sections.flatMap(section => [
      section.id,
      ...section.pages.map(page => page.id)
    ])
  ];
  if (incomingIds.some(id => existingIds.has(id)) || new Set(incomingIds).size !== incomingIds.length) {
    throw new Error('The prepared source notebook contains an ID that already exists in Brightdesk Notes. Inspect the source again before importing.');
  }

  const importedAttachments = [];
  let workspaceCommitted = false;
  let firstSelection = null;
  let currentLocation = 'notebook';
  const groupIds = new Set();

  try {
    for (const groupRecord of plan.notebook.sectionGroups) {
      await yieldNotesNoteCraftImport();
      const group = window.BrightdeskNotesService.createSectionGroup(
        notebook,
        { title: groupRecord.title },
        { createId: () => groupRecord.id }
      );
      group.sourceMetadata = groupRecord.sourceMetadata || null;
      groupIds.add(group.id);
    }

    let totalPages = 0;
    for (const sectionRecord of plan.notebook.sections) {
      await yieldNotesNoteCraftImport();
      currentLocation = 'section "' + sectionRecord.title + '"';
      if (sectionRecord.groupId && !groupIds.has(sectionRecord.groupId)) {
        throw new Error('A source section references a missing imported section group.');
      }
      const section = window.BrightdeskNotesService.createSection(
        notebook,
        { title: sectionRecord.title, groupId: sectionRecord.groupId || null },
        { createId: () => sectionRecord.id }
      );
      section.sourceMetadata = sectionRecord.sourceMetadata || null;
      section.color = sectionRecord.color || null;
      const pageIdsBySourcePath = new Map();

      for (const importedPage of sectionRecord.pages || []) {
        await yieldNotesNoteCraftImport();
        currentLocation = 'section "' + sectionRecord.title + '", page "' + importedPage.title + '"';
        const parentPageId = importedPage.parentSourcePath
          ? pageIdsBySourcePath.get(importedPage.parentSourcePath)
          : null;
        if (importedPage.parentSourcePath && !parentPageId) {
          throw new Error('The source subpage "' + importedPage.title + '" is missing its parent page.');
        }
        const page = window.BrightdeskNotesService.createPage(
          notebook,
          section.id,
          {
            title: importedPage.title,
            content: safeHtml(importedPage.content || ''),
            format: 'html',
            parentPageId: parentPageId || null
          },
          { createId: () => importedPage.id }
        );
        page.sourceMetadata = importedPage.sourceMetadata || null;
        if (page.sourceMetadata && typeof page.sourceMetadata.originalMarkdownBody === 'string') {
          const fingerprint = window.BrightdeskNotesMarkdown?.contentFingerprint;
          if (typeof fingerprint === 'function') {
            page.sourceMetadata = {
              ...page.sourceMetadata,
              markdownHtmlFingerprint: fingerprint(page.content)
            };
          } else {
            const { originalMarkdownBody, ...metadata } = page.sourceMetadata;
            page.sourceMetadata = metadata;
          }
        }

        for (const resource of importedPage.resources || []) {
          throwIfNotesNoteCraftCancelled();
          currentLocation = 'page "' + importedPage.title + '", attachment "' + resource.fileName + '"';
          const bytes = decodeNoteCraftAttachment(resource);
          const metadata = await window.brightdesk.importNoteAttachment(resource.fileName, bytes);
          importedAttachments.push(metadata);
          if (metadata.sizeBytes !== resource.sizeBytes ||
              String(metadata.sha256 || '').toLowerCase() !== String(resource.sha256 || '').toLowerCase()) {
            throw new Error('Attachment integrity verification failed for "' + resource.fileName + '".');
          }
          page.attachments.push(metadata);
        }

        if (importedPage.sourceRelativePath) {
          pageIdsBySourcePath.set(importedPage.sourceRelativePath, page.id);
        }
        totalPages += 1;
        if (!firstSelection) firstSelection = {
          notebookId: notebook.id,
          sectionId: section.id,
          pageId: page.id
        };
      }
    }

    if (!firstSelection || !notebook.sections.length) {
      throw new Error('The source import plan does not contain a notebook page.');
    }
    stagedWorkspace.notebooks.push(notebook);
    stagedWorkspace.activeNotebookId = firstSelection.notebookId;
    stagedWorkspace.activeSectionId = firstSelection.sectionId;
    stagedWorkspace.activePageId = firstSelection.pageId;
    window.BrightdeskNotesService.validateNotesDocument(stagedWorkspace);
    throwIfNotesNoteCraftCancelled();

    state.docs.notes = stagedWorkspace;
    workspaceCommitted = true;
    state.docs.notes.title = notebook.title;
    state.docs.notes.text = '';
    state.notesSectionGroupId = null;
    persist();
    renderNotesWorkspace();

    setStatus(t('notes.noteCraftImported')
      .replace('{sections}', String(plan.summary.sections || notebook.sections.length))
      .replace('{pages}', String(plan.summary.pages || totalPages))
      .replace('{attachments}', String(importedAttachments.length)));
    if (plan.warnings?.length || plan.warningsTruncated) {
      const messages = (plan.warnings || []).slice(0, 8)
        .map(item => '• ' + String(item.message || 'Compatibility warning'))
        .join('\n');
      const omitted = plan.warningsTruncated ? '\n…' + plan.warningsTruncated + ' more warning(s).' : '';
      alert(t('notes.noteCraftWarningsAfterImport') + '\n\n' + messages + omitted +
        '\n\nThe notebook was imported. Review these compatibility notes before relying on exact formatting.');
    }
  } catch (error) {
    if (workspaceCommitted) {
      state.docs.notes = originalWorkspace;
      try { persist(); } catch {}
      renderNotesWorkspace();
    }
    const cleanupFailures = [];
    for (const metadata of importedAttachments) {
      try { await window.brightdesk.removeNoteAttachment(metadata); }
      catch (cleanupError) { cleanupFailures.push(cleanupError); }
    }
    if (error?.name === 'AbortError') {
      const cleanupMessage = cleanupFailures.length
        ? ' ' + cleanupFailures.length + ' temporary attachment(s) could not be removed automatically.'
        : '';
      setStatus(t('notes.noteCraftImportCancelled') + cleanupMessage);
    } else {
      const message = (error?.message || 'Unknown import error.').slice(0, 500);
      const cleanupMessage = cleanupFailures.length
        ? ' ' + cleanupFailures.length + ' temporary attachment(s) could not be removed automatically.'
        : '';
      setStatus(t('notes.noteCraftImportFailed') + ' ' + currentLocation + ': ' + message + cleanupMessage);
      alert(t('notes.noteCraftImportFailed') + '\n\n' + currentLocation + '\n' + message + cleanupMessage);
    }
  }
}

async function importNotesFromNoteCraftFolder() {
  const button = $('notes-import-notecraft');
  const cancelButton = $('notes-cancel-notecraft-import');
  if (!button || button.disabled || activeNotesNoteCraftOperation) return;
  button.disabled = true;
  activeNotesNoteCraftOperation = true;
  activeNotesNoteCraftInspection = true;
  activeNotesNoteCraftCancelled = false;
  cancelButton.hidden = false;
  cancelButton.disabled = false;

  try {
    if (!window.brightdesk?.prepareNoteCraftImport) {
      throw new Error('The local source folder importer is not available in this Brightdesk build.');
    }
    setStatus(t('notes.noteCraftPreviewTitle') + '…');
    const prepared = await window.brightdesk.prepareNoteCraftImport();
    activeNotesNoteCraftInspection = false;
    throwIfNotesNoteCraftCancelled();
    if (!prepared || prepared.canceled) {
      setStatus(t('notes.noteCraftPreviewComplete'));
      return;
    }
    const preview = prepared.preview;
    const plan = prepared.plan;
    if (!preview || preview.readOnlyInspection !== true || preview.format !== 'notecraft-folder' ||
        preview.formatVersion !== 0 || preview.formatStatus !== 'unstable' ||
        !preview.notebook || !preview.summary || !Array.isArray(preview.warnings) ||
        !plan?.notebook || !plan.summary || !Array.isArray(plan.notebook.sections)) {
      throw new Error('The source import preparation returned an invalid preview or plan.');
    }

    const summary = preview.summary;
    const planSummary = plan.summary;
    const sizeMb = (Number(summary.totalBytes || 0) / (1024 * 1024)).toFixed(1);
    const stats = t('notes.noteCraftPreviewStats')
      .replace('{name}', String(preview.notebook.title || preview.folderName || ''))
      .replace('{sections}', String(planSummary.sections || 0))
      .replace('{groups}', String(planSummary.sectionGroups || 0))
      .replace('{pages}', String(planSummary.pages || 0))
      .replace('{nested}', String(summary.nestedPages || 0))
      .replace('{attachments}', String(planSummary.attachments || 0))
      .replace('{oversized}', String(summary.oversizedAttachments || 0))
      .replace('{size}', sizeMb)
      .replace('{warnings}', String(planSummary.warnings || 0));
    const warningItems = (plan.warnings || []).slice(0, 8)
      .map(item => '• ' + String(item.message || 'Compatibility warning'))
      .join('\n');
    const warningSuffix = warningItems
      ? '\n\n' + t('notes.noteCraftWarningList').replace('{items}', warningItems) +
        (plan.warningsTruncated ? '\n…' + plan.warningsTruncated + ' more warning(s).' : '')
      : '';
    const prompt = [
      t('notes.noteCraftImportPrompt'),
      stats,
      t('notes.noteCraftFormatWarning'),
      t('notes.noteCraftReadOnlyNotice'),
      warningSuffix
    ].filter(Boolean).join('\n\n');
    if (!confirm(prompt)) {
      setStatus(t('notes.noteCraftPreviewComplete'));
      return;
    }

    activeNotesNoteCraftInspection = false;
    throwIfNotesNoteCraftCancelled();
    setStatus(t('notes.noteCraftImportProgress'));
    await importNotesNoteCraftPlan(plan);
  } catch (error) {
    activeNotesNoteCraftInspection = false;
    if (error?.name === 'AbortError' || activeNotesNoteCraftCancelled) {
      setStatus(t('notes.noteCraftImportCancelled'));
    } else {
      const message = error?.message || 'Unknown source import error.';
      setStatus(t('notes.noteCraftImportFailed') + ' ' + message);
      alert(t('notes.noteCraftImportFailed') + '\n\n' + message);
    }
  } finally {
    activeNotesNoteCraftOperation = false;
    activeNotesNoteCraftInspection = false;
    activeNotesNoteCraftCancelled = false;
    cancelButton.hidden = true;
    cancelButton.disabled = true;
    button.disabled = false;
  }
}


async function previewNotesOneNoteExport() {
  const button = $('notes-preview-onenote-export');
  if (!button || button.disabled) return;
  button.disabled = true;

  try {
    const notebook = activeNotesNotebook();
    if (!notebook) throw new Error('Select a Brightdesk Notes notebook before creating an export preview.');

    const exporter = window.BrightdeskNotesOneNoteExport;
    if (!exporter?.createOneNoteExportManifest || !exporter?.serialiseOneNoteExportManifest) {
      throw new Error('The local OneNote export planner is not available in this Brightdesk build.');
    }

    const manifest = exporter.createOneNoteExportManifest(notebook, {
      sanitizeHtml: html => safeHtml(html)
    });
    const encoded = exporter.serialiseOneNoteExportManifest(manifest);
    if (!window.brightdesk?.validateOneNoteExportManifest) {
      throw new Error('The native OneNote manifest validator is not available in this Brightdesk build.');
    }
    const nativeValidation = await window.brightdesk.validateOneNoteExportManifest(manifest);
    if (!nativeValidation?.validated || nativeValidation.summary?.kind !== 'export-manifest-validation') {
      throw new Error('The native OneNote manifest validator did not confirm this export plan.');
    }

    const pageCount = manifest.sections.reduce((total, section) => total + section.pages.length, 0);
    const attachmentBytes = manifest.attachments.reduce((total, attachment) => total + attachment.sizeBytes, 0);
    const sizeKb = (new TextEncoder().encode(encoded).length / 1024).toFixed(1);
    const stats = t('notes.oneNoteExportPreviewStats')
      .replace('{name}', String(manifest.notebook.title))
      .replace('{groups}', String(manifest.sectionGroups.length))
      .replace('{sections}', String(manifest.sections.length))
      .replace('{pages}', String(pageCount))
      .replace('{attachments}', String(manifest.attachments.length))
      .replace('{size}', (attachmentBytes / (1024 * 1024)).toFixed(2))
      .replace('{manifest}', sizeKb)
      .replace('{warnings}', String(manifest.warnings.length));
    const nativeValidationLabel = t('notes.oneNoteExportNativeValidation');

    const warningItems = manifest.warnings.slice(0, 8).map(item => {
      const location = item.pageTitle
        ? 'Page "' + item.pageTitle + '": '
        : item.sectionId ? 'Section: ' : '';
      return '• ' + location + String(item.message || 'Compatibility warning');
    }).join('\n');
    const warningSuffix = warningItems
      ? '\n\n' + t('notes.oneNoteExportWarningList').replace('{items}', warningItems) +
        (manifest.warnings.length > 8 ? '\n…' + (manifest.warnings.length - 8) + ' more warning(s).' : '')
      : '';

    alert([
      t('notes.oneNoteExportPreviewTitle'),
      stats,
      nativeValidationLabel,
      t('notes.oneNoteExportNotReady'),
      warningSuffix
    ].filter(Boolean).join('\n\n'));
    setStatus(t('notes.oneNoteExportPreviewReady'));
  } catch (error) {
    const affected = Array.isArray(error?.affectedPaths) && error.affectedPaths.length
      ? '\n\n' + error.affectedPaths.join('\n')
      : '';
    const message = (error?.message || 'Unknown OneNote export preview error.') + affected;
    setStatus(t('notes.oneNoteExportPreviewFailed') + ' ' + message);
    alert(t('notes.oneNoteExportPreviewFailed') + '\n\n' + message);
  } finally {
    button.disabled = false;
  }
}


let activeNotesOneNoteExport = false;

async function cancelNotesOneNoteExport() {
  if (!activeNotesOneNoteExport) return;
  const cancelButton = $('notes-cancel-onenote-export');
  if (cancelButton) cancelButton.disabled = true;
  setStatus(t('notes.oneNoteExportCancelling'));
  try {
    await window.brightdesk?.cancelOneNoteExport?.();
  } catch (error) {
    setStatus(t('notes.oneNoteExportFailed') + ' ' + (error?.message || ''));
  }
}

async function exportNotesToOneNote() {
  const button = $('notes-export-onenote');
  const cancelButton = $('notes-cancel-onenote-export');
  if (!button || button.disabled || activeNotesOneNoteExport) return;
  const notebook = activeNotesNotebook();
  if (!notebook) {
    alert('Select a Brightdesk Notes notebook before exporting.');
    return;
  }

  button.disabled = true;
  activeNotesOneNoteExport = true;
  if (cancelButton) {
    cancelButton.hidden = false;
    cancelButton.disabled = false;
  }

  try {
    const exporter = window.BrightdeskNotesOneNoteExport;
    if (!exporter?.createOneNoteExportManifest || !exporter?.serialiseOneNoteExportManifest) {
      throw new Error('The Brightdesk Notes OneNote export planner is not available.');
    }
    if (!window.brightdesk?.exportOneNoteNotebook) {
      throw new Error('The local OneNote writer is not available in this Brightdesk Notes build.');
    }

    const manifest = exporter.createOneNoteExportManifest(notebook, {
      sanitizeHtml: html => safeHtml(html)
    });
    const encoded = exporter.serialiseOneNoteExportManifest(manifest);
    const pageCount = manifest.sections.reduce((total, section) => total + section.pages.length, 0);
    const attachmentBytes = manifest.attachments.reduce((total, attachment) => total + attachment.sizeBytes, 0);
    const stats = t('notes.oneNoteExportPreviewStats')
      .replace('{name}', String(manifest.notebook.title))
      .replace('{groups}', String(manifest.sectionGroups.length))
      .replace('{sections}', String(manifest.sections.length))
      .replace('{pages}', String(pageCount))
      .replace('{attachments}', String(manifest.attachments.length))
      .replace('{size}', (attachmentBytes / (1024 * 1024)).toFixed(2))
      .replace('{manifest}', (new TextEncoder().encode(encoded).length / 1024).toFixed(1))
      .replace('{warnings}', String(manifest.warnings.length));
    const warningItems = manifest.warnings.slice(0, 8).map(item => {
      const location = item.pageTitle ? 'Page "' + item.pageTitle + '": ' : '';
      return '• ' + location + String(item.message || 'Compatibility warning');
    }).join('\n');
    const warningSuffix = warningItems
      ? '\n\n' + t('notes.oneNoteExportWarningList').replace('{items}', warningItems) +
        (manifest.warnings.length > 8 ? '\n…' + (manifest.warnings.length - 8) + ' more warning(s).' : '')
      : '';
    const confirmation = [
      t('notes.oneNoteExportConfirmPrompt'),
      stats,
      t('notes.oneNoteExportAcceptanceNote'),
      warningSuffix
    ].filter(Boolean).join('\n\n');

    if (!confirm(confirmation)) return;

    // The cancellable protocol-v2 writer validates the manifest before it writes any output.
    setStatus(t('notes.oneNoteExportProgress'));
    const result = await window.brightdesk.exportOneNoteNotebook(manifest);
    if (!result || result.canceled) {
      setStatus(t('notes.oneNoteExportCancelled'));
      return;
    }
    const summary = result.summary || {};
    const message = t('notes.oneNoteExportComplete')
      .replace('{folder}', String(result.folderName || manifest.notebook.title))
      .replace('{sections}', String(summary.sections ?? manifest.sections.length))
      .replace('{pages}', String(summary.pages ?? pageCount))
      .replace('{files}', String(summary.files ?? 0))
      .replace('{warnings}', String(summary.warnings?.length ?? manifest.warnings.length));
    setStatus(message);
    alert(message + '\n\n' + t('notes.oneNoteExportAcceptanceNote'));
  } catch (error) {
    if (error?.name === 'AbortError') {
      setStatus(t('notes.oneNoteExportCancelled'));
      return;
    }
    const affected = Array.isArray(error?.affectedPaths) && error.affectedPaths.length
      ? '\n\n' + error.affectedPaths.join('\n')
      : '';
    const message = (error?.message || 'Unknown OneNote export error.') + affected;
    setStatus(t('notes.oneNoteExportFailed') + ' ' + message);
    alert(t('notes.oneNoteExportFailed') + '\n\n' + message);
  } finally {
    activeNotesOneNoteExport = false;
    if (cancelButton) {
      cancelButton.hidden = true;
      cancelButton.disabled = true;
    }
    button.disabled = false;
  }
}

async function exportNotesToNoteCraft() {
  const button = $('notes-export-notecraft');
  if (!button || button.disabled || activeNotesNoteCraftOperation) return;
  const notebook = activeNotesNotebook();
  if (!notebook) {
    alert('Select a Brightdesk Notes notebook before exporting.');
    return;
  }

  button.disabled = true;
  activeNotesNoteCraftOperation = true;
  try {
    const exporter = window.BrightdeskNoteCraftExport;
    if (!exporter?.createNoteCraftExportPlan) {
      throw new Error('The local source export planner is not available in this Brightdesk build.');
    }
    const plan = exporter.createNoteCraftExportPlan(notebook, {
      sanitizeHtml: html => safeHtml(html),
      now: () => new Date().toISOString()
    });
    const stats = [
      'Notebook: ' + String(notebook.title || 'Untitled notebook'),
      'Section groups: ' + String(plan.summary.sectionGroups || 0),
      'Sections: ' + String(plan.summary.sections || 0),
      'Pages and subpages: ' + String(plan.summary.pages || 0),
      'Attachments: ' + String(plan.summary.attachments || 0),
      'Attachment size: ' + (Number(plan.summary.attachmentBytes || 0) / (1024 * 1024)).toFixed(2) + ' MB',
      'Compatibility warnings: ' + String(plan.summary.warnings || 0)
    ].join('\n');
    const warningItems = (plan.warnings || []).slice(0, 8)
      .map(item => '• ' + String(item.message || 'Compatibility warning'))
      .join('\n');
    const omittedWarning = (plan.warnings || []).find(item => item.code === 'warnings_omitted');
    const warningSuffix = warningItems
      ? '\n\n' + t('notes.noteCraftExportWarningList').replace('{items}', warningItems) +
        (omittedWarning ? '\n' + String(omittedWarning.message || '') : '')
      : '';
    const prompt = [
      t('notes.noteCraftExportPrompt'),
      stats,
      t('notes.noteCraftFormatWarning'),
      warningSuffix
    ].filter(Boolean).join('\n\n');

    if (!confirm(prompt)) return;
    if (!window.brightdesk?.exportNoteCraft) {
      throw new Error('The local source folder writer is not available in this Brightdesk build.');
    }
    setStatus(t('notes.noteCraftExportProgress'));
    const result = await window.brightdesk.exportNoteCraft(plan);
    if (!result || result.canceled) {
      setStatus(t('notes.noteCraftExportCancelled'));
      return;
    }
    const message = t('notes.noteCraftExported')
      .replace('{pages}', String(result.summary?.pages ?? plan.summary.pages ?? 0))
      .replace('{attachments}', String(result.summary?.attachments ?? plan.summary.attachments ?? 0))
      .replace('{folder}', String(result.folderName || plan.rootFolderName));
    setStatus(message);
  } catch (error) {
    const message = error?.message || 'Unknown source export error.';
    setStatus(t('notes.noteCraftExportFailed') + ' ' + message);
    alert(t('notes.noteCraftExportFailed') + '\n\n' + message);
  } finally {
    activeNotesNoteCraftOperation = false;
    button.disabled = false;
  }
}

let activeNotesJoplinImportSession = null;

function cancelNotesJoplinImport() {
  if (!activeNotesJoplinImportSession) return;
  activeNotesJoplinImportSession.cancel();
  const cancelButton = $('notes-cancel-joplin-import');
  cancelButton.disabled = true;
  setStatus('Cancelling Joplin import. Temporary attachments will be cleaned up…');
}

async function importNotesJoplinArchive(event) {
  const input = event?.target || $('notes-joplin-file');
  const file = input.files?.[0];
  if (!file || activeNotesJoplinImportSession) return;
  const button = $('notes-import-joplin');
  const cancelButton = $('notes-cancel-joplin-import');
  const importedAttachmentMetadata = [];
  const attachmentFailures = [];
  let originalNotes = null;
  let workspaceCommitted = false;
  let skippedAttachments = 0;
  let importSession = null;
  let currentImportLocation = `archive "${file.name}"`;

  try {
    if (!/\.jex$/i.test(file.name)) throw new Error('Choose a Joplin .jex archive file.');
    if (!window.BrightdeskJoplinImport?.parseJoplinArchive) {
      throw new Error('The Joplin import tool is not available in this Brightdesk build.');
    }
    if (file.size > window.BrightdeskJoplinImport.MAX_ARCHIVE_BYTES) {
      throw new Error('The Joplin archive exceeds the 50 MB import limit.');
    }
    button.disabled = true;
    setStatus('Reading and checking the Joplin archive…');
    const parsed = window.BrightdeskJoplinImport.parseJoplinArchive(await file.arrayBuffer(), file.name);
    const summary = parsed.counts;
    const notebookPreview = parsed.notebooks.slice(0, 5).map(item => `• ${item.title}`).join('\n');
    const extraNotebooks = parsed.notebooks.length > 5 ? `\n• and ${parsed.notebooks.length - 5} more` : '';
    const attachmentSize = summary.attachmentBytes ? ` ${(summary.attachmentBytes / (1024 * 1024)).toFixed(1)} MB of attachments` : '';
    const resourceWarnings = [];
    const warningDetails = summary.warnings?.details || {};
    const warningExamples = (items, omitted) => {
      const names = (items || []).map(item => {
        const name = item.fileName || item.path || item.id;
        return item.reason && name ? `${name} (${item.reason})` : name;
      }).filter(Boolean);
      const exampleText = names.length ? ` Examples: ${names.slice(0, 5).join(', ')}.` : '';
      const omittedText = omitted ? ` ${omitted} additional item(s) omitted from this preview.` : '';
      return exampleText + omittedText;
    };
    if (summary.warnings?.missingResources) {
      resourceWarnings.push(`${summary.warnings.missingResources} referenced resource(s) were missing from the archive.${warningExamples(warningDetails.missingResources, warningDetails.omittedMissingResources)}`);
    }
    if (summary.warnings?.unsupportedResources) {
      resourceWarnings.push(`${summary.warnings.unsupportedResources} resource(s) use unsupported file types or failed file validation.${warningExamples(warningDetails.unsupportedResources, warningDetails.omittedUnsupportedResources)}`);
    }
    if (summary.warnings?.skippedItems) {
      resourceWarnings.push(`${summary.warnings.skippedItems} Joplin item(s) could not be read and will be skipped.${warningExamples(warningDetails.skippedItems, warningDetails.omittedSkippedItems)}`);
    }
    const warningPreview = resourceWarnings.length ? `\n\nImport warnings:\n• ${resourceWarnings.join('\n• ')}` : '';
    const approved = confirm(
      `Joplin import preview\n\nFile: ${file.name}\nNotebooks: ${summary.notebooks}\nSections: ${summary.sections}\nPages: ${summary.pages}\nAttachments: ${summary.attachments}${attachmentSize}\n\n${notebookPreview}${extraNotebooks}${warningPreview}\n\nThe original .jex file will not be changed. Imported notes and attachments will be stored locally on this device. Nothing will be uploaded or shared online.\n\nImport these notebooks?`
    );
    if (!approved) {
      setStatus('Joplin import cancelled. Nothing was added.');
      return;
    }

    importSession = window.BrightdeskJoplinImport.createImportSession();
    activeNotesJoplinImportSession = importSession;
    cancelButton.hidden = false;
    cancelButton.disabled = false;
    const yieldToRendererAndCheck = async () => {
      await new Promise(resolve => window.setTimeout(resolve, 0));
      importSession.throwIfCancelled();
    };

    const existingWorkspace = getNotesWorkspace();
    originalNotes = clone(existingWorkspace);
    if (existingWorkspace.notebooks.length + summary.notebooks > 200) {
      throw new Error('This import would exceed the 200-notebook limit. Remove or export notebooks before importing this archive.');
    }
    const stagedWorkspace = clone(existingWorkspace);
    const usedTitles = new Set(stagedWorkspace.notebooks.map(item => item.title.toLocaleLowerCase()));
    let firstImportedSelection = null;

    for (let notebookIndex = 0; notebookIndex < parsed.notebooks.length; notebookIndex += 1) {
      await yieldToRendererAndCheck();
      const importRecord = parsed.notebooks[notebookIndex];
      currentImportLocation = `notebook "${importRecord.title}"`;
      setStatus(`Importing notebook ${notebookIndex + 1} of ${parsed.notebooks.length}: ${importRecord.title}`);
      const firstSection = importRecord.sections[0];
      const firstPage = firstSection?.pages[0];
      if (!firstSection || !firstPage) continue;

      const title = uniqueImportedNotebookTitle(importRecord.title, usedTitles);
      const created = window.BrightdeskNotesService.createNotesWorkspace({
        ownerId: 'local-owner',
        notebookTitle: title,
        sectionTitle: firstSection.title,
        pageTitle: firstPage.title
      });
      const notebook = created.notebooks[0];
      const groupIds = new Map();

      const groupIdFor = groupTitle => {
        if (!groupTitle) return null;
        const key = String(groupTitle).toLocaleLowerCase();
        if (!groupIds.has(key)) {
          const group = window.BrightdeskNotesService.createSectionGroup(notebook, { title: groupTitle });
          groupIds.set(key, group.id);
        }
        return groupIds.get(key);
      };

      for (let sectionIndex = 0; sectionIndex < importRecord.sections.length; sectionIndex += 1) {
        await yieldToRendererAndCheck();
        const sectionRecord = importRecord.sections[sectionIndex];
        currentImportLocation = `notebook "${importRecord.title}", section "${sectionRecord.title}"`;
        const groupId = groupIdFor(sectionRecord.groupTitle);
        let section;
        if (sectionIndex === 0) {
          section = notebook.sections[0];
          section.title = sectionRecord.title;
          section.groupId = groupId;
        } else {
          section = window.BrightdeskNotesService.createSection(notebook, {
            title: sectionRecord.title,
            groupId
          });
        }

        for (let pageIndex = 0; pageIndex < sectionRecord.pages.length; pageIndex += 1) {
          await yieldToRendererAndCheck();
          const importedPage = sectionRecord.pages[pageIndex];
          currentImportLocation = `notebook "${importRecord.title}", section "${sectionRecord.title}", page "${importedPage.title}"`;
          const page = sectionIndex === 0 && pageIndex === 0
            ? section.pages[0]
            : window.BrightdeskNotesService.createPage(notebook, section.id, { title: importedPage.title });
          setImportedPageContent(page, importedPage);

          for (const resource of importedPage.resources || []) {
            importSession.throwIfCancelled();
            currentImportLocation = `notebook "${importRecord.title}", page "${importedPage.title}", attachment "${resource.fileName}"`;
            try {
              const metadata = await window.brightdesk.importNoteAttachment(resource.fileName, resource.data);
              importedAttachmentMetadata.push(metadata);
              page.attachments.push(metadata);
            } catch (error) {
              if (error?.name === 'AbortError') throw error;
              skippedAttachments += 1;
              if (attachmentFailures.length < 20) {
                attachmentFailures.push(`${currentImportLocation}: ${String(error?.message || 'Local attachment storage failed.').slice(0, 180)}`);
              }
              console.warn('A Joplin attachment could not be imported.', error);
            }
            importSession.throwIfCancelled();
          }

          if (!firstImportedSelection) {
            firstImportedSelection = {
              notebookId: notebook.id,
              sectionId: section.id,
              pageId: page.id
            };
          }
        }
      }

      stagedWorkspace.notebooks.push(notebook);
    }

    importSession.throwIfCancelled();
    if (!firstImportedSelection) throw new Error('The Joplin archive did not contain any importable notebook pages.');
    currentImportLocation = 'final notebook validation';
    window.BrightdeskNotesService.validateNotesDocument(stagedWorkspace);
    importSession.throwIfCancelled();
    stagedWorkspace.activeNotebookId = firstImportedSelection.notebookId;
    stagedWorkspace.activeSectionId = firstImportedSelection.sectionId;
    stagedWorkspace.activePageId = firstImportedSelection.pageId;
    state.docs.notes = stagedWorkspace;
    workspaceCommitted = true;
    state.docs.notes.title = stagedWorkspace.notebooks.find(item => item.id === firstImportedSelection.notebookId)?.title || 'Imported notebook';
    state.docs.notes.text = '';
    state.notesSectionGroupId = null;
    persist();
    renderNotesWorkspace();
    const skippedMessage = skippedAttachments ? ` ${skippedAttachments} attachment(s) could not be saved locally.` : '';
    const warningMessage = resourceWarnings.length ? ` Import warnings: ${resourceWarnings.join('; ')}.` : '';
    setStatus(`Imported ${summary.notebooks} notebook(s), ${summary.sections} section(s) and ${summary.pages} page(s). ${importedAttachmentMetadata.length} attachment(s) saved locally.${skippedMessage}${warningMessage}`);
    if (attachmentFailures.length) {
      const examples = attachmentFailures.slice(0, 8).join('\n');
      const more = skippedAttachments > attachmentFailures.length ? `\n…and ${skippedAttachments - attachmentFailures.length} more attachment error(s).` : '';
      alert(`The notebooks were imported, but ${skippedAttachments} attachment(s) could not be saved locally.\n\n${examples}${more}`);
    }
  } catch (error) {
    if (workspaceCommitted && originalNotes) {
      state.docs.notes = originalNotes;
      persist();
      renderNotesWorkspace();
    }
    const cleanupFailures = [];
    for (const metadata of importedAttachmentMetadata) {
      try { await window.brightdesk.removeNoteAttachment(metadata); }
      catch (cleanupError) { cleanupFailures.push(cleanupError); }
    }
    if (error?.name === 'AbortError') {
      const cleanupMessage = cleanupFailures.length
        ? ` ${cleanupFailures.length} temporary attachment(s) could not be removed automatically; check local storage before retrying.`
        : ' Temporary attachments were removed.';
      setStatus(`Joplin import cancelled. No notebooks were added.${cleanupMessage}`);
    } else {
      const message = error?.message || 'Unknown error.';
      const cleanupMessage = cleanupFailures.length ? ` ${cleanupFailures.length} temporary attachment(s) could not be removed automatically.` : '';
      setStatus(`Joplin import failed while processing ${currentImportLocation}: ${message}.${cleanupMessage}`);
      alert(`Joplin import failed while processing ${currentImportLocation}: ${message}.${cleanupMessage}`);
    }
  } finally {
    if (activeNotesJoplinImportSession === importSession) activeNotesJoplinImportSession = null;
    cancelButton.hidden = true;
    cancelButton.disabled = true;
    button.disabled = false;
    input.value = '';
  }
}

async function createNotesSectionGroup() {
  const notebook = activeNotesNotebook();
  if (!notebook) return;
  const title = await askNotes('Section group name', 'New group');
  if (title === null) return;
  try {
    const group = window.BrightdeskNotesService.createSectionGroup(notebook, { title });
    state.notesSectionGroupId = group.id;
    const section = window.BrightdeskNotesService.createSection(notebook, { title: 'General', groupId: group.id });
    const page = window.BrightdeskNotesService.createPage(notebook, section.id, { title: 'New page' });
    const workspace = getNotesWorkspace();
    workspace.activeSectionId = section.id; workspace.activePageId = page.id;
    persist(); renderNotesWorkspace();
  } catch (error) { setStatus(error.message); }
}

async function renameNotesSectionGroup() {
  const notebook = activeNotesNotebook();
  if (!notebook || !state.notesSectionGroupId) return;
  const group = (notebook.sectionGroups || []).find(item => item.id === state.notesSectionGroupId);
  if (!group) { state.notesSectionGroupId = null; renderNotesWorkspace(); return; }
  const title = await askNotes('Section group name', group.title);
  if (title === null) return;
  try {
    window.BrightdeskNotesService.renameSectionGroup(notebook, group.id, title, 'local-owner');
    persist(); renderNotesWorkspace();
    setStatus('Section group renamed.');
  } catch (error) { setStatus(error.message); }
}

function deleteNotesSectionGroup() {
  const notebook = activeNotesNotebook();
  if (!notebook || !state.notesSectionGroupId) return;
  const group = (notebook.sectionGroups || []).find(item => item.id === state.notesSectionGroupId);
  if (!group) { state.notesSectionGroupId = null; renderNotesWorkspace(); return; }
  const sectionCount = notebook.sections.filter(section => section.groupId === group.id).length;
  if (!confirm(`Remove the section group “${group.title}”? Its ${sectionCount} section(s) and all pages will be kept in All sections.`)) return;
  try {
    const result = window.BrightdeskNotesService.removeSectionGroup(notebook, group.id, 'local-owner');
    state.notesSectionGroupId = null;
    persist(); renderNotesWorkspace();
    setStatus(`Removed the group. Kept ${result.ungroupedSectionIds.length} section(s) and all their pages.`);
  } catch (error) { setStatus(error.message); }
}

async function createNotesSection() {
  const notebook = activeNotesNotebook(); if (!notebook) return;
  const title = await askNotes('Section name', 'New section'); if (title === null) return;
  try {
    const section = window.BrightdeskNotesService.createSection(notebook, { title, groupId: state.notesSectionGroupId });
    const page = window.BrightdeskNotesService.createPage(notebook, section.id, { title: 'New page' });
    const workspace = getNotesWorkspace(); workspace.activeSectionId = section.id; workspace.activePageId = page.id;
    persist(); renderNotesWorkspace();
  } catch (error) { setStatus(error.message); }
}
function createNotesPage(parentPageId = null, templateId = 'blank') {
  const notebook = activeNotesNotebook(); let section = activeNotesSection();
  if (!notebook) return;
  if (!section) { createNotesSection(); section = activeNotesSection(); }
  if (window.BrightdeskNotesLock.refuse()) return;
  const template = window.BrightdeskNotesPageTemplates.getPageTemplate(parentPageId ? 'blank' : templateId);
  const page = window.BrightdeskNotesService.createPage(notebook, section.id, {
    title: parentPageId ? 'New subpage' : template.title,
    content: template.content,
    format: template.format,
    tags: template.tags,
    backgroundColor: template.backgroundColor,
    backgroundPattern: template.backgroundPattern,
    parentPageId
  });
  const workspace = getNotesWorkspace(); workspace.activePageId = page.id;
  persist(); renderNotesWorkspace(); chooseNotesPageTitle();
}
// A page can be made before the window is ready. Its title is not on the screen then, so it waits for the cursor.
let isNotesTitleWaiting = false;
function chooseNotesPageTitle() {
  const title = $('notes-page-title');
  title.focus(); title.select();
  isNotesTitleWaiting = document.activeElement !== title;
}

// A page made from a template someone imported. Its words were read from a Word file; they are cleaned like pasted HTML.
function createNotesPageFromImport(made) {
  if (!made || typeof made.html !== 'string') return false;
  const notebook = activeNotesNotebook(); let section = activeNotesSection();
  if (!notebook) return false;
  if (!section) { createNotesSection(); section = activeNotesSection(); }
  if (window.BrightdeskNotesLock.refuse()) return false;
  const page = window.BrightdeskNotesService.createPage(notebook, section.id, {
    title: String(made.title || 'Imported template').slice(0, 200),
    content: safeHtml(made.html),
    format: 'html'
  });
  const workspace = getNotesWorkspace(); workspace.activePageId = page.id;
  persist(); renderNotesWorkspace();
  return true;
}

async function moveNotesPage() {
  const notebook = activeNotesNotebook(), sourceSection = activeNotesSection(), page = activeNotesPage();
  const targetSectionId = $('notes-move-page-section').value;
  const targetParentPageId = $('notes-move-page-parent').value || null;
  if (!notebook || !sourceSection || !page || !targetSectionId) return;
  try {
    saveActiveNotesPage();
    if (sourceSection.protection && targetSectionId !== sourceSection.id && !window.BrightdeskNotesLock.isLocked(sourceSection)) {
      // Files that leave a protected section must open without its password. Those that stay are locked again with the next save.
      await window.BrightdeskNotesLock.releaseFiles(sourceSection.pages.flatMap(item => item.attachments || []));
    }
    const result = window.BrightdeskNotesService.movePage(notebook, page.id, targetSectionId, targetParentPageId, 'local-owner');
    const workspace = getNotesWorkspace();
    workspace.activeSectionId = result.targetSection.id;
    workspace.activePageId = result.page.id;
    state.notesSectionGroupId = result.targetSection.groupId || null;
    persist();
    renderNotesWorkspace();
    setStatus(`Moved page and ${result.movedPageIds.length - 1} subpage(s) to “${result.targetSection.title}”.`);
  } catch (error) {
    setStatus(error.message);
    renderNotesMovePageParents(sourceSection.id);
  }
}


function reorderNotesPage(direction) {
  const notebook = activeNotesNotebook(), page = activeNotesPage();
  if (!notebook || !page) return;
  try {
    saveActiveNotesPage();
    const result = window.BrightdeskNotesService.movePageSibling(notebook, page.id, direction, 'local-owner');
    if (!result.moved) {
      setStatus(direction < 0 ? 'This page is already first in its group.' : 'This page is already last in its group.');
      return;
    }
    persist(); renderNotesWorkspace();
    setStatus(direction < 0 ? 'Page moved up.' : 'Page moved down.');
  } catch (error) { setStatus(error.message); }
}

async function renameNotesSection() {
  const notebook = activeNotesNotebook(), section = activeNotesSection();
  if (!notebook || !section) return;
  const title = await askNotes('Section name', section.title);
  if (title === null) return;
  try {
    window.BrightdeskNotesService.renameSection(notebook, section.id, title, 'local-owner');
    persist(); renderNotesWorkspace();
  } catch (error) { setStatus(error.message); }
}
async function deleteNotesPage() {
  const notebook = activeNotesNotebook(), section = activeNotesSection(), page = activeNotesPage();
  if (!notebook || !section || !page || window.BrightdeskNotesLock.refuse()) return;
  const forGood = Boolean(section.protection);
  if (!confirm(forGood ? 'This section has a password, so this page and the pages under it are deleted for good. They do not go to the recycle bin.' : t('notes.recycleBinMoveConfirm'))) return;
  try {
    saveActiveNotesPage();
    const result = forGood
      ? window.BrightdeskNotesService.deleteProtectedPage(notebook, page.id, 'local-owner')
      : window.BrightdeskNotesService.recyclePage(notebook, page.id, 'local-owner');
    if (!section.pages.length) {
      const replacement = window.BrightdeskNotesService.createPage(notebook, section.id, { title: 'New page' });
      getNotesWorkspace().activePageId = replacement.id;
    } else {
      getNotesWorkspace().activePageId = section.pages[0].id;
    }
    persist();
    renderNotesWorkspace();
    await syncNotesReminders();
    if (forGood) await removeNotesAttachmentFiles(result.attachments);
    setStatus(forGood ? 'The page is deleted' : t('notes.recycleBinMoved').replace('{count}', String(result.pageCount)));
  } catch (error) { alert(error.message); }
}
function submitNotesPermission(event) {
  event.preventDefault();
  const notebook = activeNotesNotebook(), page = activeNotesPage();
  const principalId = $('notes-person-id').value.trim(), role = $('notes-permission-role').value;
  const scope = $('notes-permission-scope').value;
  try {
    window.BrightdeskNotesService.setPermission(notebook, {
      principalId, role, resourceType: scope, resourceId: scope === 'page' ? page?.id : scope === 'section' ? activeNotesSection()?.id : undefined
    }, 'local-owner');
    $('notes-person-id').value = '';
    $('notes-permission-status').textContent = 'Permission saved with this notebook on this device.';
    persist(); renderNotesWorkspace();
  } catch (error) { $('notes-permission-status').textContent = error.message; }
}
function setStatus(message) {
  if (window.BrightdeskFrame?.isStarted()) window.BrightdeskFrame.showMessage(message);
  else $('save-status').textContent = message;
}
function persist() {
  // The separate Brightdesk Notes window has the AutoSave switch. Everywhere else changes are always saved.
  if (window.BrightdeskFrame?.isStarted()) return window.BrightdeskFrame.changed();
  return storeDocuments();
}
function storeDocuments() {
  try {
    commonJsonStorage.writeJsonValue(localStorage, 'brightdesk-docs-v3', window.BrightdeskNotesLock.saved(state.docs));
    window.BrightdeskNotesLock.sealFiles();
    setStatus('Saved on this device');
    return true;
  } catch (error) { setStatus('Could not save locally'); console.error(error); return false; }
}
// Asks a short question. The desktop system has no prompt box, so the window brings its own.
function askNotes(question, value = '', lines = 1) {
  if (!window.BrightdeskFrame?.isStarted()) return Promise.resolve(prompt(question, value));
  rememberNotesSelection();
  return window.BrightdeskFrame.ask(question, value, { lines });
}
function loadLocal() {
  try {
    const stored = commonJsonStorage.readJsonValue(localStorage, 'brightdesk-docs-v3', {
      fallbackKeys: ['brightdesk-docs-v2'],
      fallbackValue: null
    });
    if (stored && typeof stored === 'object') state.docs = { ...clone(defaults), ...stored };
    state.docs.notes = window.BrightdeskNotesService.migrateNotesDocument(state.docs.notes, { ownerId: 'local-owner' });
    const appSetup = commonJsonStorage.readJsonValue(localStorage, 'brightdesk-app-setup-v1', { fallbackValue: null });
    if (appSetup && Array.isArray(appSetup.installedApps)) {
      state.installedApps = launchAppId ? [launchAppId] : appSetup.installedApps.filter(id => installableCatalog.some(item => item.id === id));
      state.setupComplete = launchAppId ? true : appSetup.setupComplete === true && state.installedApps.length > 0;
    } else {
      // Fresh installs start with every app that is already bundled in Brightdesk.
      // Users should not have to complete a second app-selection wizard after setup.
      state.installedApps = launchAppId ? [launchAppId] : installableCatalog.map(item => item.id);
      state.setupComplete = state.installedApps.length > 0;
      if (!launchAppId) saveAppSetup();
    }
    if (launchAppId) { state.app = launchAppId; state.view = 'workspace'; }
    else if (!state.setupComplete) state.view = 'manager';
    else if (!installedApp(state.app)) state.app = state.installedApps[0] || 'pages';
    firstLanguageChoice = !localStorage.getItem('brightdesk-display-language');
    state.displayLanguage = localStorage.getItem('brightdesk-display-language') || 'en-AU';
    state.proofingLanguage = localStorage.getItem('brightdesk-proofing-language') || state.displayLanguage;
  } catch (error) { console.warn('Local project or app settings could not be read.', error); state.view = 'manager'; }
}
function saveAppSetup() {
  commonJsonStorage.writeJsonValue(localStorage, 'brightdesk-app-setup-v1', { installedApps: state.installedApps, setupComplete: state.setupComplete });
}
function installedApp(id) { return state.installedApps.includes(id); }
function appLabel(id) { return catalog.find(item => item.id === id)?.name || id; }

function safeNotesInlineColour(value) {
  const text = String(value || '').trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(text)) return text;
  const match = text.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/);
  if (!match) return '';
  const channels = match.slice(1).map(Number);
  if (channels.some(channel => channel < 0 || channel > 255)) return '';
  return `rgb(${channels.join(', ')})`;
}
function safeNotesFontSize(value) {
  const text = String(value || '').trim().toLowerCase();
  const keywords = { 'xx-small': '10px', 'x-small': '12px', small: '14px', medium: '14px', large: '18px', 'x-large': '24px', 'xx-large': '36px' };
  if (keywords[text]) return keywords[text];
  const match = text.match(/^(\d{1,2}(?:\.\d)?)(px|pt)$/);
  if (!match) return '';
  const size = Number(match[1]);
  return size >= 8 && size <= 72 ? `${size}${match[2]}` : '';
}
// Any font on the computer or in Brightdesk's font list, as a plain name.
const NOTES_FONT_NAME = /^[\p{L}\p{N}][\p{L}\p{N} .&+_-]{0,79}$/u;
function safeNotesFontFamily(value) {
  const name = String(value || '').split(',')[0].trim().replace(/^["'](.*)["']$/, '$1');
  return NOTES_FONT_NAME.test(name) ? name : '';
}
function safeNotesSpanStyle(element) {
  const probe = document.createElement('span');
  probe.setAttribute('style', element.getAttribute('style') || '');
  const declarations = [];
  const fontSize = safeNotesFontSize(probe.style.fontSize);
  const fontFamily = safeNotesFontFamily(probe.style.fontFamily);
  const colour = safeNotesInlineColour(probe.style.color);
  const background = safeNotesInlineColour(probe.style.backgroundColor);
  if (fontSize) declarations.push(`font-size: ${fontSize}`);
  if (fontFamily) declarations.push(`font-family: "${fontFamily}"`);
  if (colour) declarations.push(`color: ${colour}`);
  if (background) declarations.push(`background-color: ${background}`);
  return declarations.join('; ');
}
function safeNotesBlockStyle(element) {
  const probe = document.createElement('div');
  probe.setAttribute('style', element.getAttribute('style') || '');
  const alignment = String(probe.style.textAlign || '').toLowerCase();
  return ['left', 'center', 'right', 'justify'].includes(alignment) ? `text-align: ${alignment}` : '';
}
const SAFE_NOTES_EQUATION_SPAN_CLASSES = new Set([
  'notes-equation-fraction',
  'notes-equation-numerator',
  'notes-equation-denominator',
  'notes-equation-root',
  'notes-equation-radical',
  'notes-equation-radicand',
  'notes-equation-text'
]);

function isSafeNotesEquationChild(node, depth = 0, budget = { nodes: 0, textCharacters: 0 }) {
  if (depth > 8) return false;
  if (node.nodeType === Node.TEXT_NODE) {
    budget.textCharacters += node.textContent.length;
    return budget.textCharacters <= 500;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return false;
  budget.nodes += 1;
  if (budget.nodes > 100) return false;

  if (node.tagName === 'SUP' || node.tagName === 'SUB') {
    return node.attributes.length === 0 &&
      [...node.childNodes].every(child => isSafeNotesEquationChild(child, depth + 1, budget));
  }
  if (node.tagName === 'SPAN') {
    const className = node.getAttribute('class') || '';
    return SAFE_NOTES_EQUATION_SPAN_CLASSES.has(className) &&
      [...node.attributes].every(attribute => attribute.name === 'class') &&
      [...node.childNodes].every(child => isSafeNotesEquationChild(child, depth + 1, budget));
  }
  return false;
}

function safeHtml(html, allowCanvasBlocks = false) {
  const parsed = new DOMParser().parseFromString(String(html || ''), 'text/html');
  let canvasBlockCount = 0;
  const allowed = new Set(['P','DIV','H1','H2','H3','H4','H5','H6','STRONG','B','EM','I','U','S','STRIKE','DEL','CODE','PRE','SUB','SUP','UL','OL','LI','BLOCKQUOTE','BR','SPAN','TABLE','THEAD','TBODY','TFOOT','TR','TD','TH','HR','A']);
  const removedContents = new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','MATH','TEMPLATE','NOSCRIPT','FORM','INPUT','BUTTON','VIDEO','AUDIO','SOURCE','META','LINK']);
  const fontSizes = { '1': '10px', '2': '12px', '3': '14px', '4': '18px', '5': '24px', '6': '36px', '7': '48px' };
  const walk = (node) => {
    [...node.childNodes].forEach(originalChild => {
      let child = originalChild;
      if (child.nodeType === Node.ELEMENT_NODE) {
        if (child.getAttribute('data-notes-canvas-ui') === '1') { child.remove(); return; }
        if (removedContents.has(child.tagName)) { child.remove(); return; }
        if (child.tagName === 'FONT') {
          const span = document.createElement('span');
          const fontSize = fontSizes[child.getAttribute('size') || ''];
          const colour = safeNotesInlineColour(child.getAttribute('color'));
          const fontFamily = safeNotesFontFamily(child.getAttribute('face'));
          if (fontSize) span.style.fontSize = fontSize;
          if (fontFamily) span.style.fontFamily = `"${fontFamily}"`;
          if (colour) span.style.color = colour;
          span.append(...child.childNodes);
          child.replaceWith(span);
          child = span;
        }
        if (!allowed.has(child.tagName)) { child.replaceWith(document.createTextNode(child.textContent || '')); return; }
        if (child.tagName === 'A') {
          let safeLink = null;
          try {
            const candidate = new URL(child.getAttribute('href') || '');
            const internalPageLink = candidate.protocol === 'brightdesk-notes:' &&
              /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(candidate.pathname);
            if ((['https:', 'http:', 'mailto:'].includes(candidate.protocol) || internalPageLink) &&
                !candidate.username && !candidate.password && candidate.href.length <= 2048) safeLink = candidate.href;
          } catch {}
          if (!safeLink) { child.replaceWith(document.createTextNode(child.textContent || '')); return; }
          child.setAttribute('href', safeLink);
          child.setAttribute('rel', 'noopener noreferrer');
          [...child.attributes].forEach(attr => { if (!['href', 'rel'].includes(attr.name)) child.removeAttribute(attr.name); });
        } else if (child.tagName === 'SPAN') {
          const equationLabel = child.getAttribute('aria-label') || '';
          const equationBudget = { nodes: 0, textCharacters: 0 };
          const equationChildrenAreSafe = [...child.childNodes].every(node => isSafeNotesEquationChild(node, 0, equationBudget));
          const isEquation = child.getAttribute('class') === 'notes-equation' &&
            child.getAttribute('role') === 'math' &&
            child.getAttribute('contenteditable') === 'false' &&
            equationLabel.trim().length > 0 && equationLabel.length <= 600 &&
            !Array.from(equationLabel).some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127);
          if (isEquation) {
            if (!equationChildrenAreSafe) child.textContent = child.textContent || '';
            [...child.attributes].forEach(attr => child.removeAttribute(attr.name));
            child.setAttribute('class', 'notes-equation');
            child.setAttribute('role', 'math');
            child.setAttribute('aria-label', equationLabel);
            child.setAttribute('contenteditable', 'false');
            return;
          } else {
            const style = safeNotesSpanStyle(child);
            [...child.attributes].forEach(attr => child.removeAttribute(attr.name));
            if (style) child.setAttribute('style', style);
          }
        } else {
          const isCell = child.tagName === 'TD' || child.tagName === 'TH';
          const isCanvasBlock = allowCanvasBlocks && node === parsed.body && child.tagName === 'DIV' &&
            child.getAttribute('data-notes-canvas-block') === '1' &&
            canvasBlockCount < window.BrightdeskNotesCanvas.MAX_CANVAS_BLOCKS;
          const diagramType = child.getAttribute('data-diagram-type') || '';
          let isNotesDiagramSource = false;
          if (allowCanvasBlocks && child.tagName === 'PRE' &&
              child.getAttribute('class') === 'notes-diagram-source' &&
              child.getAttribute('data-notes-diagram') === '1' &&
              child.getAttribute('contenteditable') === 'false' &&
              ['flowchart', 'sequence', 'mindmap', 'class', 'er', 'state', 'gantt', 'bar', 'line', 'pie'].includes(diagramType) &&
              [...child.childNodes].every(item => item.nodeType === Node.TEXT_NODE)) {
            try {
              isNotesDiagramSource = window.BrightdeskNotesDiagrams.parseDiagramSource(child.textContent || '').type === diagramType;
            } catch {}
          }
          const blockTags = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'LI', 'BLOCKQUOTE', 'TD', 'TH']);
          const blockStyle = blockTags.has(child.tagName) && !isCanvasBlock ? safeNotesBlockStyle(child) : '';
          const inlineStyle = ['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'DEL', 'SUB', 'SUP'].includes(child.tagName) ? safeNotesSpanStyle(child) : '';
          if (isCanvasBlock) {
            canvasBlockCount += 1;
            const rect = window.BrightdeskNotesCanvas.normaliseRect({
              x: child.getAttribute('data-x'),
              y: child.getAttribute('data-y'),
              width: child.getAttribute('data-width'),
              height: child.getAttribute('data-height')
            });
            [...child.attributes].forEach(attr => child.removeAttribute(attr.name));
            child.setAttribute('class', 'notes-canvas-block');
            child.setAttribute('data-notes-canvas-block', '1');
            Object.entries(rect).forEach(([key, value]) => child.setAttribute('data-' + key, String(value)));
          } else if (allowCanvasBlocks && child.tagName === 'PRE' && child.hasAttribute('data-notes-part') &&
              [...child.childNodes].every(item => item.nodeType === Node.TEXT_NODE) &&
              window.BrightdeskNotesParts.isSound(child.getAttribute('data-notes-part'), child.textContent)) {
            const kind = child.getAttribute('data-notes-part');
            [...child.attributes].forEach(attr => child.removeAttribute(attr.name));
            child.setAttribute('class', 'notes-part');
            child.setAttribute('data-notes-part', kind);
            child.setAttribute('contenteditable', 'false');
          } else if (isNotesDiagramSource) {
            [...child.attributes].forEach(attr => child.removeAttribute(attr.name));
            child.setAttribute('class', 'notes-diagram-source');
            child.setAttribute('data-notes-diagram', '1');
            child.setAttribute('data-diagram-type', diagramType);
            child.setAttribute('contenteditable', 'false');
          } else {
            [...child.attributes].forEach(attr => {
              const isSpan = isCell && (attr.name === 'colspan' || attr.name === 'rowspan') && /^[1-9]\\d{0,2}$/.test(attr.value) && Number(attr.value) <= 100;
              if (!isSpan) child.removeAttribute(attr.name);
            });
            if (blockStyle) child.setAttribute('style', blockStyle);
            if (inlineStyle) {
              // A colour or font that the browser put on bold or italic text moves to a span inside it, where it is kept.
              const span = document.createElement('span');
              span.setAttribute('style', inlineStyle);
              span.append(...child.childNodes);
              child.append(span);
            }
          }
        }
        walk(child);
      } else if (child.nodeType !== Node.TEXT_NODE) child.remove();
    });
  };
  walk(parsed.body); return parsed.body.innerHTML;
}
function letter(n) { let result = ''; for (n++; n > 0; n = Math.floor((n - 1) / 26)) result = String.fromCharCode(65 + (n - 1) % 26) + result; return result; }
function cellRaw(row, col) { return String(activeDoc().cells?.[row]?.[col] ?? ''); }
function cellNumeric(row, col) { return window.BrightdeskFormula.calculateCell(activeDoc().cells || [], row, col); }
function colIndex(label) { return window.BrightdeskFormula.columnIndex(label); }
const ribbonTabs = {
  pages: ['home', 'insert', 'layout', 'review', 'view'],
  sheets: ['home', 'insert', 'formulas', 'data', 'view'],
  slides: ['home', 'insert', 'design', 'slideShow', 'view'],
  notes: ['home', 'insert', 'draw', 'layout', 'review', 'view']
};
function ribbonGroup(toolbar, label) {
  const group = document.createElement('div'); group.className = 'ribbon-group';
  const commands = document.createElement('div'); commands.className = 'ribbon-command-row';
  const caption = document.createElement('span'); caption.className = 'ribbon-group-label'; caption.textContent = label;
  group.append(commands, caption); toolbar.append(group); return commands;
}
function renderRibbonTabs() {
  const tabs = $('ribbon-tabs'); tabs.innerHTML = '';
  const productTabs = window.BrightdeskFrame?.isStarted() ? window.BrightdeskProductWindow.tabs : (ribbonTabs[state.app] || ['home']).map(tabKey => [tabKey, t(`ribbon.${tabKey}`)]);
  productTabs.forEach(([tabKey, tab]) => {
    const button = document.createElement('button'); button.className = 'ribbon-tab'; button.textContent = tab;
    button.setAttribute('role', 'tab'); button.setAttribute('aria-selected', String(state.ribbonTab === tabKey));
    button.classList.toggle('active', state.ribbonTab === tabKey);
    button.addEventListener('click', () => { state.ribbonTab = tabKey; renderToolbar(); }); tabs.append(button);
  });
}
function renderToolbar() {
  const toolbar = $('toolbar'); toolbar.innerHTML = ''; renderRibbonTabs();
  if (window.BrightdeskFrame?.isStarted() && state.ribbonTab === 'draw') queueMicrotask(() => window.BrightdeskProductWindow.arrangeDrawTab(toolbar));
  else if (window.BrightdeskFrame?.isStarted()) {
    window.BrightdeskProductWindow.renderRibbon(toolbar, state.ribbonTab);
    return;
  }
  const label = (key) => t(`common.${key}`);
  const group = (key) => ribbonGroup(toolbar, label(key));
  const addButton = (container, label, action, title = label) => {
    const button = document.createElement('button'); button.className = 'tool'; button.textContent = label; button.title = title;
    button.addEventListener('click', action); container.append(button); return button;
  };
  const app = state.app, tab = state.ribbonTab;
  if (app === 'pages') {
    if (tab === 'home') {
      const font = group('text');
      [[label('bold'),'bold'],[label('italic'),'italic'],[label('underline'),'underline'],[label('heading1'),'heading'],[label('heading2'),'subheading']].forEach(([label, cmd]) => addButton(font, label, () => {
        editor.focus(); if (cmd === 'heading') document.execCommand('formatBlock', false, 'H1'); else if (cmd === 'subheading') document.execCommand('formatBlock', false, 'H2'); else document.execCommand(cmd); persist();
      }, label));
      const para = group('paragraph');
      addButton(para, label('bullets'), () => { editor.focus(); document.execCommand('insertUnorderedList'); persist(); });
      addButton(para, label('numbering'), () => { editor.focus(); document.execCommand('insertOrderedList'); persist(); });
      addButton(para, label('quote'), () => { editor.focus(); document.execCommand('formatBlock', false, 'BLOCKQUOTE'); persist(); });
      const edit = group('editing');
      addButton(edit, label('undo'), () => { editor.focus(); document.execCommand('undo'); persist(); });
      addButton(edit, label('redo'), () => { editor.focus(); document.execCommand('redo'); persist(); });
      addButton(group('export'), label('pdf'), exportPdf, 'Export as PDF');
    } else if (tab === 'insert') {
      const insert = group('tools');
      addButton(insert, label('table'), () => { editor.focus(); document.execCommand('insertHTML', false, '<table><tbody><tr><td> </td><td> </td></tr><tr><td> </td><td> </td></tr></tbody></table><p></p>'); persist(); });
      addButton(insert, label('horizontalLine'), () => { editor.focus(); document.execCommand('insertHorizontalRule'); persist(); });
      addButton(insert, label('date'), () => { editor.focus(); document.execCommand('insertText', false, new Date().toLocaleDateString()); persist(); });
    } else if (tab === 'layout') {
      const layout = group('paragraph');
      [[label('alignLeft'),'justifyLeft'],[label('centre'),'justifyCenter'],[label('alignRight'),'justifyRight'],[label('justify'),'justifyFull']].forEach(([label, command]) => addButton(layout, label, () => { editor.focus(); document.execCommand(command); persist(); }));
      const page = group('Page setup');
      const addPageSelect = (caption, key, options) => {
        const wrap = document.createElement('label'); wrap.className = 'page-setting'; wrap.textContent = caption;
        const select = document.createElement('select'); select.className = 'page-setting-select'; select.setAttribute('aria-label', caption);
        options.forEach(([value, text]) => { const option = document.createElement('option'); option.value = value; option.textContent = text; select.append(option); });
        const current = pageLayout.normalizePageLayout(activeDoc().pageSettings || {}); select.value = current[key];
        select.addEventListener('change', () => { const next = pageLayout.normalizePageLayout({ ...activeDoc().pageSettings, [key]: select.value }); activeDoc().pageSettings = next; applyPageLayout(); persist(); });
        wrap.append(select); page.append(wrap);
      };
      addPageSelect('Paper', 'size', [['A4','A4'],['Letter','US Letter'],['Legal','US Legal']]);
      addPageSelect('Orientation', 'orientation', [['portrait','Portrait'],['landscape','Landscape']]);
      addPageSelect('Margins', 'margin', [['normal','Normal'],['narrow','Narrow'],['moderate','Moderate'],['wide','Wide']]);
    } else if (tab === 'review') {
      const review = group('proofing');
      addButton(review, label('wordCount'), () => { const count = (editor.innerText.trim().match(/\S+/g) || []).length; setStatus(`${count} ${t('common.words')}`); });
      addButton(review, label('spellCheck'), () => { editor.spellcheck = !editor.spellcheck; setStatus(`Spell check ${editor.spellcheck ? 'on' : 'off'}`); });
    } else {
      const view = group('zoom');
      addButton(view, label('zoomOut'), () => changeEditorZoom(-10)); addButton(view, '100%', () => { state.editorZoom = 100; applyEditorZoom(); }); addButton(view, label('zoomIn'), () => changeEditorZoom(10));
      addButton(view, label('focusMode'), () => { state.focusMode = !state.focusMode; $('workspace').classList.toggle('focus-mode', state.focusMode);
    $('workspace').classList.toggle('todo-mode', state.app === 'todo'); });
    }
  } else if (app === 'sheets') {
    if (tab === 'home') {
      const cell = group('cell');
      const ref = document.createElement('span'); ref.className = 'cell-ref'; ref.textContent = `${letter(state.selectedCell.col)}${state.selectedCell.row + 1}`; cell.append(ref);
      const formula = document.createElement('input'); formula.id = 'formula-input'; formula.className = 'formula-input'; formula.placeholder = label('enterValue'); formula.value = cellRaw(state.selectedCell.row, state.selectedCell.col);
      formula.addEventListener('change', () => { setCell(state.selectedCell.row, state.selectedCell.col, formula.value); refreshSheetValues(); }); cell.append(formula);
      const grid = group('cells'); addButton(grid, `+ ${label('row')}`, () => addSheetRow()); addButton(grid, `+ ${label('column')}`, () => addSheetColumn());
    } else if (tab === 'insert') {
      const insert = group('tools'); addButton(insert, label('newRow'), addSheetRow); addButton(insert, label('newColumn'), addSheetColumn);
    } else if (tab === 'formulas') {
      const fn = group('functions');
      ['SUM','AVERAGE','MIN','MAX','COUNT'].forEach(name => addButton(fn, name, () => insertColumnFormula(name), `Insert ${name} formula for the selected column`));
    } else if (tab === 'data') {
      const data = group('sort');
      addButton(data, label('sortAZ'), () => sortSheetColumn(false)); addButton(data, label('sortZA'), () => sortSheetColumn(true));
    } else {
      const view = group('zoom');
      addButton(view, label('zoomOut'), () => changeSheetZoom(-10)); addButton(view, `${state.sheetZoom}%`, () => { state.sheetZoom = 100; applySheetZoom(); }); addButton(view, label('zoomIn'), () => changeSheetZoom(10));
    }
  } else if (app === 'slides') {
    if (tab === 'home') {
      const slides = group('slides'); addButton(slides, label('newSlide'), addSlide); addButton(slides, label('duplicate'), duplicateSlide); addButton(slides, label('delete'), deleteSlide);
    } else if (tab === 'insert') {
      const insert = group('slideContent'); addButton(insert, label('titleSlide'), () => addSlideWithContent('Title', 'Add a subtitle')); addButton(insert, label('textSlide'), () => addSlideWithContent('New section', 'Add your points here'));
    } else if (tab === 'design') {
      const design = group('themes');
      [['Lavender','lavender'],['Midnight','midnight'],['Paper','paper']].forEach(([label, theme]) => addButton(design, label, () => setSlideTheme(theme)));
    } else if (tab === 'slideShow') {
      const show = group('startPresentation'); addButton(show, label('fromCurrentSlide'), presentSlides);
    } else {
      const view = group('zoom'); addButton(view, label('fitSlide'), () => { slideWrap.scrollTop = 0; setStatus('Slide fitted to workspace'); });
      addButton(view, label('slideCount'), () => setStatus(`${activeDoc().slides.length} slides`));
    }
  } else if (app === 'notes') {
    if (tab === 'home') {
      const formatting = ribbonGroup(toolbar, 'Text');
      addButton(formatting, 'Bold', () => formatNote('bold'));
      addButton(formatting, 'Italic', () => formatNote('italic'));
      addButton(formatting, 'Underline', () => formatNote('underline'));
      addNotesTextStyleControls(formatting);
      const paragraph = ribbonGroup(toolbar, 'Paragraph');
      addButton(paragraph, 'Heading 1', () => formatNote('formatBlock', 'H1'));
      addButton(paragraph, 'Heading 2', () => formatNote('formatBlock', 'H2'));
      addButton(paragraph, 'Bullets', () => formatNote('insertUnorderedList'));
      addButton(paragraph, 'Numbering', () => formatNote('insertOrderedList'));
      addButton(paragraph, 'Quote', () => formatNote('formatBlock', 'BLOCKQUOTE'));
      const edit = ribbonGroup(toolbar, 'Editing');
      addButton(edit, 'Undo', () => formatNote('undo'));
      addButton(edit, 'Redo', () => formatNote('redo'));
      const links = ribbonGroup(toolbar, 'Links');
      addButton(links, 'Link', insertNotesLink);
      addButton(links, 'Page link', insertNotesPageLink);
      const note = group('note'); addButton(note, label('exportNote'), exportCurrent);
      addButton(note, t('notes.printPage'), printNotesPage);
      addButton(note, label('clearNote'), () => { if (confirm('Clear this page?')) { const notesEditor = $('notes-editor'); notesEditor.innerHTML = ''; notesEditor.classList.remove('notes-canvas-layout'); notesEditor.dataset.canvasLayout = 'false'; const page = activeNotesPage(); if (page) { page.content = ''; page.format = 'html'; } activeDoc().text = ''; persist(); } });
    } else if (tab === 'insert') {
      const insert = group('tools');
      addButton(insert, t('notes.insertDiagramChart'), insertNotesDiagram);
      addButton(insert, label('date'), () => insertNoteText(new Date().toLocaleDateString()));
      addButton(insert, 'Table', () => {
        const editor = $('notes-editor'); focusNotesCanvasSelection(editor);
        document.execCommand('insertHTML', false, '<table><tbody><tr><td> </td><td> </td></tr><tr><td> </td><td> </td></tr></tbody></table><p></p>');
        saveActiveNotesPage();
      });
      addButton(insert, label('divider'), () => insertNoteText('\n\n---\n\n'));
      addButton(insert, label('checklistItem'), () => insertNoteText('\n☐ '));
      addButton(insert, t('notes.insertEquation'), insertNotesEquation);
      addButton(insert, t('notes.addContainer'), addNotesCanvasBlock);
      if (notesCanvasBlocks().length) addButton(insert, t('notes.returnToText'), returnNotesCanvasToFlow);
    } else if (tab === 'draw') {
      const drawing = group('tools');
      const penButton = addButton(drawing, t('notes.penTool'), () => selectNotesInkTool('pen'));
      penButton.id = 'notes-pen-tool';
      penButton.setAttribute('aria-pressed', String(state.notesInkTool === 'pen'));
      const highlighterButton = addButton(drawing, t(state.notesInkTool === 'highlighter' ? 'notes.highlighterActive' : 'notes.highlighter'), () => {
        selectNotesInkTool(state.notesInkTool === 'highlighter' ? 'pen' : 'highlighter');
      });
      highlighterButton.id = 'notes-highlighter-toggle';
      highlighterButton.setAttribute('aria-pressed', String(state.notesInkTool === 'highlighter'));

      const automaticShapesButton = addButton(drawing, t('notes.automaticShapes'), () => {
        state.notesAutomaticShapesEnabled = !state.notesAutomaticShapesEnabled;
        localStorage.setItem('brightdesk-notes-automatic-shapes', String(state.notesAutomaticShapesEnabled));
        automaticShapesButton.setAttribute('aria-pressed', String(state.notesAutomaticShapesEnabled));
        setStatus(t(state.notesAutomaticShapesEnabled ? 'notes.automaticShapesOn' : 'notes.automaticShapesOff'));
      });
      automaticShapesButton.id = 'notes-auto-shapes-toggle';
      automaticShapesButton.title = t('notes.automaticShapesHelp');
      automaticShapesButton.setAttribute('aria-pressed', String(state.notesAutomaticShapesEnabled));
      addButton(drawing, state.notesInkOpen ? 'Close drawing' : 'Draw', () => { state.notesInkOpen = !state.notesInkOpen; if (!state.notesInkOpen) { state.notesInkEraserMode = false; state.notesInkSelectionMode = false; state.notesInkSelectedStrokeIndices = []; state.notesInkSelectionPageId = null; lassoButton?.setAttribute('aria-pressed', 'false'); } renderNotesInk(); });
      const eraserButton = addButton(drawing, t('notes.eraser'), () => {
        state.notesInkOpen = true;
        state.notesInkSelectionMode = false;
        state.notesInkSelectedStrokeIndices = [];
        state.notesInkSelectionPageId = null;
        state.notesInkEraserMode = !state.notesInkEraserMode;
        lassoButton?.setAttribute('aria-pressed', 'false');
        eraserButton.textContent = t(state.notesInkEraserMode ? 'notes.eraserActive' : 'notes.eraser');
        eraserButton.setAttribute('aria-pressed', String(state.notesInkEraserMode));
        renderNotesInk();
      });
      eraserButton.type = 'button';
      eraserButton.setAttribute('aria-pressed', String(state.notesInkEraserMode));
      eraserButton.title = t('notes.eraser');
      const lassoButton = addButton(drawing, t('notes.lassoSelect'), () => {
        state.notesInkOpen = true;
        state.notesInkEraserMode = false;
        state.notesInkSelectionMode = !state.notesInkSelectionMode;
        state.notesInkSelectedStrokeIndices = [];
        state.notesInkSelectionPageId = state.notesInkSelectionMode ? (activeNotesPage()?.id || null) : null;
        state.notesInkLassoPoints = [];
        state.notesActiveInkLasso = null;
        state.notesActiveInkMove = null;
        lassoButton.setAttribute('aria-pressed', String(state.notesInkSelectionMode));
        renderNotesInk();
      });
      lassoButton.setAttribute('aria-pressed', String(state.notesInkSelectionMode));
      const clearSelectionButton = addButton(drawing, t('notes.clearSelection'), () => {
        state.notesInkSelectedStrokeIndices = [];
        state.notesInkSelectionPageId = null;
        state.notesInkLassoPoints = [];
        state.notesActiveInkLasso = null;
        state.notesActiveInkMove = null;
        renderNotesInk();
        setStatus(t('notes.noInkSelection'));
      });
      const scaleUpButton = addButton(drawing, t('notes.inkScaleUp'), () => transformSelectedNotesInk('scale', 1.15));
      scaleUpButton.id = 'notes-ink-scale-up';
      scaleUpButton.disabled = !state.notesInkSelectedStrokeIndices.length;
      const scaleDownButton = addButton(drawing, t('notes.inkScaleDown'), () => transformSelectedNotesInk('scale', 0.87));
      scaleDownButton.id = 'notes-ink-scale-down';
      scaleDownButton.disabled = !state.notesInkSelectedStrokeIndices.length;
      const rotateLeftButton = addButton(drawing, t('notes.inkRotateLeft'), () => transformSelectedNotesInk('rotate', -15));
      rotateLeftButton.id = 'notes-ink-rotate-left';
      rotateLeftButton.disabled = !state.notesInkSelectedStrokeIndices.length;
      const rotateRightButton = addButton(drawing, t('notes.inkRotateRight'), () => transformSelectedNotesInk('rotate', 15));
      rotateRightButton.id = 'notes-ink-rotate-right';
      rotateRightButton.disabled = !state.notesInkSelectedStrokeIndices.length;
      addButton(drawing, 'Undo ink', () => {
        const notebook = activeNotesNotebook(), page = activeNotesPage();
        if (!notebook || !page) return;
        try {
          const removed = window.BrightdeskNotesService.removeLastInkStroke(notebook,page.id,'local-owner');
          if (removed) persist();
          renderNotesInk();
        } catch (error) { setStatus(error.message); }
      });
      addButton(drawing, 'Clear ink', () => {
        const notebook = activeNotesNotebook(), page = activeNotesPage();
        if (!notebook || !page || !(page.inkStrokes || []).length) return;
        if (!confirm('Clear all drawing strokes on this page? The written note will stay.')) return;
        try {
          window.BrightdeskNotesService.clearInkStrokes(notebook,page.id,'local-owner');
          persist(); renderNotesInk();
        } catch (error) { setStatus(error.message); }
      });
      const shapeTools = ribbonGroup(toolbar, t('notes.shapes'));
      [
        ['rectangle', 'notes.shapeRectangle'],
        ['ellipse', 'notes.shapeEllipse'],
        ['triangle', 'notes.shapeTriangle'],
        ['diamond', 'notes.shapeDiamond'],
        ['line', 'notes.shapeLine'],
        ['arrow', 'notes.shapeArrow']
      ].forEach(([shape, key]) => addButton(shapeTools, t(key), () => addNotesShape(shape)));
    } else if (tab === 'layout') {
      const alignment = ribbonGroup(toolbar, label('paragraph'));
      [[label('alignLeft'), 'justifyLeft'], [label('centre'), 'justifyCenter'], [label('alignRight'), 'justifyRight'], [label('justify'), 'justifyFull']].forEach(([caption, command]) => {
        addButton(alignment, caption, () => formatNotesParagraph(command));
      });
      const indentation = ribbonGroup(toolbar, label('indentation'));
      addButton(indentation, label('indent'), () => formatNotesParagraph('indent'));
      addButton(indentation, label('outdent'), () => formatNotesParagraph('outdent'));
    } else if (tab === 'review') {
      const proofing = group('proofing');
      const notesEditor = $('notes-editor');
      const spellCheckButton = addButton(proofing, label('spellCheck'), () => {
        notesEditor.spellcheck = !notesEditor.spellcheck;
        spellCheckButton.setAttribute('aria-pressed', String(notesEditor.spellcheck));
        setStatus(t(notesEditor.spellcheck ? 'notes.spellCheckOn' : 'notes.spellCheckOff'));
      });
      spellCheckButton.setAttribute('aria-pressed', String(notesEditor.spellcheck));
      if (state.installedDictionaries.length) {
        addButton(proofing, t('notes.checkWithDictionary'), checkCurrentDocumentSpelling);
      }
      const textTools = group('text');
      addButton(textTools, label('wordCount'), () => {
        const count = (currentDocumentText().trim().match(/\S+/g) || []).length;
        setStatus(`${count} ${t('common.words')}`);
      });
    } else {
      const view = group('zoom'); addButton(view, label('focusMode'), () => { state.focusMode = !state.focusMode; $('workspace').classList.toggle('focus-mode', state.focusMode); });
    }
  } else if (genericConfigs[app]) {
    const tools = group('tools');
    addButton(tools, 'New section', () => { editor.focus(); document.execCommand('insertHTML', false, '<h2>New section</h2><p>Start writing here.</p>'); persist(); });
    addButton(tools, 'Checklist', () => { editor.focus(); document.execCommand('insertHTML', false, '<p>☐ Task</p>'); persist(); });
    addButton(tools, 'Date', () => { editor.focus(); document.execCommand('insertText', false, new Date().toLocaleDateString()); persist(); });
    addButton(tools, 'Export PDF', exportPdf, 'Export the current Brightdesk module document as PDF');
  }
  if (state.installedDictionaries.length && state.app !== 'notes') {
    const dictionaryTools = ribbonGroup(toolbar, 'Dictionary');
    addButton(dictionaryTools, 'Check spelling', checkCurrentDocumentSpelling, 'Check this document with the selected open-source dictionary');
  }
}
function addSheetRow() { const cells = activeDoc().cells; cells.push(Array(cells[0]?.length || 12).fill('')); renderSheet(); persist(); }
function addSheetColumn() { activeDoc().cells.forEach(row => row.push('')); renderSheet(); persist(); }
function insertColumnFormula(name) {
  const { row, col } = state.selectedCell; const column = letter(col);
  const start = row > 0 ? 1 : 2; const end = row > 0 ? row : Math.max(6, row + 6);
  const value = `=${name}(${column}${start}:${column}${end})`; setCell(row, col, value); renderSheet();
}
function sortSheetColumn(descending) {
  const col = state.selectedCell.col;
  activeDoc().cells.sort((a, b) => {
    const av = String(a[col] ?? '').toLocaleLowerCase(), bv = String(b[col] ?? '').toLocaleLowerCase();
    const an = Number(av), bn = Number(bv);
    const result = av !== '' && bv !== '' && Number.isFinite(an) && Number.isFinite(bn) ? an - bn : av.localeCompare(bv);
    return descending ? -result : result;
  }); renderSheet(); persist();
}
function applyPageLayout() {
  if (!pageLayout || state.app !== 'pages') return;
  const settings = pageLayout.normalizePageLayout(activeDoc().pageSettings || {});
  activeDoc().pageSettings = settings;
  Object.assign(editor.style, pageLayout.getPageStyle(settings));
  editor.style.maxWidth = 'calc(100% - 40px)';
}
function changeEditorZoom(delta) { state.editorZoom = Math.max(70, Math.min(160, state.editorZoom + delta)); applyEditorZoom(); }
function applyEditorZoom() { editor.style.fontSize = `${14 * state.editorZoom / 100}px`; setStatus(`Document zoom ${state.editorZoom}%`); }
function changeSheetZoom(delta) { state.sheetZoom = Math.max(70, Math.min(160, state.sheetZoom + delta)); applySheetZoom(); }
function applySheetZoom() { sheetWrap.style.zoom = `${state.sheetZoom}%`; setStatus(`Sheet zoom ${state.sheetZoom}%`); }
function addNotesEquationToPage(source) {
  const html = window.BrightdeskNotesEquations.formatLinearEquation(source, t('notes.equationLabel'));
  const dialog = $('notes-equation-dialog');
  if (dialog && dialog.open) dialog.close();
  const editor = $('notes-editor');
  focusNotesCanvasSelection(editor);
  document.execCommand('insertHTML', false, html);
  saveActiveNotesPage();
  rememberNotesSelection();
}

function updateNotesEquationPreview() {
  const source = $('notes-equation-source');
  const preview = $('notes-equation-preview');
  const error = $('notes-equation-error');
  const insert = $('notes-equation-insert');
  if (!source || !preview || !error || !insert) return;

  preview.replaceChildren();
  error.textContent = '';
  error.hidden = true;
  if (!source.value.trim()) {
    insert.disabled = true;
    return;
  }

  try {
    const html = window.BrightdeskNotesEquations.formatLinearEquation(source.value, t('notes.equationLabel'));
    preview.innerHTML = html;
    insert.disabled = false;
  } catch (reason) {
    error.textContent = reason.message || t('notes.equationPrompt');
    error.hidden = false;
    insert.disabled = true;
  }
}

function insertNotesEquationToken(token) {
  const source = $('notes-equation-source');
  const equationEditor = window.BrightdeskNotesEquationEditor;
  if (!source || !equationEditor || typeof equationEditor.insertToken !== 'function') return;

  try {
    const result = window.BrightdeskNotesEquationEditor.insertToken(
      source.value, source.selectionStart, source.selectionEnd, token
    );
    source.value = result.value;
    source.setSelectionRange(result.cursor, result.cursor);
    source.focus();
    updateNotesEquationPreview();
  } catch (error) {
    const message = $('notes-equation-error');
    const preview = $('notes-equation-preview');
    const insert = $('notes-equation-insert');
    if (message) {
      message.textContent = error.message || t('notes.equationPrompt');
      message.hidden = false;
    }
    if (preview) preview.replaceChildren();
    if (insert) insert.disabled = true;
  }
}
function bindNotesEquationDialog(dialog) {
  if (dialog.dataset.bound === 'true') return;
  const source = $('notes-equation-source');
  source.addEventListener('input', updateNotesEquationPreview);
  dialog.querySelectorAll('[data-equation-token]').forEach(button => {
    button.addEventListener('click', () => insertNotesEquationToken(button.dataset.equationToken));
  });
  $('notes-equation-cancel').addEventListener('click', () => dialog.close());
  $('notes-equation-insert').addEventListener('click', commitNotesEquation);
  dialog.dataset.bound = 'true';
}

function commitNotesEquation() {
  const source = $('notes-equation-source');
  const dialog = $('notes-equation-dialog');
  if (!source || !dialog) return false;
  try {
    addNotesEquationToPage(source.value);
    if (dialog.open) dialog.close();
    return true;
  } catch (error) {
    updateNotesEquationPreview();
    setStatus(error.message || t('notes.equationPrompt'));
    return false;
  }
}

function openNotesEquationEditor() {
  const dialog = $('notes-equation-dialog');
  if (!dialog || typeof dialog.showModal !== 'function') {
    const entered = prompt(t('notes.equationPrompt'));
    if (entered === null) return;
    try {
      addNotesEquationToPage(entered);
    } catch (error) {
      setStatus(error.message);
    }
    return;
  }

  rememberNotesSelection();
  bindNotesEquationDialog(dialog);
  const source = $('notes-equation-source');
  source.value = '';
  updateNotesEquationPreview();
  if (!dialog.open) dialog.showModal();
  source.focus();
}
function insertNotesEquation() {
  return openNotesEquationEditor();
}
async function editNotesDiagramSource(sourceNode) {
  if (!sourceNode || !sourceNode.isConnected) return;
  const entered = await askNotes(t('notes.diagramSourcePrompt'), sourceNode.textContent || '', 8);
  if (entered === null) return;

  try {
    const model = window.BrightdeskNotesDiagrams.parseDiagramSource(entered);
    sourceNode.textContent = entered;
    sourceNode.setAttribute('data-diagram-type', model.type);
    saveActiveNotesPage();
    window.BrightdeskNotesDiagrams.renderStoredDiagrams($('notes-editor'), t('notes.editDiagramSource'));
    setStatus(t('notes.diagramUpdated'));
  } catch (error) {
    setStatus(error.message || 'Could not update this diagram.');
  }
}
window.BrightdeskNotesEditDiagramSource = editNotesDiagramSource;

async function insertNotesDiagram() {
  const example = [
    'flowchart TD',
    'A[Start] --> B[Review]',
    'B --> C[Done]'
  ].join('\n');
  const entered = await askNotes(t('notes.diagramSourcePrompt'), example, 8);
  if (entered === null) return;

  try {
    const model = window.BrightdeskNotesDiagrams.parseDiagramSource(entered);
    const sourceHtml = `<pre class="notes-diagram-source" data-notes-diagram="1" data-diagram-type="${model.type}" contenteditable="false">${escapeHtml(entered)}</pre><p><br></p>`;
    const editor = $('notes-editor');
    focusNotesCanvasSelection(editor);
    document.execCommand('insertHTML', false, sourceHtml);
    saveActiveNotesPage();
    window.BrightdeskNotesDiagrams.renderStoredDiagrams(editor, t('notes.editDiagramSource'));
    setStatus(t('notes.diagramAdded'));
  } catch (error) {
    setStatus(error.message || 'Could not add this diagram.');
  }
}
function printNotesPage() {
  saveActiveNotesPage();
  const body = document.body;
  body.classList.add('printing-notes-page');
  try {
    window.print();
  } finally {
    body.classList.remove('printing-notes-page');
  }
}
function notesCanvasBlocks(editor = $('notes-editor')) {
  if (!editor) return [];
  return [...editor.children].filter(child =>
    child instanceof HTMLElement && child.tagName === 'DIV' && child.getAttribute('data-notes-canvas-block') === '1'
  );
}

function readNotesCanvasRect(block) {
  return window.BrightdeskNotesCanvas.normaliseRect({
    x: block.dataset.x,
    y: block.dataset.y,
    width: block.dataset.width,
    height: block.dataset.height
  });
}

function applyNotesCanvasRect(block, value) {
  const rect = window.BrightdeskNotesCanvas.normaliseRect(value);
  Object.entries(rect).forEach(([key, number]) => { block.dataset[key] = String(number); });
  block.style.left = String(rect.x) + 'px';
  block.style.top = String(rect.y) + 'px';
  block.style.width = String(rect.width) + 'px';
  block.style.height = String(rect.height) + 'px';
  return rect;
}

function focusNotesCanvasSelection(editor = $('notes-editor')) {
  if (!editor) return null;
  const selection = window.getSelection();
  const candidateRange = state.notesSelectionRange || state.notesCanvasCaretRange;
  const savedRange = candidateRange && editor.contains(candidateRange.commonAncestorContainer) ? candidateRange : null;
  const node = savedRange ? savedRange.startContainer :
    (selection && selection.rangeCount ? selection.getRangeAt(0).startContainer : null);
  const element = node instanceof Element ? node : node && node.parentElement;
  const block = element && element.closest('.notes-canvas-block');
  const target = block && editor.contains(block) ? block : editor;
  target.focus();
  if (savedRange && selection) {
    selection.removeAllRanges();
    selection.addRange(savedRange);
  }
  return target;
}

function bindNotesCanvasMove(handle, block) {
  handle.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    event.preventDefault();
    const startX = event.clientX, startY = event.clientY, startRect = readNotesCanvasRect(block);
    const onMove = moveEvent => applyNotesCanvasRect(block, window.BrightdeskNotesCanvas.moveRect(
      startRect, moveEvent.clientX - startX, moveEvent.clientY - startY
    ));
    const onEnd = endEvent => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onEnd);
      handle.removeEventListener('pointercancel', onEnd);
      try { handle.releasePointerCapture(endEvent.pointerId); } catch {}
      saveActiveNotesPage();
    };
    try { handle.setPointerCapture(event.pointerId); } catch {}
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onEnd);
    handle.addEventListener('pointercancel', onEnd);
  });
  handle.addEventListener('keydown', event => {
    const step = event.shiftKey ? 1 : 10;
    const delta = {
      ArrowLeft: [-step, 0], ArrowRight: [step, 0],
      ArrowUp: [0, -step], ArrowDown: [0, step]
    }[event.key];
    if (!delta) return;
    event.preventDefault();
    applyNotesCanvasRect(block, window.BrightdeskNotesCanvas.moveRect(readNotesCanvasRect(block), delta[0], delta[1]));
    saveActiveNotesPage();
  });
}

function bindNotesCanvasResize(handle, block) {
  handle.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    event.preventDefault();
    const startX = event.clientX, startY = event.clientY, startRect = readNotesCanvasRect(block);
    const onMove = moveEvent => applyNotesCanvasRect(block, window.BrightdeskNotesCanvas.resizeRect(
      startRect, moveEvent.clientX - startX, moveEvent.clientY - startY
    ));
    const onEnd = endEvent => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onEnd);
      handle.removeEventListener('pointercancel', onEnd);
      try { handle.releasePointerCapture(endEvent.pointerId); } catch {}
      saveActiveNotesPage();
    };
    try { handle.setPointerCapture(event.pointerId); } catch {}
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onEnd);
    handle.addEventListener('pointercancel', onEnd);
  });
  handle.addEventListener('keydown', event => {
    const step = event.shiftKey ? 1 : 10;
    const delta = {
      ArrowLeft: [-step, 0], ArrowRight: [step, 0],
      ArrowUp: [0, -step], ArrowDown: [0, step]
    }[event.key];
    if (!delta) return;
    event.preventDefault();
    applyNotesCanvasRect(block, window.BrightdeskNotesCanvas.resizeRect(readNotesCanvasRect(block), delta[0], delta[1]));
    saveActiveNotesPage();
  });
}

function decorateNotesCanvasBlock(block, index) {
  block.classList.add('notes-canvas-block');
  block.contentEditable = 'true';
  block.setAttribute('role', 'group');
  block.setAttribute('aria-label', t('notes.canvasContainer') + ' ' + (index + 1));
  applyNotesCanvasRect(block, readNotesCanvasRect(block));
  if (block.querySelector(':scope > [data-notes-canvas-ui="1"]')) return;

  const controls = document.createElement('div');
  controls.className = 'notes-canvas-controls';
  controls.setAttribute('data-notes-canvas-ui', '1');
  controls.contentEditable = 'false';

  const move = document.createElement('button');
  move.type = 'button';
  move.className = 'notes-canvas-move';
  move.textContent = t('notes.moveContainer');
  move.setAttribute('aria-label', t('notes.moveContainer'));
  move.title = t('notes.moveContainer');
  move.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown ArrowLeft ArrowRight');
  bindNotesCanvasMove(move, block);
  controls.append(move);
  block.prepend(controls);

  const resize = document.createElement('button');
  resize.type = 'button';
  resize.className = 'notes-canvas-resize';
  resize.textContent = '↘';
  resize.setAttribute('data-notes-canvas-ui', '1');
  resize.setAttribute('aria-label', t('notes.resizeContainer'));
  resize.title = t('notes.resizeContainer');
  resize.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown ArrowLeft ArrowRight');
  resize.contentEditable = 'false';
  bindNotesCanvasResize(resize, block);
  block.append(resize);
}

function activateNotesCanvasBlocks(editor = $('notes-editor')) {
  const blocks = notesCanvasBlocks(editor);
  editor.classList.toggle('notes-canvas-layout', blocks.length > 0);
  editor.dataset.canvasLayout = blocks.length ? 'true' : 'false';
  editor.contentEditable = blocks.length ? 'false' : 'true';
  blocks.forEach((block, index) => decorateNotesCanvasBlock(block, index));
  return blocks;
}

function makeNotesCanvasBlock(rect, html = '<p><br></p>') {
  const block = document.createElement('div');
  block.setAttribute('data-notes-canvas-block', '1');
  block.innerHTML = html;
  applyNotesCanvasRect(block, rect);
  return block;
}

function addNotesCanvasBlock() {
  const editor = $('notes-editor');
  let blocks = notesCanvasBlocks(editor);
  if (!blocks.length) {
    const first = makeNotesCanvasBlock(window.BrightdeskNotesCanvas.nextRect(0), editor.innerHTML || '<p><br></p>');
    editor.replaceChildren(first);
    blocks = [first];
  } else {
    if (!window.BrightdeskNotesCanvas.canAddBlock(blocks.length)) {
      setStatus(t('notes.canvasLimit'));
      return false;
    }
    const block = makeNotesCanvasBlock(window.BrightdeskNotesCanvas.nextRect(blocks.length));
    editor.append(block);
    blocks.push(block);
  }
  activateNotesCanvasBlocks(editor);
  const created = blocks[blocks.length - 1];
  created.focus();
  saveActiveNotesPage();
  renderToolbar();
  return true;
}

function returnNotesCanvasToFlow() {
  const editor = $('notes-editor');
  const blocks = notesCanvasBlocks(editor);
  if (!blocks.length) return false;
  const content = document.createDocumentFragment();
  [...editor.childNodes].forEach(child => {
    if (child instanceof HTMLElement && child.getAttribute('data-notes-canvas-block') === '1') {
      [...child.childNodes].forEach(nested => {
        if (!(nested instanceof HTMLElement && nested.getAttribute('data-notes-canvas-ui') === '1')) content.append(nested);
      });
    } else {
      content.append(child);
    }
  });
  editor.replaceChildren(content);
  editor.classList.remove('notes-canvas-layout');
  editor.dataset.canvasLayout = 'false';
  editor.contentEditable = 'true';
  saveActiveNotesPage();
  renderToolbar();
  return true;
}

function saveActiveNotesPage() {
  const editor = $('notes-editor'), page = activeNotesPage();
  if (!page) return;
  const storedCopy = editor.cloneNode(true);
  storedCopy.querySelectorAll('[data-notes-diagram-render="1"]').forEach(preview => preview.remove());
  page.content = safeHtml(storedCopy.innerHTML, true);
  page.format = 'html';
  page.updatedAt = new Date().toISOString();
  const textCopy = storedCopy.cloneNode(true);
  textCopy.querySelectorAll('[data-notes-canvas-ui="1"]').forEach(control => control.remove());
  activeDoc().text = textCopy.innerText || textCopy.textContent || '';
  persist();
}
function handleNotesPaste(event) {
  const clipboardData = event.clipboardData;
  if (!clipboardData) return;
  const clipboardHtml = clipboardData.getData('text/html');
  const plainText = clipboardData.getData('text/plain');
  if (!clipboardHtml && !plainText) return;

  // Never let untrusted clipboard HTML enter the editable DOM before sanitisation.
  event.preventDefault();
  const editor = $('notes-editor');
  if (!editor) return;
  focusNotesCanvasSelection(editor);

  if (clipboardHtml) {
    const safeHtmlContent = safeHtml(clipboardHtml);
    if (safeHtmlContent.trim()) {
      document.execCommand('insertHTML', false, safeHtmlContent);
    } else if (plainText) {
      document.execCommand('insertText', false, plainText);
    }
  } else {
    document.execCommand('insertText', false, plainText);
  }

  saveActiveNotesPage();
  rememberNotesSelection();
}
function rememberNotesSelection() {
  const editor = $('notes-editor'), selection = window.getSelection();
  if (!editor || !selection || !selection.rangeCount) return false;
  const range = selection.getRangeAt(0);
  if (!editor.contains(range.commonAncestorContainer)) return false;
  state.notesCanvasCaretRange = range.cloneRange();
  if (range.collapsed) {
    state.notesSelectionRange = null;
    return false;
  }
  state.notesSelectionRange = range.cloneRange();
  return true;
}
function restoreNotesSelection() {
  const editor = $('notes-editor'), range = state.notesSelectionRange;
  if (!editor || !range || !editor.contains(range.commonAncestorContainer)) return false;
  const selection = window.getSelection();
  if (!selection) return false;
  focusNotesCanvasSelection(editor);
  selection.removeAllRanges();
  selection.addRange(range);
  return !selection.isCollapsed;
}
function preserveNotesSelectionOnControl(control) {
  ['pointerdown', 'mousedown', 'touchstart'].forEach(type => control.addEventListener(type, rememberNotesSelection, { passive: true }));
}
// Like Word: a font, size or colour chosen with nothing selected is used for the next text typed at the cursor.
let notesFormatAtCursor = null;

/** One spot can be named two ways, such as after a word or at the end of it; use the text's own name for it. */
function notesCursorSpot(node, offset) {
  if (node.nodeType === Node.ELEMENT_NODE) {
    // Look inside spans, bold and other inline pieces for the text right beside the cursor.
    const inline = item => item?.nodeType === Node.ELEMENT_NODE && item.matches('span, font, b, strong, i, em, u, s, a, sub, sup')
      && item.getAttribute('contenteditable') !== 'false';
    let before = node.childNodes[offset - 1];
    while (inline(before)) before = before.lastChild;
    if (before?.nodeType === Node.TEXT_NODE) return [before, before.length];
    let after = node.childNodes[offset];
    while (inline(after)) after = after.firstChild;
    if (after?.nodeType === Node.TEXT_NODE) return [after, 0];
  }
  return [node, offset];
}

/** The formatting waiting at the cursor, while the cursor has not moved away from where it was chosen. */
function notesFormatAtCursorHere() {
  const waiting = notesFormatAtCursor;
  const selection = window.getSelection();
  if (!waiting || !selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  if (!range.collapsed || !waiting.node.isConnected) return null;
  const [node, offset] = notesCursorSpot(range.startContainer, range.startOffset);
  return node === waiting.node && offset === waiting.offset ? waiting : null;
}

// Moving the cursor anywhere else in the note, even back again, leaves nothing waiting, as in Word.
document.addEventListener('selectionchange', () => {
  if (!notesFormatAtCursor) return;
  const anchor = window.getSelection()?.anchorNode;
  if (anchor && $('notes-editor')?.contains(anchor) && !notesFormatAtCursorHere()) notesFormatAtCursor = null;
});

const NOTES_CURSOR_STYLES = ['font-family', 'font-size', 'color', 'background-color'];

/** The text styles the cursor already sits in, nearest first, so typed text keeps them. */
function notesFormattingAround(node) {
  const editor = $('notes-editor');
  const styles = {};
  for (let at = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node; at && at !== editor; at = at.parentElement) {
    if (at.matches('p, div, h1, h2, h3, h4, h5, h6, li, td, th, blockquote')) break;
    if (at.tagName !== 'SPAN') continue;
    for (const name of NOTES_CURSOR_STYLES) {
      const value = at.style.getPropertyValue(name);
      if (value && !(name in styles)) styles[name] = value;
    }
  }
  return styles;
}

/** The style a text command gives, checked as a saved note keeps it, or nothing for one Notes does not keep. */
function notesCursorStyle(command, value) {
  if (command === 'fontName') {
    const name = safeNotesFontFamily(value);
    return name && ['font-family', `"${name}"`];
  }
  if (command === 'fontSize') {
    const size = safeNotesFontSize(value);
    return size && ['font-size', size];
  }
  if (command === 'foreColor' || command === 'hiliteColor') {
    const colour = safeNotesInlineColour(value);
    return colour && [command === 'foreColor' ? 'color' : 'background-color', colour];
  }
  return null;
}

/** With nothing selected, keep the choice for what is typed next at the cursor. True when it is kept. */
function waitNotesFormatAtCursor(command, value) {
  const editor = $('notes-editor');
  const selection = window.getSelection();
  const current = selection?.rangeCount ? selection.getRangeAt(0) : null;
  // The cursor in the note, or where it was when a box on the ribbon was pressed.
  const range = [current, state.notesCanvasCaretRange].find(item => item?.collapsed && item.startContainer.isConnected && editor.contains(item.startContainer));
  const style = notesCursorStyle(command, value);
  if (!style || !range) return false;
  const [node, offset] = notesCursorSpot(range.startContainer, range.startOffset);
  const waiting = notesFormatAtCursorHere() || { styles: notesFormattingAround(node), node, offset };
  notesFormatAtCursor = { ...waiting, styles: { ...waiting.styles, [style[0]]: style[1] } };
  // Back to the note with the cursor where it was, as Word does, once the font box has finished closing.
  setTimeout(() => {
    const kept = notesFormatAtCursor;
    if (!kept?.node.isConnected) return;
    const active = document.activeElement;
    const typingElsewhere = active && !active.closest('.bd-font-menu, #notes-editor')
      && (active.isContentEditable || active.matches('textarea, select, input:not([type=color]):not([type=button]):not([type=checkbox]):not([type=radio])'));
    if (typingElsewhere || document.querySelector('dialog[open]')) return;
    const element = kept.node.nodeType === Node.TEXT_NODE ? kept.node.parentElement : kept.node;
    (element.closest('.notes-canvas-block') || $('notes-editor')).focus();
    const spot = document.createRange();
    spot.setStart(kept.node, kept.offset);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(spot);
    // The font and size boxes show the choice straight away.
    document.dispatchEvent(new Event('selectionchange'));
  });
  return true;
}

/** Typed text at a cursor with waiting formatting goes in already formatted. */
function typeNotesTextWithFormat(event) {
  if (event.inputType !== 'insertText' || !event.data || event.isComposing) return;
  const waiting = notesFormatAtCursorHere();
  // Typing that replaces words, such as some autocorrect, goes the ordinary way.
  if (!waiting || event.getTargetRanges().some(range => !range.collapsed)) return;
  notesFormatAtCursor = null;
  event.preventDefault();
  document.execCommand('insertHTML', false, notesFormattedHtml(waiting, event.data));
}

/** The text wrapped in the waiting formatting, plus bold, italic and underline where they are on. */
function notesFormattedHtml(waiting, typed) {
  const tags = ['bold', 'italic', 'underline'].filter(name => document.queryCommandState(name)).map(name => name[0]);
  // One style per span; the browser's own insert keeps it on the Undo list.
  const styled = Object.entries(waiting.styles).reduce(
    (inner, [property, style]) => `<span style="${escapeHtml(`${property}: ${style}`)}">${inner}</span>`,
    // A space at either end would be dropped by the insert, so it goes in as the browser types one at a line end.
    escapeHtml(typed.replace(/^ | $/g, '\u00a0'))
  );
  return tags.reduce((inner, tag) => `<${tag}>${inner}</${tag}>`, styled);
}

// Words from an input method (as used for Chinese, Japanese and Korean) arrive as one composition.
// Once it is committed, the composed words take the waiting formatting too.
let notesImeFormat = null;

function startNotesComposition() {
  notesImeFormat = notesFormatAtCursorHere();
}

function finishNotesComposition(event) {
  const waiting = notesImeFormat;
  notesImeFormat = null;
  if (!waiting || !event.data) return;
  const selection = window.getSelection();
  if (!selection?.rangeCount || !selection.getRangeAt(0).collapsed) return;
  const { startContainer: words, startOffset: end } = selection.getRangeAt(0);
  const start = end - event.data.length;
  // Only the composed words, found right before the cursor; anything else is left as it is.
  if (words.nodeType !== Node.TEXT_NODE || start < 0 || words.data.slice(start, end) !== event.data) return;
  const range = document.createRange();
  range.setStart(words, start);
  range.setEnd(words, end);
  selection.removeAllRanges();
  selection.addRange(range);
  document.execCommand('insertHTML', false, notesFormattedHtml(waiting, event.data));
}

function applyNotesTextStyle(command, value) {
  if (!restoreNotesSelection()) {
    if (waitNotesFormatAtCursor(command, value)) return true;
    setStatus(t('notes.formatSelectionRequired'));
    return false;
  }
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed) {
    setStatus(t('notes.formatSelectionRequired'));
    return false;
  }
  const sizeInPoints = command === 'fontSize' && safeNotesFontSize(value);
  const cssMode = command !== 'fontSize';
  if (cssMode) document.execCommand('styleWithCSS', false, true);
  let applied = false;
  try {
    applied = document.execCommand(command, false, sizeInPoints ? '7' : value);
    if (applied && sizeInPoints) {
      // The browser only knows seven sizes, so mark the text with one and then give it the real size.
      const marked = [...$('notes-editor').querySelectorAll('font[size="7"]')];
      const spans = marked.map(font => {
        const span = document.createElement('span');
        span.style.fontSize = sizeInPoints;
        span.append(...font.childNodes);
        // A size chosen earlier inside this text would otherwise win.
        span.querySelectorAll('[style]').forEach(inner => inner.style.removeProperty('font-size'));
        font.replaceWith(span);
        return span;
      });
      if (spans.length) {
        const range = document.createRange();
        range.setStart(spans[0], 0);
        range.setEnd(spans.at(-1), spans.at(-1).childNodes.length);
        selection.removeAllRanges();
        selection.addRange(range);
      }
    }
    if (!applied && command === 'hiliteColor') applied = document.execCommand('backColor', false, value);
  } finally {
    if (cssMode) document.execCommand('styleWithCSS', false, false);
  }
  if (!applied) {
    setStatus(t('notes.formatSelectionRequired'));
    return false;
  }
  saveActiveNotesPage();
  rememberNotesSelection();
  return true;
}
function addNotesTextStyleControls(container) {
  const sizeField = document.createElement('label');
  sizeField.className = 'notes-format-control';
  sizeField.textContent = t('notes.fontSize');
  const sizeSelect = document.createElement('select');
  sizeSelect.id = 'notes-font-size';
  sizeSelect.setAttribute('aria-label', t('notes.fontSize'));
  [['10','10 px'],['12','12 px'],['14','14 px'],['18','18 px'],['24','24 px'],['36','36 px'],['48','48 px']].forEach(([value,label]) => {
    const option = document.createElement('option');
    option.value = value; option.textContent = label; sizeSelect.append(option);
  });
  sizeSelect.value = state.notesFontSize;
  preserveNotesSelectionOnControl(sizeSelect);
  sizeSelect.addEventListener('change', () => {
    const sizeMap = { '10':'1', '12':'2', '14':'3', '18':'4', '24':'5', '36':'6', '48':'7' };
    state.notesFontSize = sizeSelect.value;
    applyNotesTextStyle('fontSize', sizeMap[sizeSelect.value]);
  });
  sizeField.append(sizeSelect);
  container.append(sizeField);

  const addColourField = (id, key, initial, command, stateKey) => {
    const field = document.createElement('label');
    field.className = 'notes-format-control notes-format-colour';
    field.textContent = t(key);
    const input = document.createElement('input');
    input.type = 'color'; input.id = id; input.value = state[stateKey];
    input.setAttribute('aria-label', t(key));
    preserveNotesSelectionOnControl(input);
    input.addEventListener('change', () => {
      const colour = String(input.value || '').toLowerCase();
      if (!/^#[0-9a-f]{6}$/.test(colour)) {
        input.value = state[stateKey];
        return;
      }
      state[stateKey] = colour;
      applyNotesTextStyle(command, colour);
    });
    field.append(input);
    container.append(field);
  };
  addColourField('notes-text-colour', 'notes.textColour', '#202338', 'foreColor', 'notesTextColour');
  addColourField('notes-highlight-colour', 'notes.highlightColour', '#fff2a8', 'hiliteColor', 'notesHighlightColour');
}
function formatNotesParagraph(command) {
  const editor = $('notes-editor');
  const selection = window.getSelection();
  const savedRange = state.notesSelectionRange;
  focusNotesCanvasSelection(editor);
  if (selection && savedRange && editor.contains(savedRange.commonAncestorContainer)) {
    selection.removeAllRanges();
    selection.addRange(savedRange);
  }
  const alignmentCommands = new Set(['justifyLeft', 'justifyCenter', 'justifyRight', 'justifyFull']);
  const useCss = alignmentCommands.has(command);
  if (useCss) document.execCommand('styleWithCSS', false, true);
  let applied = false;
  try {
    applied = document.execCommand(command, false, null);
  } finally {
    if (useCss) document.execCommand('styleWithCSS', false, false);
  }
  if (!applied) {
    setStatus('Could not apply that paragraph setting.');
    return false;
  }
  saveActiveNotesPage();
  rememberNotesSelection();
  return true;
}
function formatNote(command, value = null) {
  const editor = $('notes-editor');
  focusNotesCanvasSelection(editor);
  document.execCommand(command, false, value);
  saveActiveNotesPage();
}
async function insertNotesPageLink() {
  const workspace = getNotesWorkspace();
  const title = await askNotes('Enter the exact title of the page you want to link to.');
  if (title === null || !title.trim()) return;
  const matches = [];
  workspace.notebooks.forEach(notebook => {
    (notebook.sections || []).forEach(section => {
      (section.pages || []).forEach(page => {
        if (page.title.toLocaleLowerCase() === title.trim().toLocaleLowerCase()) matches.push({ notebook, section, page });
      });
    });
  });
  if (!matches.length) { setStatus('No page with that title was found.'); return; }
  if (matches.length > 1) { setStatus('More than one page has that title. Give the pages different titles and try again.'); return; }
  const target = matches[0];
  const editor = $('notes-editor'); focusNotesCanvasSelection(editor);
  document.execCommand('insertHTML', false, `<a href="brightdesk-notes:${target.page.id}">${escapeHtml(target.page.title)}</a>`);
  saveActiveNotesPage();
}
function openNotesInternalPage(pageId) {
  const workspace = getNotesWorkspace();
  for (const notebook of workspace.notebooks) {
    for (const section of notebook.sections || []) {
      const page = (section.pages || []).find(item => item.id === pageId);
      if (!page) continue;
      workspace.activeNotebookId = notebook.id;
      workspace.activeSectionId = section.id;
      workspace.activePageId = page.id;
      state.notesSectionGroupId = section.groupId || null;
      persist(); renderNotesWorkspace(); return true;
    }
  }
  setStatus('This linked page no longer exists.');
  return false;
}
async function insertNotesLink() {
  const raw = await askNotes('Enter a web address or email link (for example, https://example.com)');
  if (raw === null) return;
  try {
    const url = new URL(raw.trim());
    if (!['https:', 'http:', 'mailto:'].includes(url.protocol) || url.username || url.password || url.href.length > 2048) {
      throw new Error('Only safe web addresses and email links can be added.');
    }
    const displayText = await askNotes('Text to display for this link', url.href);
    if (displayText === null) return;
    const editor = $('notes-editor'); focusNotesCanvasSelection(editor);
    document.execCommand('insertHTML', false, `<a href="${escapeHtml(url.href)}">${escapeHtml(displayText)}</a>`);
    saveActiveNotesPage();
  } catch (error) { alert(error.message || 'Enter a valid web address or email link.'); }
}
function insertNoteText(value) {
  const editor = $('notes-editor');
  focusNotesCanvasSelection(editor);
  if (value.includes('---')) document.execCommand('insertHorizontalRule');
  else if (value.includes('☐')) document.execCommand('insertHTML', false, '<p>☐&nbsp;</p>');
  else document.execCommand('insertText', false, value);
  saveActiveNotesPage();
}
function addSlideWithContent(title, body) { activeDoc().slides.push({ title, body }); activeDoc().current = activeDoc().slides.length - 1; renderSlides(); renderToolbar(); persist(); }
function setSlideTheme(theme) { state.slideTheme = theme; renderSlides(); setStatus(`${theme[0].toUpperCase()}${theme.slice(1)} theme selected`); }
function setCell(row,col,value) { while (activeDoc().cells.length <= row) activeDoc().cells.push([]); while (activeDoc().cells[row].length <= col) activeDoc().cells[row].push(''); activeDoc().cells[row][col]=value; persist(); }
function refreshSheetValues() {
  sheetWrap.querySelectorAll('input.grid-cell').forEach(input => {
    if (document.activeElement === input) return;
    const row = Number(input.dataset.row), col = Number(input.dataset.col);
    input.value = String(cellNumeric(row, col));
  });
  const formula = $('formula-input');
  if (formula && document.activeElement !== formula) formula.value = cellRaw(state.selectedCell.row, state.selectedCell.col);
}
function renderSheet() {
  const rows = activeDoc().cells || (activeDoc().cells = clone(defaults.sheets.cells));
  const maxCols = Math.max(12, ...rows.map(r=>r.length));
  const table = document.createElement('table'); table.className='sheet';
  const thead = document.createElement('thead'), head = document.createElement('tr'); const corner=document.createElement('th'); corner.textContent=''; head.append(corner);
  for(let c=0;c<maxCols;c++){const th=document.createElement('th');th.textContent=letter(c);head.append(th);} thead.append(head); table.append(thead);
  const tbody=document.createElement('tbody');
  rows.forEach((row,r)=>{const tr=document.createElement('tr'),th=document.createElement('th');th.textContent=String(r+1);tr.append(th);
    for(let c=0;c<maxCols;c++){const td=document.createElement('td'),input=document.createElement('input');input.className='grid-cell';input.value=String(cellNumeric(r,c));input.dataset.row=r;input.dataset.col=c;input.setAttribute('aria-label',`${letter(c)}${r+1}`);input.lang=state.proofingLanguage;
      input.addEventListener('focus',()=>{state.selectedCell={row:r,col:c};renderToolbar();});
      input.addEventListener('change',()=>{setCell(r,c,input.value);refreshSheetValues();});
      input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();setCell(r,c,input.value);const next=sheetWrap.querySelector(`input[data-row="${r+1}"][data-col="${c}"]`);next?.focus();refreshSheetValues();}});td.append(input);tr.append(td);}
    tbody.append(tr);
  }); table.append(tbody); sheetWrap.innerHTML=''; sheetWrap.append(table);
}
function renderSlides() {
  const doc=activeDoc(); if(!Array.isArray(doc.slides)||!doc.slides.length)doc.slides=[{title:t('common.newSlide'),body:''}];
  doc.current=Math.min(Math.max(0,doc.current||0),doc.slides.length-1); const slide=doc.slides[doc.current];
  slideWrap.innerHTML='';
  const stage=document.createElement('div');stage.className=`slide-stage theme-${state.slideTheme}`;
  const title=document.createElement('textarea');title.className='slide-title';title.value=slide.title||'';title.setAttribute('aria-label','Slide title');title.lang=state.proofingLanguage;
  const body=document.createElement('textarea');body.className='slide-body';body.value=slide.body||'';body.setAttribute('aria-label','Slide text');body.lang=state.proofingLanguage;
  title.addEventListener('input',()=>{slide.title=title.value;persist();});body.addEventListener('input',()=>{slide.body=body.value;persist();});
  stage.append(title,body);
  const controls=document.createElement('div');controls.className='slide-controls';
  const prev=document.createElement('button');prev.textContent='← Previous';prev.disabled=doc.current===0;prev.onclick=()=>{doc.current--;renderSlides();renderToolbar();};
  const count=document.createElement('span');count.textContent=`Slide ${doc.current+1} of ${doc.slides.length}`;
  const next=document.createElement('button');next.textContent='Next →';next.disabled=doc.current===doc.slides.length-1;next.onclick=()=>{doc.current++;renderSlides();renderToolbar();};
  controls.append(prev,count,next);slideWrap.append(stage,controls);
}
function addSlide(){activeDoc().slides.push({title:`Slide ${activeDoc().slides.length+1}`,body:''});activeDoc().current=activeDoc().slides.length-1;renderSlides();renderToolbar();persist();}
function duplicateSlide(){const d=activeDoc(),copy=clone(d.slides[d.current]);d.slides.splice(d.current+1,0,copy);d.current++;renderSlides();renderToolbar();persist();}
function deleteSlide(){const d=activeDoc();if(d.slides.length===1){alert('A presentation needs at least one slide.');return;}d.slides.splice(d.current,1);d.current=Math.max(0,d.current-1);renderSlides();renderToolbar();persist();}
function presentSlides() {
  const d = activeDoc();
  let i = d.current;
  const overlay = document.createElement('div');
  overlay.className = 'presentation-overlay bd-motion-overlay';
  overlay.dataset.state = 'closed';

  const slide = document.createElement('div');
  slide.className = 'presentation-slide';
  const title = document.createElement('h1');
  const body = document.createElement('p');
  const footer = document.createElement('div');
  footer.className = 'presentation-footer';
  footer.textContent = 'Click or press an arrow key to move · Esc to exit';
  slide.append(title, body, footer);
  overlay.append(slide);
  document.body.append(overlay);

  const draw = () => {
    title.textContent = d.slides[i].title;
    body.textContent = d.slides[i].body;
  };

  let closing = false;
  const close = () => {
    if (closing) return;
    closing = true;
    overlay.dataset.state = 'closed';
    document.removeEventListener('keydown', key);

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      overlay.remove();
      return;
    }

    const finish = event => {
      if (event.target !== overlay || event.propertyName !== 'opacity') return;
      overlay.removeEventListener('transitionend', finish);
      overlay.remove();
    };
    overlay.addEventListener('transitionend', finish);
    window.setTimeout(() => {
      overlay.removeEventListener('transitionend', finish);
      overlay.remove();
    }, 240);
  };

  const key = event => {
    if (event.key === 'Escape') {
      close();
    } else if (event.key === 'ArrowRight') {
      i = Math.min(d.slides.length - 1, i + 1);
      draw();
    } else if (event.key === 'ArrowLeft') {
      i = Math.max(0, i - 1);
      draw();
    }
  };

  requestAnimationFrame(() => {
    if (!closing && overlay.isConnected) overlay.dataset.state = 'open';
  });
  overlay.addEventListener('click', () => {
    if (closing || overlay.dataset.state !== 'open') return;
    i = Math.min(d.slides.length - 1, i + 1);
    draw();
  });
  document.addEventListener('keydown', key);
  draw();
}
function todoTasks() { return Array.isArray(activeDoc().tasks) ? activeDoc().tasks : (activeDoc().tasks = []); }
function saveTodoTasks() { persist(); $('todo-status').textContent = 'Saved on this device'; }
function replaceTodoTask(id, patch) {
  const tasks = todoTasks();
  const index = tasks.findIndex(task => task.id === id);
  if (index < 0) return;
  tasks[index] = window.BrightdeskTodoService.updateTask(tasks[index], patch);
  saveTodoTasks(); renderTodoWorkspace();
}
function renderTodoWorkspace() {
  const view = state.todoView || 'my-day';
  const titles = { 'my-day': 'My Day', important: 'Important', planned: 'Planned', tasks: 'Tasks', completed: 'Completed' };
  const descriptions = { 'my-day': 'Focus on what you want to get done today.', important: 'Keep your most important tasks close.', planned: 'See tasks that have a due date.', tasks: 'Everything you still need to do.', completed: 'Look back at what you have finished.' };
  $('todo-view-title').textContent = titles[view] || 'Tasks';
  $('todo-view-description').textContent = descriptions[view] || descriptions.tasks;
  $('todo-search').value = state.todoQuery || '';
  document.querySelectorAll('[data-todo-view]').forEach(button => button.classList.toggle('active', button.dataset.todoView === view));
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const tasks = window.BrightdeskTodoService.filterTasks(todoTasks(), { view, query: state.todoQuery, today });
  $('todo-task-count').textContent = `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}`;
  const list = $('todo-task-list'); list.innerHTML = '';
  if (!tasks.length) {
    const empty = document.createElement('div'); empty.className = 'todo-empty';
    const heading = document.createElement('b'); heading.textContent = state.todoQuery ? 'No matching tasks' : (view === 'completed' ? 'Nothing completed yet' : 'All clear for now');
    const message = document.createElement('p'); message.textContent = state.todoQuery ? 'Try another search.' : (view === 'my-day' ? 'Add a task above to start your day.' : 'Tasks that match this view will appear here.');
    empty.append(heading, message); list.append(empty); return;
  }
  tasks.forEach(task => {
    const card = document.createElement('article'); card.className = 'todo-task-card'; card.setAttribute('role','listitem');
    const main = document.createElement('div'); main.className = 'todo-task-main';
    const check = document.createElement('input'); check.type = 'checkbox'; check.checked = task.completed; check.className = 'todo-complete'; check.setAttribute('aria-label', task.completed ? `Restore ${task.title}` : `Complete ${task.title}`);
    check.addEventListener('change', () => { const tasksNow = todoTasks(); const i = tasksNow.findIndex(item => item.id === task.id); if (i >= 0) { tasksNow[i] = window.BrightdeskTodoService.setCompleted(tasksNow[i], check.checked); saveTodoTasks(); renderTodoWorkspace(); } });
    const textWrap = document.createElement('div'); textWrap.className = 'todo-task-text';
    const title = document.createElement('b'); title.className = task.completed ? 'completed' : ''; title.textContent = task.title;
    textWrap.append(title);
    if (task.notes) { const notes = document.createElement('p'); notes.textContent = task.notes; textWrap.append(notes); }
    const meta = document.createElement('div'); meta.className = 'todo-task-meta';
    if (task.dueDate) { const due = document.createElement('span'); due.textContent = `Due ${new Date(`${task.dueDate}T12:00:00`).toLocaleDateString()}`; if (!task.completed && task.dueDate < today) due.classList.add('overdue'); meta.append(due); }
    if (task.priority !== 'normal') { const priority = document.createElement('span'); priority.className = `todo-priority ${task.priority}`; priority.textContent = `${task.priority[0].toUpperCase()}${task.priority.slice(1)} priority`; meta.append(priority); }
    if (task.myDay) { const day = document.createElement('span'); day.textContent = 'My Day'; meta.append(day); }
    if (meta.childNodes.length) textWrap.append(meta);
    main.append(check, textWrap); card.append(main);
    const actions = document.createElement('div'); actions.className = 'todo-task-actions';
    const important = document.createElement('button'); important.type = 'button'; important.className = task.important ? 'todo-icon-button selected' : 'todo-icon-button'; important.textContent = task.important ? '★' : '☆'; important.title = task.important ? 'Remove from Important' : 'Mark as Important'; important.setAttribute('aria-label', important.title); important.addEventListener('click', () => replaceTodoTask(task.id, { important: !task.important })); actions.append(important);
    const myDay = document.createElement('button'); myDay.type = 'button'; myDay.className = 'todo-icon-button'; myDay.textContent = task.myDay ? '−' : '+'; myDay.title = task.myDay ? 'Remove from My Day' : 'Add to My Day'; myDay.setAttribute('aria-label', myDay.title); myDay.addEventListener('click', () => replaceTodoTask(task.id, { myDay: !task.myDay })); actions.append(myDay);
    const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'todo-text-button'; edit.textContent = 'Edit'; edit.addEventListener('click', () => { const form = card.querySelector('.todo-edit-form'); if (form) { form.hidden = !form.hidden; return; } const editForm = document.createElement('form'); editForm.className = 'todo-edit-form';
      const titleInput = document.createElement('input'); titleInput.type = 'text'; titleInput.maxLength = 240; titleInput.required = true; titleInput.value = task.title; titleInput.setAttribute('aria-label','Task title');
      const notesInput = document.createElement('textarea'); notesInput.value = task.notes || ''; notesInput.placeholder = 'Add notes'; notesInput.setAttribute('aria-label','Task notes');
      const dueInput = document.createElement('input'); dueInput.type = 'date'; dueInput.value = task.dueDate || ''; dueInput.setAttribute('aria-label','Due date');
      const priorityInput = document.createElement('select'); priorityInput.setAttribute('aria-label','Priority'); [['low','Low'],['normal','Normal'],['high','High']].forEach(([value,label]) => { const option = document.createElement('option'); option.value=value; option.textContent=label; priorityInput.append(option); }); priorityInput.value=task.priority;
      const save = document.createElement('button'); save.type='submit'; save.className='primary small-action'; save.textContent='Save'; const cancel = document.createElement('button'); cancel.type='button'; cancel.className='secondary small-action'; cancel.textContent='Cancel'; cancel.addEventListener('click',()=>editForm.remove());
      editForm.append(titleInput,notesInput,dueInput,priorityInput,save,cancel); editForm.addEventListener('submit',event=>{event.preventDefault();try{replaceTodoTask(task.id,{title:titleInput.value,notes:notesInput.value,dueDate:dueInput.value,priority:priorityInput.value});}catch(error){$('todo-status').textContent=error.message;}}); card.append(editForm); titleInput.focus(); }); actions.append(edit);
    const remove = document.createElement('button'); remove.type='button'; remove.className='todo-text-button danger'; remove.textContent='Delete'; remove.addEventListener('click',()=>{if(!window.confirm(`Delete “${task.title}”?`))return; activeDoc().tasks=window.BrightdeskTodoService.deleteTask(todoTasks(),task.id); saveTodoTasks(); renderTodoWorkspace();}); actions.append(remove);
    card.append(actions); list.append(card);
  });
}
function createTodoTask(event) {
  event.preventDefault();
  try {
    const input = $('todo-new-title');
    const task = window.BrightdeskTodoService.createTask({ title: input.value, myDay: state.todoView === 'my-day' });
    todoTasks().push(task); saveTodoTasks(); input.value = ''; renderTodoWorkspace(); input.focus();
  } catch (error) { $('todo-status').textContent = error.message; }
}

let selectedListId = null;
let listQuery = '';
let listStatusFilter = '';
function allLists() { const doc = activeDoc(); if (!Array.isArray(doc.lists)) doc.lists = []; return doc.lists; }
function currentList() { return allLists().find(list => list.id === selectedListId) || null; }
function saveLists() { persist(); const status = $('lists-status'); if (status) status.textContent = 'Saved on this device'; }
function renderListsWorkspace() {
  const lists = allLists();
  if (!selectedListId || !lists.some(list => list.id === selectedListId)) selectedListId = lists[0]?.id || null;
  const sidebar = $('lists-sidebar-items'); sidebar.innerHTML = '';
  lists.forEach(list => {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'lists-side-item' + (list.id === selectedListId ? ' active' : '');
    button.textContent = list.title; button.addEventListener('click', () => { selectedListId = list.id; renderListsWorkspace(); }); sidebar.append(button);
  });
  const list = currentList();
  $('lists-empty').hidden = Boolean(list);
  $('lists-detail').hidden = !list;
  if (!list) { $('lists-title').textContent = 'Your lists'; $('lists-record-count').textContent = '0 records'; return; }
  $('lists-title').textContent = list.title;
  $('lists-description').textContent = list.description || 'Keep your records organised in one place.';
  const filtered = window.BrightdeskListsService.filterItems(list, { query: listQuery, status: listStatusFilter });
  $('lists-record-count').textContent = `${filtered.length} of ${list.items.length} records`;
  const table = $('lists-table'); table.innerHTML = '';
  const head = document.createElement('thead'), headRow = document.createElement('tr');
  list.columns.forEach(column => { const th = document.createElement('th'); th.textContent = column.name; headRow.append(th); });
  const actionsHead = document.createElement('th'); actionsHead.textContent = 'Actions'; headRow.append(actionsHead); head.append(headRow); table.append(head);
  const body = document.createElement('tbody');
  filtered.forEach(item => {
    const tr = document.createElement('tr');
    list.columns.forEach(column => { const td = document.createElement('td'); td.textContent = item.values[column.id] || '—'; tr.append(td); });
    const actions = document.createElement('td');
    const edit = document.createElement('button'); edit.type='button'; edit.className='lists-row-action'; edit.textContent='Edit'; edit.addEventListener('click',()=>openListRecordForm(item)); actions.append(edit);
    const remove = document.createElement('button'); remove.type='button'; remove.className='lists-row-action danger'; remove.textContent='Delete'; remove.addEventListener('click',()=>{if(!confirm('Delete this record?'))return;const next=window.BrightdeskListsService.deleteItem(list,item.id);replaceCurrentList(next);}); actions.append(remove);
    tr.append(actions); body.append(tr);
  });
  if (!filtered.length) { const tr=document.createElement('tr'),td=document.createElement('td'); td.colSpan=list.columns.length+1; td.className='lists-no-records'; td.textContent=listQuery||listStatusFilter?'No records match these filters.':'No records yet. Add your first record above.'; tr.append(td); body.append(tr); }
  table.append(body);
  const columnSelect=$('lists-sort-column'); columnSelect.innerHTML='';
  list.columns.forEach(column=>{const option=document.createElement('option');option.value=column.id;option.textContent=column.name;columnSelect.append(option);});
}
function replaceCurrentList(next) { const lists=allLists(),i=lists.findIndex(item=>item.id===next.id); if(i>=0)lists[i]=next; saveLists(); renderListsWorkspace(); }
function createBrightdeskList(event) {
  event.preventDefault();
  try { const title=$('lists-new-name').value; const description=$('lists-new-description').value; const list=window.BrightdeskListsService.createList({title,description}); allLists().push(list); selectedListId=list.id; $('lists-new-list-form').reset(); saveLists(); renderListsWorkspace(); }
  catch(error) { $('lists-status').textContent=error.message; }
}
function openListRecordForm(item=null) {
  const list=currentList(); if(!list)return;
  const form=$('lists-record-form'); form.innerHTML='';
  list.columns.forEach(column=>{
    const label=document.createElement('label'); label.className='lists-field'; label.textContent=column.name;
    let input;
    if(column.type==='choice'){input=document.createElement('select');(column.options||[]).forEach(value=>{const option=document.createElement('option');option.value=value;option.textContent=value;input.append(option);});}
    else {input=document.createElement('input');input.type=column.type==='date'?'date':'text';}
    input.name=column.id; input.value=item?.values?.[column.id]||''; if(column.required)input.required=true; label.append(input); form.append(label);
  });
  const save=document.createElement('button');save.type='submit';save.className='primary';save.textContent=item?'Save changes':'Add record';form.append(save);
  const cancel=document.createElement('button');cancel.type='button';cancel.className='secondary';cancel.textContent='Cancel';cancel.addEventListener('click',()=>{form.hidden=true;});form.append(cancel);
  form.dataset.itemId=item?.id||'';form.hidden=false;
}
function saveListRecord(event) {
  event.preventDefault();const list=currentList();if(!list)return;
  try { const values={};list.columns.forEach(column=>{values[column.id]=$('lists-record-form').elements.namedItem(column.id)?.value||'';});
    const itemId=$('lists-record-form').dataset.itemId;
    const next=itemId?window.BrightdeskListsService.updateItem(list,itemId,{values}):window.BrightdeskListsService.addItem(list,{values});
    $('lists-record-form').hidden=true;replaceCurrentList(next);
  } catch(error) {$('lists-status').textContent=error.message;}
}
function addBrightdeskListColumn(event) {
  event.preventDefault();const list=currentList();if(!list)return;
  try { const name=$('lists-column-name').value;const type=$('lists-column-type').value;const options=$('lists-column-options').value.split(',').map(v=>v.trim()).filter(Boolean);
    const next=window.BrightdeskListsService.addColumn(list,{name,type,options});$('lists-column-form').reset();replaceCurrentList(next);
  } catch(error) {$('lists-status').textContent=error.message;}
}
function renameCurrentList() { const list=currentList();if(!list)return;const title=prompt('List name',list.title);if(title===null)return;try{replaceCurrentList(window.BrightdeskListsService.renameList(list,title));}catch(error){$('lists-status').textContent=error.message;} }
function deleteCurrentList() { const list=currentList();if(!list||!confirm(`Delete the list “${list.title}” and all its records?`))return;const lists=allLists();activeDoc().lists=lists.filter(item=>item.id!==list.id);selectedListId=null;saveLists();renderListsWorkspace(); }

function renderGenericWorkspace() {
  const doc = activeDoc();
  editor.hidden = false; sheetWrap.hidden = true; slideWrap.hidden = true; notesWrap.hidden = true;
  editor.contentEditable = 'true';
  editor.innerHTML = safeHtml(doc.html || `<h2>${escapeHtml(genericConfigs[state.app]?.heading || state.app)}</h2><p>${escapeHtml(genericConfigs[state.app]?.desc || 'Work locally in Brightdesk.')}</p><p></p>`);
  editor.oninput = () => { doc.html = editor.innerHTML; persist(); };
}

function renderAppManager() {
  const grid = $('app-manager-grid'); grid.innerHTML = '';
  $('manager-title').textContent = state.setupComplete ? t('manager.manageTitle') : t('manager.chooseTitle');
  $('manager-description').textContent = state.setupComplete
    ? t('manager.manageDesc')
    : t('manager.chooseDesc');
  $('manager-note').textContent = t('manager.note');
  $('finish-app-setup').textContent = state.setupComplete ? t('manager.done') : t('manager.installSelected');
  catalog.forEach(item => {
    const canInstall = item.availability === 'available';
    const selected = state.firstRunSelection.has(item.id);
    const isInstalled = installedApp(item.id);
    const card = document.createElement('article'); card.className = 'app-card';
    const preview = document.createElement('img'); preview.className = 'app-preview'; preview.src = `assets/apps/${item.id}.svg`; preview.alt = `${item.name} example screen`;
    const header = document.createElement('div'); header.className = 'app-card-header';
    let icon;
    if (item.id === 'notes') {
      icon = document.createElement('img');
      icon.className = 'app-icon-image app-card-app-icon';
      icon.src = 'branding/icons/notes.svg';
      icon.alt = `${item.name} icon`;
      icon.width = 48; icon.height = 48;
    } else {
      icon = document.createElement('span');
      icon.className = `app-icon ${item.className}`;
      icon.textContent = item.icon;
    }
    const heading = document.createElement('div'); heading.className = 'app-card-heading';
    const name = document.createElement('b'); name.textContent = item.name;
    const subtitle = document.createElement('small'); subtitle.textContent = item.subtitle;
    heading.append(name, subtitle); header.append(icon, heading);
    const description = document.createElement('p'); description.textContent = item.description;
    const footer = document.createElement('div'); footer.className = 'app-card-footer';
    const version = document.createElement('span'); version.className = 'module-version'; version.textContent = `Module ${item.moduleVersion}`;
    footer.append(version);
    if (!canInstall) {
      const comingSoon = document.createElement('span'); comingSoon.className = 'app-state'; comingSoon.textContent = 'In development'; footer.append(comingSoon);
    } else if (!state.setupComplete) {
      const label = document.createElement('label'); label.className = 'app-select-label';
      const check = document.createElement('input'); check.type = 'checkbox'; check.checked = selected; check.addEventListener('change', () => {
        if (check.checked) state.firstRunSelection.add(item.id); else state.firstRunSelection.delete(item.id);
        renderAppManager();
      });
      label.append(check, document.createTextNode(` ${t('manager.includeApp')}`)); footer.append(label);
    } else {
      const action = document.createElement('button'); action.className = isInstalled ? 'secondary small-action' : 'primary small-action';
      action.textContent = isInstalled ? t('manager.remove') : t('manager.install');
      action.addEventListener('click', () => toggleAppInstall(item.id)); footer.append(action);
      const stateTag = document.createElement('span'); stateTag.className = isInstalled ? 'app-state installed' : 'app-state'; stateTag.textContent = isInstalled ? t('manager.inWorkspace') : t('manager.notInstalled');
      footer.append(stateTag);
    }

    card.append(preview, header, description, footer); grid.append(card);
  });
}
function toggleAppInstall(id) {
  if (!installableCatalog.some(item => item.id === id) || launchAppId) return;
  if (installedApp(id)) {
    if (state.installedApps.length === 1) { alert('Keep at least one product in your Brightdesk workspace.'); return; }
    state.installedApps = state.installedApps.filter(appId => appId !== id);
    if (state.app === id) { state.app = state.installedApps[0]; state.ribbonTab = 'home'; }
  } else { state.installedApps.push(id); }
  saveAppSetup(); render();
}
function completeAppSetup() {
  const selected = [...state.firstRunSelection].filter(id => installableCatalog.some(item => item.id === id));
  if (!selected.length) { alert('Choose at least one product.'); return; }
  state.installedApps = selected; state.setupComplete = true; state.app = selected[0]; state.view = 'workspace';
  saveAppSetup(); render();
}

function installedPack(code) { return state.installedLanguagePacks.find(pack => pack.code === code) || null; }
function proofingPack() { return installedPack(state.proofingLanguage) || installedPack(state.displayLanguage) || installedPack('en-AU'); }
function updateDocumentLanguage() {
  const lang = state.proofingLanguage || state.displayLanguage || 'en-AU';
  editor.lang = lang; $('notes-editor').lang = lang;
  sheetWrap.querySelectorAll('input').forEach(input => { input.lang = lang; });
  slideWrap.querySelectorAll('textarea').forEach(input => { input.lang = lang; });
}
function syncAppNavigation() {
  const host = $('dynamic-app-nav'); if (!host) return;
  host.innerHTML = '';
  catalog.filter(item => !['pages','sheets','slides','notes'].includes(item.id) && installedApp(item.id)).forEach(item => {
    const button=document.createElement('button'); button.className='nav'; button.dataset.app=item.id;
    const icon=document.createElement('span'); icon.className=`app-icon ${item.className}`; icon.textContent=item.icon;
    const label=document.createElement('span'); const name=document.createElement('b'); name.textContent=item.name; const sub=document.createElement('small'); sub.textContent=item.subtitle;
    label.append(name,sub); button.append(icon,label);
    button.addEventListener('click',()=>setApp(item.id)); host.append(button);
  });
}

// The names somebody gave notebooks, section groups, sections, pages and tags.
function wordsInNotebooks() {
  const found = new Set();
  const walk = value => {
    if (Array.isArray(value)) return value.forEach(walk);
    if (!value || typeof value !== 'object') return;
    for (const [key, item] of Object.entries(value)) {
      if (typeof item === 'string' && /^(title|name|label|tag)$/.test(key)) found.add(item.trim());
      else if (typeof item === 'object') walk(item);
    }
  };
  walk(getNotesWorkspace().notebooks);
  return found;
}
function showDisplayLanguage() {
  window.BrightdeskI18n.setPacks(state.installedLanguagePacks, state.displayLanguage);
  const pack = installedPack(state.displayLanguage);
  const english = installedPack('en-AU')?.translations || {};
  // Labels such as Bold come from the language pack itself, so their English names are read from there.
  const names = Object.entries(pack?.translations || {}).filter(([key]) => /^(?:common|ribbon)\./.test(key) && english[key]);
  window.BrightdeskWindowWords.setWords(pack?.windowWords, Object.fromEntries(names.map(([key, shown]) => [shown, english[key]])), wordsInNotebooks);
}
// The language of this computer sets the menus, spelling, dictation and typing font the first time
// Notes opens. Only this computer's own settings are read, and nothing is sent anywhere. A setting the
// person changes themselves is remembered and never changed by this again.
const DICTATION_LANGUAGE_KEY = 'brightdesk-dictation-language';
const TYPING_FONT_KEY = 'brightdesk-typing-font';
const languageDetection = () => window.BrightdeskLanguageDetection;
function dictationLanguageCodes() {
  // The list of dictation languages is there only in a copy whose Dictate offers more than English.
  const listed = window['BrightdeskDictationLanguages']?.LANGUAGES;
  return Array.isArray(listed) && listed.length ? listed.map(language => language.code) : ['en'];
}
function spellingLanguageCodes() {
  // macOS checks spelling itself in the language of the text. Elsewhere only the dictionaries on this computer count.
  if (state.usesNativeMacSpellChecker) return state.languageCatalog.map(pack => pack.code);
  return state.installedDictionaries.map(item => item.locale);
}
async function readFontFamilies() {
  if (!window.brightdeskFonts) return [];
  try {
    // The font list on this computer. Reading it never uses the network.
    const { value } = await window.brightdeskFonts.call('getLibrary', {});
    return Array.isArray(value?.families) ? value.families : [];
  } catch { return []; }
}
function languageName(tag) {
  if (!tag) return '';
  // The language and its way of writing, without the place: "Welsh", not "Welsh (United Kingdom)".
  try { const locale = new Intl.Locale(tag); tag = locale.script ? `${locale.language}-${locale.script}` : locale.language; } catch { /* Keep the tag as it is. */ }
  try { return new Intl.DisplayNames([state.displayLanguage, 'en'], { type: 'language' }).of(tag) || tag; }
  catch { return state.languageCatalogue?.find(item => item.tag === tag)?.name || tag; }
}
function applyTypingFont() {
  const notesEditor = $('notes-editor'); if (!notesEditor) return;
  notesEditor.style.fontFamily = '';
  // Only a font that is already on this computer. A font that needs a download is never loaded by this.
  if (!state.typingFont || !state.fontFamilies.some(item => item.family === state.typingFont && item.status === 'ready')) return;
  const usual = getComputedStyle(notesEditor).fontFamily;
  notesEditor.style.fontFamily = `"${state.typingFont.replace(/["\\]/g, '')}", ${usual}`;
}
function changeTypingFont(family, byPerson = true) {
  const ready = !family || state.fontFamilies.some(item => item.family === family && item.status === 'ready');
  if (!ready) return;
  state.typingFont = family || '';
  if (state.typingFont) localStorage.setItem(TYPING_FONT_KEY, state.typingFont); else localStorage.removeItem(TYPING_FONT_KEY);
  if (byPerson) languageDetection().markChosen(localStorage, 'font');
  applyTypingFont();
  renderLanguageManager();
}
async function useSpellingLanguage(code) {
  const pack = languageDetection().matchTag([code], state.languageCatalog.map(item => item.code));
  if (pack) {
    if (!installedPack(pack)) await window.brightdesk.installLanguagePack(pack);
    await refreshLanguageData();
    await changeProofingLanguage(pack, false);
  }
  // The exact dictionary, such as British rather than American English, when it is on this computer.
  if (state.installedDictionaries.some(item => item.locale === code)) {
    state.selectedDictionary = code;
    localStorage.setItem('brightdesk-selected-dictionary', code);
  }
}
async function followComputerLanguage({ again = false } = {}) {
  if (launchAppId !== 'notes') return;
  const detection = languageDetection();
  if (again) { detection.followComputerAgain(localStorage); localStorage.removeItem(DICTATION_LANGUAGE_KEY); localStorage.removeItem(TYPING_FONT_KEY); state.typingFont = ''; }
  if (!detection.needsDetection(localStorage)) return;
  // Somebody who used Notes before this change already has the languages they want. Keep them.
  if (!firstLanguageChoice && !again) {
    for (const setting of detection.SETTINGS) detection.markChosen(localStorage, setting);
  }
  const chosen = detection.readChosen(localStorage);
  if (localStorage.getItem(DICTATION_LANGUAGE_KEY)) chosen.dictation = true;
  const computer = state.computerLanguages || { languages: [...(navigator.languages || [navigator.language])], region: '' };
  const result = detection.detectLanguageChoices({
    systemLanguages: computer.languages, region: computer.region, catalogue: state.languageCatalogue,
    menuLanguages: state.languageCatalog.map(pack => pack.code), spellingLanguages: spellingLanguageCodes(),
    dictationLanguages: dictationLanguageCodes(), fontFamilies: state.fontFamilies
  });
  state.computerLanguage = result;
  const changes = detection.applyDetected(result, chosen);
  if (changes.menu && changes.menu !== state.displayLanguage) await changeDisplayLanguage(changes.menu, false);
  // Without a dictionary here, the text is still marked as written in the computer's language, as before.
  const textLanguage = changes.spelling || (!chosen.spelling && !result.menu.fallback ? result.menu.code : null);
  if (textLanguage) await useSpellingLanguage(textLanguage);
  if (changes.dictation) localStorage.setItem(DICTATION_LANGUAGE_KEY, changes.dictation);
  if (changes.font) changeTypingFont(changes.font, false);
  detection.markDetected(localStorage, result);
}
function renderComputerLanguageStatus() {
  const result = state.computerLanguage;
  const notes = [];
  if (result) {
    const name = languageName(result.language || result.detected);
    if (result.menu.fallback) notes.push(t('language.menuFallback').replace('{name}', name));
    if (!result.dictation.available) notes.push(t('language.dictationUnavailable').replace('{name}', name));
  }
  $('computer-language-status').textContent = notes.join(' ');
}
function renderTypingFontSetting() {
  const select = $('typing-font'); if (!select) return;
  select.innerHTML = '';
  select.append(new Option(t('language.typingFontUsual'), ''));
  const language = languageDetection().matchTag([state.proofingLanguage, state.displayLanguage], (state.languageCatalogue || []).map(item => item.tag));
  const writingSystems = state.languageCatalogue?.find(item => item.tag === language)?.writingSystems || ['Latin'];
  const suits = family => family.status === 'ready' && Array.isArray(family.scripts) && writingSystems.every(system => family.scripts.includes(system));
  const families = state.fontFamilies.filter(family => suits(family) || family.family === state.typingFont);
  for (const family of families) select.append(new Option(family.family, family.family));
  select.value = state.typingFont || '';
  const { suggestion } = languageDetection().fontFor(writingSystems, state.fontFamilies, language);
  $('typing-font-status').textContent = suggestion ? t('language.fontSuggestion').replace('{name}', languageName(language)).replace('{name2}', suggestion) : '';
}
async function refreshLanguageData() {
  const data = await window.brightdesk.listLanguagePacks();
  state.languageCatalog = data.available || [];
  state.installedLanguagePacks = data.installed || [];
  state.spellCheckerLanguages = data.spellCheckerLanguages || [];
  state.usesNativeMacSpellChecker = data.usesNativeMacSpellChecker === true;
  state.languageCatalogue = Array.isArray(data.catalogue) ? data.catalogue : [];
  if (data.computer) state.computerLanguages = data.computer;
  if (!installedPack(state.displayLanguage)) state.displayLanguage = 'en-AU';
  if (!installedPack(state.proofingLanguage)) state.proofingLanguage = state.displayLanguage;
  showDisplayLanguage();
  updateDocumentLanguage();
  try { await window.brightdesk.setProofingLanguage(state.proofingLanguage); } catch (error) { console.warn('Could not configure the proofing dictionary.', error); }
  localStorage.setItem('brightdesk-display-language', state.displayLanguage);
  localStorage.setItem('brightdesk-proofing-language', state.proofingLanguage);
}
function languageCard(pack, installed) {
  const card = document.createElement('article'); card.className = 'app-card language-card';
  const header = document.createElement('div'); header.className = 'app-card-header';
  const icon = document.createElement('span'); icon.className = 'language-code-mark'; icon.textContent = pack.code.split('-')[0].toUpperCase();
  const heading = document.createElement('div'); heading.className = 'app-card-heading';
  const name = document.createElement('b'); name.textContent = pack.name;
  const subtitle = document.createElement('small'); subtitle.textContent = `${pack.nativeName} · ${pack.code}`;
  heading.append(name, subtitle); header.append(icon, heading);
  const description = document.createElement('p'); description.textContent = installed ? t('language.installed') : t('language.install');
  const footer = document.createElement('div'); footer.className = 'app-card-footer';
  const stateLabel = document.createElement('span'); stateLabel.className = installed ? 'app-state installed' : 'app-state';
  stateLabel.textContent = pack.code === 'en-AU' ? 'Default · protected' : (installed ? 'Installed · protected' : ''); footer.append(stateLabel);
  if (installed) {
    // Installed language resources are bundled catalogue data and remain read-only.
  } else {
    const install = document.createElement('button'); install.className = 'primary small-action'; install.textContent = t('language.install');
    install.addEventListener('click', () => installLanguagePack(pack.code)); footer.append(install);
  }
  card.append(header, description, footer); return card;
}
function renderLanguageManager() {
  const installedGrid = $('installed-language-grid'), availableGrid = $('available-language-grid');
  installedGrid.innerHTML = ''; availableGrid.innerHTML = '';
  const display = $('display-language'), proofing = $('proofing-language');
  display.innerHTML = ''; proofing.innerHTML = '';
  const displayPlaceholder = document.createElement('option'); displayPlaceholder.value = ''; displayPlaceholder.textContent = t('language.selectDisplay'); display.append(displayPlaceholder);
  const proofingPlaceholder = document.createElement('option'); proofingPlaceholder.value = ''; proofingPlaceholder.textContent = t('language.selectProofing'); proofing.append(proofingPlaceholder);
  // All languages are in the list. Choosing one that is not installed yet installs it.
  for (const pack of [...state.languageCatalog].sort((left, right) => left.nativeName.localeCompare(right.nativeName))) {
    const displayOption = document.createElement('option'); displayOption.value = pack.code; displayOption.textContent = pack.nativeName; displayOption.lang = pack.code; display.append(displayOption);
  }
  for (const pack of state.installedLanguagePacks) {
    const proofingOption = document.createElement('option'); proofingOption.value = pack.code; proofingOption.textContent = `${pack.nativeName} (${pack.code})`; proofing.append(proofingOption);
    installedGrid.append(languageCard(pack, true));
  }
  display.value = state.displayLanguage; proofing.value = state.proofingLanguage;
  const installedCodes = new Set(state.installedLanguagePacks.map(pack => pack.code));
  state.languageCatalog.filter(pack => !installedCodes.has(pack.code)).forEach(pack => availableGrid.append(languageCard(pack, false)));
  if (!availableGrid.children.length) {
    const empty = document.createElement('p'); empty.className = 'language-empty'; empty.textContent = t('language.allInstalled'); availableGrid.append(empty);
  }
  $('proofing-status').textContent = state.usesNativeMacSpellChecker ? t('language.proofingNative') : (state.spellCheckerLanguages.includes(proofingPack()?.proofingCode || state.proofingLanguage) ? t('language.proofingSupported') : t('language.proofingUnavailable'));
  renderTypingFontSetting();
  renderComputerLanguageStatus();
  window.BrightdeskI18n.localizeStaticElements($('language-manager'));
  renderDictionaryManager();
}
async function refreshDictionaries() {
  const [installed, catalogue] = await Promise.all([
    window.brightdesk.listDictionaries(),
    window.brightdesk.listDictionaryCatalogue()
  ]);
  state.installedDictionaries = installed;
  state.dictionaryCatalogue = catalogue;
  if (!state.installedDictionaries.some(item => item.locale === state.selectedDictionary)) {
    const matching = state.installedDictionaries.find(item => item.locale.toLowerCase() === state.proofingLanguage.toLowerCase());
    state.selectedDictionary = matching?.locale || state.installedDictionaries[0]?.locale || '';
  }
  localStorage.setItem('brightdesk-selected-dictionary', state.selectedDictionary);
}
function renderDictionaryManager() {
  const grid = $('installed-dictionary-grid');
  const select = $('proofing-dictionary');
  if (!grid || !select) return;
  grid.innerHTML = ''; select.innerHTML = '';
  const placeholder = document.createElement('option'); placeholder.value = '';
  placeholder.textContent = state.installedDictionaries.length ? 'Choose a spelling dictionary' : 'No dictionaries installed';
  select.append(placeholder);
  for (const item of state.installedDictionaries) {
    const option = document.createElement('option'); option.value = item.locale;
    option.textContent = `${item.nativeName} (${item.locale})`; select.append(option);
    const card = document.createElement('article'); card.className = 'app-card language-card';
    const header = document.createElement('div'); header.className = 'app-card-header';
    const mark = document.createElement('span'); mark.className = 'language-code-mark'; mark.textContent = item.locale.split('-')[0].toUpperCase();
    const heading = document.createElement('div'); heading.className = 'app-card-heading';
    const name = document.createElement('b'); name.textContent = item.name;
    const subtitle = document.createElement('small'); subtitle.textContent = `${item.nativeName} · ${item.locale}`;
    heading.append(name, subtitle); header.append(mark, heading);
    const description = document.createElement('p'); description.textContent = `Licence: ${item.license} · Engine: ${item.engine}`;
    const source = document.createElement('small'); source.className = 'dictionary-source'; source.textContent = `Source: ${item.sourceUrl}`;
    const footer = document.createElement('div'); footer.className = 'app-card-footer';
    const status = document.createElement('span'); status.className = 'app-state installed'; status.textContent = 'Installed · protected'; footer.append(status);
    card.append(header, description, source, footer); grid.append(card);
  }
  select.value = state.selectedDictionary;
  $('dictionary-status').textContent = state.installedDictionaries.length
    ? `${state.installedDictionaries.length} spelling dictionary/dictionaries installed and available offline. The built-in OS spell checker remains available too.`
    : 'No additional dictionaries are installed. The built-in OS spell checker remains available; additional dictionary files are supplied only through official Brightdesk updates.';
  renderAvailableDictionaryCatalogue();
  renderToolbar();
}

function renderAvailableDictionaryCatalogue() {
  const grid = $('available-dictionary-grid');
  const search = $('dictionary-search');
  const count = $('dictionary-catalogue-count');
  if (!grid || !search || !count) return;
  const query = search.value.trim().toLocaleLowerCase();
  const matching = state.dictionaryCatalogue.filter(item =>
    `${item.name} ${item.nativeName} ${item.locale} ${item.license}`.toLocaleLowerCase().includes(query)
  );
  const visible = query ? matching.slice(0, 30) : matching.slice(0, 18);
  grid.innerHTML = '';
  count.textContent = query
    ? `${matching.length} matching catalogue entries${matching.length > visible.length ? ` · showing first ${visible.length}` : ''}`
    : `Showing ${visible.length} of ${matching.length} catalogue entries. Search to find more.`;

  for (const item of visible) {
    const card = document.createElement('article'); card.className = 'app-card language-card';
    const header = document.createElement('div'); header.className = 'app-card-header';
    const mark = document.createElement('span'); mark.className = 'language-code-mark'; mark.textContent = item.locale.split('-')[0].toUpperCase();
    const heading = document.createElement('div'); heading.className = 'app-card-heading';
    const name = document.createElement('b'); name.textContent = item.name;
    const subtitle = document.createElement('small'); subtitle.textContent = `${item.nativeName} · ${item.locale}`;
    heading.append(name, subtitle); header.append(mark, heading);
    const description = document.createElement('p'); description.textContent = `Licence: ${item.license} · Compatibility: Hunspell subset; advanced rules may need review`;
    const source = document.createElement('small'); source.className = 'dictionary-source'; source.textContent = `Source: ${item.upstream} · revision ${item.upstreamRevision.slice(0, 8)}`;
    const footer = document.createElement('div'); footer.className = 'app-card-footer';
    const status = document.createElement('span'); status.className = item.installed ? 'app-state installed' : 'app-state';
    status.textContent = item.installed ? 'Installed' : 'Not included in this build'; footer.append(status);
    card.append(header, description, source, footer); grid.append(card);
  }
  if (!visible.length) {
    const empty = document.createElement('p'); empty.className = 'language-empty'; empty.textContent = 'No dictionaries match that search.'; grid.append(empty);
  }
}

function currentDocumentText() {
  if (state.app === 'pages') return editor.innerText || '';
  if (state.app === 'notes') return $('notes-editor').innerText || $('notes-editor').textContent || '';
  if (state.app === 'slides') return (activeDoc().slides || []).map(slide => `${slide.title || ''}\n${slide.body || ''}`).join('\n');
  if (state.app === 'sheets') return (activeDoc().cells || []).flat().filter(value => !String(value ?? '').startsWith('=')).map(value => String(value ?? '')).join('\n');
  return '';
}
async function checkCurrentDocumentSpelling() {
  const locale = state.selectedDictionary;
  const reportStatus = message => {
    if (state.app === 'notes') setStatus(message);
    else $('dictionary-status').textContent = message;
  };
  if (!locale) { reportStatus('Choose or install a spelling dictionary first.'); return; }
  try {
    const result = await window.brightdesk.checkSpelling({ locale, text: currentDocumentText() });
    const issues = result.misspellings || [];
    reportStatus(issues.length
      ? `${issues.length} possible misspelling(s) found using ${locale}.`
      : `No possible misspellings found using ${locale}.`);
    if (!issues.length) { alert(`Spelling check complete. No possible misspellings were found using ${locale}.`); return; }
    const lines = issues.slice(0, 40).map(item => `${item.word} (${item.occurrences})${item.suggestions.length ? ` — Suggestions: ${item.suggestions.join(', ')}` : ''}`);
    const extra = issues.length > 40 ? `\n…and ${issues.length - 40} more.` : '';
    const capped = result.truncated ? '\nOnly the first 200 unique words are shown.' : '';
    alert(`Possible spelling issues (${locale}):\n\n${lines.join('\n')}${extra}${capped}\n\nThis check reports suggestions only; it does not change your document.`);
  } catch (error) { reportStatus(`Spell check failed: ${error.message}`); }
}
async function openLanguageManager() {
  state.view = 'languages';
  try { await refreshLanguageData(); await refreshDictionaries(); } catch (error) { console.error(error); $('language-status').textContent = error.message; }
  render();
}
async function installLanguagePack(code) {
  try {
    await window.brightdesk.installLanguagePack(code);
    await refreshLanguageData(); render(); $('language-status').textContent = t('language.packInstalled');
  } catch (error) { $('language-status').textContent = error.message; }
}
async function changeDisplayLanguage(code, byPerson = true) {
  if (!state.languageCatalog.some(pack => pack.code === code)) return;
  if (byPerson) window.BrightdeskLanguageDetection.markChosen(localStorage, 'menu');
  if (!installedPack(code)) {
    try { await window.brightdesk.installLanguagePack(code); }
    catch (error) { renderLanguageManager(); $('language-status').textContent = error.message; return; }
  }
  state.displayLanguage = code; localStorage.setItem('brightdesk-display-language', code);
  await refreshLanguageData();
  render();
}
async function changeProofingLanguage(code, byPerson = true) {
  if (!installedPack(code)) return;
  if (byPerson) window.BrightdeskLanguageDetection.markChosen(localStorage, 'spelling');
  state.proofingLanguage = code; localStorage.setItem('brightdesk-proofing-language', code); updateDocumentLanguage();
  const languageBase = code.split('-')[0].toLowerCase();
  const matchingDictionary = state.installedDictionaries.find(item => item.locale.toLowerCase() === code.toLowerCase()) ||
    state.installedDictionaries.find(item => item.locale.split('-')[0].toLowerCase() === languageBase);
  state.selectedDictionary = matchingDictionary ? matchingDictionary.locale : '';
  localStorage.setItem('brightdesk-selected-dictionary', state.selectedDictionary);
  const dictionarySelect = $('proofing-dictionary');
  if (dictionarySelect) dictionarySelect.value = state.selectedDictionary;
  try {
    const result = await window.brightdesk.setProofingLanguage(code);
    $('proofing-status').textContent = state.usesNativeMacSpellChecker ? t('language.proofingNative') : (result?.supported ? t('language.proofingSupported') : t('language.proofingUnavailable'));
  } catch (error) { $('proofing-status').textContent = error.message; }
}

function render() {
  window.BrightdeskI18n.localizeStaticElements();
  if (launchAppId === 'notes') {
    const sidebar = document.querySelector('.sidebar');
    setProductNavigationCompact(Boolean(sidebar?.classList.contains('is-compact')));
  }
  document.querySelectorAll('.nav[data-app]').forEach(btn => {
    const appId = btn.dataset.app;
    const name = btn.querySelector('b'); if (name) name.textContent = t(`apps.${appId}`);
  });
  const manager = state.view === 'manager';
  const languages = state.view === 'languages';
  $('app-manager').hidden = !manager; $('language-manager').hidden = !languages;
  $('workspace').hidden = manager || languages; $('welcome').hidden = manager || languages || ['todo','lists','forms','planner','database','loop'].includes(state.app);
  $('app-title').textContent = manager ? t('sidebar.getApps') : (languages ? t('language.title') : (catalog.find(item => item.id === state.app)?.name || state.app));
  $('top-actions').hidden = manager || languages;
  if (manager) {
    $('save-status').textContent = t('manager.manageTitle'); renderAppManager();
  } else if (languages) {
    $('save-status').textContent = t('language.title'); renderLanguageManager();
  } else {
    const configKey = state.app;
    const coreWelcome = ['pages','sheets','slides','notes'].includes(configKey); $('welcome-title').textContent = coreWelcome ? t(`welcome.${configKey}Heading`) : (genericConfigs[configKey]?.heading || configKey); $('welcome-desc').textContent = coreWelcome ? t(`welcome.${configKey}Desc`) : (genericConfigs[configKey]?.desc || '');
    editor.setAttribute('data-placeholder', t('common.startTyping'));
    const doc = activeDoc();
    $('doc-title').value = doc.title || defaults[state.app].title;
    const isTodo = state.app === 'todo';
    const isLists = state.app === 'lists';
    const isForms = state.app === 'forms';
    const isPlanner = state.app === 'planner';
    const isDatabase = state.app === 'database';
    const isWorkspace = state.app === 'loop';
    $('todo-wrap').hidden = !isTodo; $('lists-wrap').hidden = !isLists; $('forms-wrap').hidden = !isForms; $('planner-wrap').hidden = !isPlanner; $('database-wrap').hidden = !isDatabase; $('workspace-app-wrap').hidden = !isWorkspace;
    $('open-button').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace; $('save-project').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace; $('export-button').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace;
    document.querySelector('.document-bar').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace; $('ribbon-tabs').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace; $('toolbar').hidden = isTodo || isLists || isForms || isPlanner || isDatabase || isWorkspace;
    editor.hidden = !['pages'].includes(state.app); sheetWrap.hidden = state.app !== 'sheets'; slideWrap.hidden = state.app !== 'slides'; notesWrap.hidden = !['notes'].includes(state.app);
    editor.innerHTML = state.app === 'pages' ? safeHtml(doc.html) : '';
    if (state.app === 'pages') applyPageLayout(); else editor.removeAttribute('style');
    if (state.app === 'notes') renderNotesWorkspace(); else $('notes-editor').innerHTML = '';
    updateDocumentLanguage();
    if (state.app === 'sheets') renderSheet(); if (state.app === 'slides') renderSlides();
    if (isTodo) renderTodoWorkspace();
    else if (isLists) renderListsWorkspace();
    else if (isForms) window.BrightdeskFormsUI.render();
    else if (isPlanner) window.BrightdeskPlannerUI.render();
    else if (isDatabase) window.BrightdeskDatabaseUI.render();
    else if (isWorkspace) window.BrightdeskWorkspaceUI.render();
    else if (!['pages','sheets','slides','notes'].includes(state.app)) renderGenericWorkspace();
    renderToolbar();
    $('workspace').classList.toggle('focus-mode', state.focusMode);
  }
  syncAppNavigation();
  document.querySelectorAll('.nav[data-app]').forEach(btn => {
    const visible = launchAppId ? btn.dataset.app === launchAppId : installedApp(btn.dataset.app); btn.hidden = !visible; btn.classList.toggle('active', !manager && !languages && btn.dataset.app === state.app);
  });
  $('manage-apps').hidden = Boolean(launchAppId);
  $('manage-apps').classList.toggle('active', manager);
  $('manage-languages').classList.toggle('active', languages);
}
function collectDocxBlocks() {
  const blocks=[];
  const walk=(el,type='paragraph')=>{
    if(el.nodeType===Node.TEXT_NODE){if(el.textContent.trim())blocks.push({type,text:el.textContent.trim()});return;}
    if(el.nodeType!==Node.ELEMENT_NODE)return;
    const tag=el.tagName.toLowerCase();const blockType=tag==='h1'?'h1':tag==='h2'?'h2':tag==='li'?'li':type;
    if(['p','div','h1','h2','h3','li','blockquote'].includes(tag)){
      const runs=[];const run=(node,style={})=>{if(node.nodeType===Node.TEXT_NODE){if(node.textContent)runs.push({text:node.textContent,...style});}else if(node.nodeType===Node.ELEMENT_NODE){const next={...style,bold:style.bold||['b','strong'].includes(node.tagName.toLowerCase()),italic:style.italic||['i','em'].includes(node.tagName.toLowerCase()),underline:style.underline||node.tagName.toLowerCase()==='u'};node.childNodes.forEach(n=>run(n,next));}};
      el.childNodes.forEach(n=>run(n));const text=runs.map(r=>r.text).join('').trim();if(text)blocks.push({type:blockType,text,bold:runs.length>0&&runs.every(r=>r.bold),italic:runs.length>0&&runs.every(r=>r.italic),underline:runs.length>0&&runs.every(r=>r.underline)});
    } else el.childNodes.forEach(n=>walk(n,type));
  };
  editor.childNodes.forEach(n=>walk(n));return blocks;
}
function exportPayload(){
  const doc=activeDoc(),title=$('doc-title').value||'Brightdesk file';doc.title=title;
  if(state.app==='pages')return {kind:'pages',title,html:editor.innerHTML,blocks:collectDocxBlocks()};
  if(state.app==='sheets')return {kind:'sheets',title,rows:doc.cells||[]};
  if(state.app==='slides')return {kind:'slides',title,slides:doc.slides||[]};
  const notesEditorCopy = $('notes-editor').cloneNode(true);
  notesEditorCopy.querySelectorAll('[data-notes-diagram-render="1"]').forEach(preview => preview.remove());
  const notesHtml = safeHtml(notesEditorCopy.innerHTML, true);
  return {
    kind: 'notes',
    title,
    text: notesEditorCopy.innerText || notesEditorCopy.textContent || '',
    html: notesHtml,
    notebooks: getNotesWorkspace().notebooks
  };
}
async function exportCurrent(){try{const result=await window.brightdesk.exportFile(exportPayload());if(result?.canceled)return;setStatus('Exported successfully');}catch(error){alert(`Export failed: ${error.message}`);}}
async function exportPdf(){try{const result=await window.brightdesk.exportPdf({title:$('doc-title').value});if(!result?.canceled)setStatus('PDF exported');}catch(error){alert(`PDF export failed: ${error.message}`);}}
function importProject(data){
  if (launchAppId && data?.kind && data.kind !== launchAppId) throw new Error(`This Brightdesk ${appLabel(launchAppId)} installation opens ${appLabel(launchAppId)} files only.`);
  if(data?.docs && typeof data.docs === 'object'){
    state.docs={...clone(defaults),...data.docs};
    window.BrightdeskNotesLock.forget();
    state.docs.notes = window.BrightdeskNotesService.migrateNotesDocument(state.docs.notes, { ownerId: 'local-owner' });
    for (const id of Object.keys(configs)) if (!state.docs[id] || typeof state.docs[id] !== 'object') state.docs[id] = clone(defaults[id]);
    const preferred = configs[state.app] ? state.app : 'pages';
    const target = state.setupComplete && installedApp(preferred) ? preferred : 'pages';
    if (!state.setupComplete || !installedApp(target)) { state.installedApps = [target]; state.setupComplete = true; }
    state.app = target; state.view = 'workspace'; state.ribbonTab = 'home'; state.focusMode = false;
    saveAppSetup(); return;
  }
  const kind=data?.kind;if(!configs[kind])throw new Error('This file could not be imported.');
  if (!installedApp(kind)) { state.installedApps.push(kind); state.setupComplete = true; saveAppSetup(); }
  if(kind==='pages')state.docs.pages={title:data.title||'Imported document',html:data.html?safeHtml(data.html):`<p>${escapeHtml(data.text||'')}</p>`};
  if(kind==='sheets')state.docs.sheets={title:data.title||'Imported spreadsheet',cells:(data.cells||[]).map(row=>row.map(v=>String(v??'')))};
  if(kind==='slides')state.docs.slides={title:data.title||'Imported presentation',slides:data.slides||clone(defaults.slides.slides),current:0};
  if(kind==='notes')state.docs.notes={title:data.title||'Imported note',text:data.text||''};
  state.app=kind; state.ribbonTab='home';
}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));}
async function openFile(){try{const data=await window.brightdesk.openFile();if(!data)return;if(state.app==='notes'){if(await window.BrightdeskNotesTools.makeRoomFor(data)){setStatus('File opened');return;}state.notesSectionGroupId=null;}importProject(data);persist();render();if(state.app==='notes'){window.BrightdeskFrame.forgetHistory();await syncNotesReminders();if(data.docs)await window.BrightdeskNotesTools.showBackups();}setStatus('File opened');}catch(error){alert(`Could not open file: ${window.BrightdeskWindowWords.say(error.message)}`);}}
async function saveProject(){try{const result=await window.brightdesk.saveProject({title:$('doc-title').value,docs:window.BrightdeskNotesLock.saved(state.docs)});if(!result?.canceled)setStatus('Project saved');}catch(error){alert(`Could not save project: ${error.message}`);}}
function setApp(app){if((launchAppId && app !== launchAppId) || !(configs[app] || genericConfigs[app]) || !installedApp(app))return;state.app=app;state.view='workspace';state.ribbonTab='home';render();persist();if(app==='notes')syncNotesReminders();}

document.querySelectorAll('.nav[data-app]').forEach(btn=>btn.addEventListener('click',()=>setApp(btn.dataset.app)));
$('sidebar-toggle').addEventListener('click', () => {
  const sidebar = document.querySelector('.sidebar');
  if (sidebar) setProductNavigationCompact(!sidebar.classList.contains('is-compact'));
});
$('manage-apps').addEventListener('click',()=>{if (launchAppId) return; state.view='manager';render();});
$('manage-languages').addEventListener('click',openLanguageManager);
$('manage-voice-conversion').addEventListener('click', async () => {
  const button = $('manage-voice-conversion');
  button.disabled = true;
  try { await window.brightdesk.openVoiceConversion(); }
  catch (error) { alert('Brightdesk Voice could not open: ' + (error?.message || 'conversion-failed')); }
  finally { button.disabled = false; }
});
$('display-language').addEventListener('change',event=>changeDisplayLanguage(event.target.value));
$('proofing-language').addEventListener('change',event=>changeProofingLanguage(event.target.value));
$('typing-font').addEventListener('change',event=>changeTypingFont(event.target.value));
$('follow-computer-language').addEventListener('click',async()=>{
  try { await followComputerLanguage({ again: true }); } catch (error) { console.warn('The language of this computer could not be used.', error); }
  render();
});
$('dictionary-search').addEventListener('input',renderAvailableDictionaryCatalogue);
$('proofing-dictionary').addEventListener('change',event=>{state.selectedDictionary=event.target.value;localStorage.setItem('brightdesk-selected-dictionary',state.selectedDictionary);renderToolbar();});
$('check-current-document').addEventListener('click',checkCurrentDocumentSpelling);
$('back-to-apps').addEventListener('click',()=>{state.view=state.setupComplete?'workspace':'manager';render();});
$('finish-app-setup').addEventListener('click',()=>{if(state.setupComplete){state.view='workspace';render();}else completeAppSetup();});
$('doc-title').addEventListener('change',()=>{if(state.app==='notes'){const notebook=activeNotesNotebook();if(notebook)notebook.title=$('doc-title').value.trim()||'My notebook';activeDoc().title=$('doc-title').value;}else activeDoc().title=$('doc-title').value;persist();if(state.app==='notes')renderNotesWorkspace();});
editor.addEventListener('input',()=>{activeDoc().html=editor.innerHTML;persist();});
$('notes-editor').addEventListener('input',saveActiveNotesPage);
$('notes-editor').addEventListener('beforeinput',typeNotesTextWithFormat);
$('notes-editor').addEventListener('compositionstart',startNotesComposition);
$('notes-editor').addEventListener('compositionend',finishNotesComposition);
$('notes-editor').addEventListener('paste', handleNotesPaste);
$('notes-editor').addEventListener('keyup',rememberNotesSelection);
$('notes-editor').addEventListener('mouseup',rememberNotesSelection);
$('notes-editor').addEventListener('touchend',rememberNotesSelection,{passive:true});
$('notes-editor').addEventListener('click',event=>{
  const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
  if (!anchor) return;
  event.preventDefault();
  const href = anchor.getAttribute('href') || '';
  if (href.startsWith('brightdesk-notes:')) {
    openNotesInternalPage(href.slice('brightdesk-notes:'.length));
    return;
  }
  window.brightdesk.openExternal(anchor.href).catch(error=>setStatus(`Could not open link: ${error.message}`));
});
$('notes-page-title').addEventListener('change',()=>{const page=activeNotesPage();if(page){page.title=$('notes-page-title').value.trim()||'Untitled page';page.updatedAt=new Date().toISOString();persist();renderNotesWorkspace();}});
$('notes-page-tags').addEventListener('change',()=>{const page=activeNotesPage(),notebook=activeNotesNotebook();if(!page||!notebook)return;try{window.BrightdeskNotesService.setPageTags(notebook,page.id,$('notes-page-tags').value.split(','),'local-owner');persist();renderNotesWorkspace();}catch(error){alert(error.message);$('notes-page-tags').value=(page.tags||[]).join(', ');}});
$('notes-page-background').addEventListener('change',()=>{
  const page=activeNotesPage(),notebook=activeNotesNotebook();if(!page||!notebook)return;
  try{window.BrightdeskNotesService.setPageBackground(notebook,page.id,$('notes-page-background').value,'local-owner');persist();renderNotesWorkspace();}
  catch(error){alert(error.message);renderNotesWorkspace();}
});
$('notes-page-pattern').addEventListener('change',()=>{
  const page=activeNotesPage(),notebook=activeNotesNotebook();if(!page||!notebook)return;
  try{window.BrightdeskNotesService.setPageBackgroundPattern(notebook,page.id,$('notes-page-pattern').value,'local-owner');persist();renderNotesWorkspace();}
  catch(error){alert(error.message);renderNotesWorkspace();}
});
$('notes-page-reminder').addEventListener('change',async()=>{
  const page=activeNotesPage(),notebook=activeNotesNotebook(); if(!page||!notebook)return;
  try{const value=$('notes-page-reminder').value;const reminderAt=value?new Date(value).toISOString():null;
    window.BrightdeskNotesService.setPageReminder(notebook,page.id,reminderAt,'local-owner');persist();renderNotesWorkspace();await syncNotesReminders(true);
  }catch(error){alert(error.message);renderNotesWorkspace();}
});
$('notes-clear-reminder').addEventListener('click',async()=>{
  const page=activeNotesPage(),notebook=activeNotesNotebook();if(!page||!notebook||!page.reminderAt)return;
  try{window.BrightdeskNotesService.setPageReminder(notebook,page.id,null,'local-owner');persist();renderNotesWorkspace();await syncNotesReminders();setStatus(t('notes.reminderCleared'));}
  catch(error){alert(error.message);}
});
$('notes-add-notebook').addEventListener('click',createNotesNotebook);
$('notes-move-notebook-up').addEventListener('click',()=>reorderNotesNotebook(-1));
$('notes-move-notebook-down').addEventListener('click',()=>reorderNotesNotebook(1));
$('notes-move-section-up').addEventListener('click',()=>reorderNotesSection(-1));
$('notes-move-section-down').addEventListener('click',()=>reorderNotesSection(1));
$('notes-move-section-to-notebook').addEventListener('click',moveNotesSectionToNotebook);
$('notes-add-section').addEventListener('click',createNotesSection);
$('notes-add-section-group').addEventListener('click',createNotesSectionGroup);
$('notes-rename-section-group').addEventListener('click',renameNotesSectionGroup);
$('notes-delete-section-group').addEventListener('click',deleteNotesSectionGroup);
$('notes-add-page').addEventListener('click',()=>createNotesPage(null,$('notes-page-template').value));
$('notes-toggle-page-pin').addEventListener('click',toggleNotesPagePin);
$('notes-add-subpage').addEventListener('click',()=>{const page=activeNotesPage();if(page)createNotesPage(page.id);});
$('notes-move-page-section').addEventListener('change',event=>renderNotesMovePageParents(event.target.value));
$('notes-move-page').addEventListener('click',moveNotesPage);
$('notes-move-page-up').addEventListener('click',()=>reorderNotesPage(-1));
$('notes-move-page-down').addEventListener('click',()=>reorderNotesPage(1));
$('notes-attach-file').addEventListener('click',attachNotesFile);
$('notes-import-onenote').addEventListener('click', importNotesOneNote);
$('notes-preview-onenote-export').addEventListener('click', previewNotesOneNoteExport);
$('notes-export-onenote').addEventListener('click', exportNotesToOneNote);
$('notes-cancel-onenote-export').addEventListener('click', cancelNotesOneNoteExport);
$('notes-import-notecraft').addEventListener('click', importNotesFromNoteCraftFolder);
$('notes-export-notecraft').addEventListener('click', exportNotesToNoteCraft);
$('notes-cancel-notecraft-import').addEventListener('click', cancelNotesNoteCraftImport);
$('notes-cancel-onenote').addEventListener('click', cancelNotesOneNoteImport);
$('notes-import-joplin').addEventListener('click', () => $('notes-joplin-file').click());
$('notes-import-markdown').addEventListener('click', () => $('notes-markdown-file').click());
$('notes-markdown-file').addEventListener('change', importNotesMarkdownFile);
$('notes-export-markdown').addEventListener('click', exportNotesMarkdownFile);
$('notes-cancel-joplin-import').addEventListener('click', cancelNotesJoplinImport);
$('notes-joplin-file').addEventListener('change', importNotesJoplinArchive);
$('notes-save-version').addEventListener('click',saveNotesVersion);
$('notes-view-source').addEventListener('click',renderNotesPageSource);
$('notes-manage-access').addEventListener('click',()=>{state.notesAccessOpen=!state.notesAccessOpen;renderNotesWorkspace();});
$('notes-rename-section').addEventListener('click',renameNotesSection);
$('notes-notebook-color').addEventListener('change',()=>{
  const notebook=activeNotesNotebook(),color=$('notes-notebook-color').value;
  if(!notebook||!color)return;
  try{
    window.BrightdeskNotesService.setNotebookColor(notebook,color,'local-owner');
    persist();renderNotesWorkspace();
  }catch(error){alert(error.message);$('notes-notebook-color').value=notebook.color||'';}
});
$('notes-section-color').addEventListener('change',()=>{
  const notebook=activeNotesNotebook(),section=activeNotesSection(),color=$('notes-section-color').value;
  if(!notebook||!section||!color)return;
  try{
    window.BrightdeskNotesService.setSectionColor(notebook,section.id,color,'local-owner');
    persist();renderNotesWorkspace();
  }catch(error){alert(error.message);$('notes-section-color').value=section.color||'';}
});
$('notes-move-section').addEventListener('click',()=>{
  const notebook=activeNotesNotebook(),section=activeNotesSection(),groupId=$('notes-move-section-group').value||null;
  if(!notebook||!section)return;
  try{
    window.BrightdeskNotesService.moveSectionToGroup(notebook,section.id,groupId,'local-owner');
    state.notesSectionGroupId=groupId;persist();renderNotesWorkspace();
  }catch(error){alert(error.message);}
});
$('notes-delete-page').addEventListener('click',deleteNotesPage);
$('notes-permission-form').addEventListener('submit',submitNotesPermission);
$('notes-search').addEventListener('input',event=>{state.notesSearchQuery=event.target.value;renderNotesWorkspace();});
$('notes-ink-color').addEventListener('change', event => {
  const colour = String(event.target.value || '').toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(colour)) {
    event.target.value = state.notesInkTool === 'highlighter' ? state.notesHighlighterColor : state.notesInkColor;
    return;
  }
  if (restyleSelectedNotesInk({ color: colour })) return;
  if (state.notesInkTool === 'highlighter') state.notesHighlighterColor = colour;
  else state.notesInkColor = colour;
});
$('notes-ink-width').addEventListener('input', event => {
  const width = Number.parseInt(event.target.value, 10);
  if (!Number.isInteger(width)) return;
  // The selected strokes change when the slider is let go; until then only the number moves.
  if (hasNotesInkSelectionHere()) {
    $('notes-ink-width-value').textContent = t('notes.penThicknessValue').replace('{value}', String(width));
    return;
  }
  if (state.notesInkTool === 'highlighter') {
    state.notesHighlighterWidth = Math.min(20, Math.max(8, width));
    $('notes-ink-width').value = String(state.notesHighlighterWidth);
    $('notes-ink-width-value').textContent = t('notes.highlighterThicknessValue').replace('{value}', String(state.notesHighlighterWidth));
  } else {
    state.notesInkWidth = Math.min(20, Math.max(1, width));
    $('notes-ink-width').value = String(state.notesInkWidth);
    $('notes-ink-width-value').textContent = t('notes.penThicknessValue').replace('{value}', String(state.notesInkWidth));
  }
});
$('notes-ink-width').addEventListener('change', event => {
  const width = Number.parseInt(event.target.value, 10);
  if (Number.isInteger(width)) restyleSelectedNotesInk({ width: Math.min(20, Math.max(1, width)) });
});
$('notes-ink-canvas').addEventListener('pointerdown',startNotesInk);
$('notes-ink-canvas').addEventListener('pointermove',continueNotesInk);
$('notes-ink-canvas').addEventListener('pointerup',finishNotesInk);
$('notes-ink-canvas').addEventListener('pointercancel',cancelNotesInkPointer);
$('notes-ink-canvas').addEventListener('keydown',handleNotesInkKeydown);
$('todo-create-form').addEventListener('submit', createTodoTask);
$('todo-search').addEventListener('input', event => { state.todoQuery = event.target.value; renderTodoWorkspace(); });
document.querySelectorAll('[data-todo-view]').forEach(button => button.addEventListener('click', () => { state.todoView = button.dataset.todoView; renderTodoWorkspace(); }));
$('lists-new-list-form').addEventListener('submit', createBrightdeskList);
$('lists-record-form').addEventListener('submit', saveListRecord);
$('lists-add-record').addEventListener('click',()=>openListRecordForm());
$('lists-column-form').addEventListener('submit',addBrightdeskListColumn);
$('lists-search').addEventListener('input',event=>{listQuery=event.target.value;renderListsWorkspace();});
$('lists-status-filter').addEventListener('change',event=>{listStatusFilter=event.target.value;renderListsWorkspace();});
$('lists-sort-button').addEventListener('click',()=>{const list=currentList();if(!list)return;const sorted=window.BrightdeskListsService.sortItems(list.items,$('lists-sort-column').value,$('lists-sort-direction').value);list.items=sorted;saveLists();renderListsWorkspace();});
$('lists-rename').addEventListener('click',renameCurrentList);
$('lists-delete').addEventListener('click',deleteCurrentList);
$('lists-column-type').addEventListener('change',()=>{$('lists-column-options-wrap').hidden=$('lists-column-type').value!=='choice';});
$('export-button').addEventListener('click',exportCurrent);$('open-button').addEventListener('click',openFile);$('save-project').addEventListener('click',saveProject);
function setUpdateMessage(message, loading = false) {
  const msg = $('update-message');
  msg.hidden = false;
  if (!loading) {
    msg.textContent = message;
    return;
  }
  const spinner = document.createElement('span');
  spinner.className = 'bd-motion-spinner';
  spinner.setAttribute('aria-hidden', 'true');
  spinner.textContent = '◌';
  msg.replaceChildren(spinner, document.createTextNode(' ' + message));
}

$('updates-button').addEventListener('click', async () => {
  setUpdateMessage(t('common.updateChecking'), true);
  try {
    const result = await window.brightdesk.checkForUpdates();
    if (!result?.ok) setUpdateMessage(result?.message || 'Update checks are not configured yet.');
  } catch (error) {
    setUpdateMessage(`Update check failed: ${error.message}`);
  }
});
window.brightdesk.onUpdateState?.(updateState => {
  const loading = updateState.status === 'checking' || updateState.status === 'downloading';
  setUpdateMessage(updateState.message || t('common.updateActionFailed'), loading);

  const addActionButton = (label, action, workingLabel) => {
    const button = document.createElement('button');
    button.className = 'text-button';
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', async () => {
      button.disabled = true;
      button.textContent = workingLabel;
      try {
        const result = await action();
        if (result?.ok === false) throw new Error(result.message || t('common.updateActionFailed'));
      } catch (error) {
        button.disabled = false;
        button.textContent = label;
        const detail = document.createElement('span');
        detail.textContent = error.message || t('common.updateActionFailed');
        $('update-message').append(' ', detail);
      }
    });
    $('update-message').append(' ', button);
  };

  if (updateState.status === 'available') {
    addActionButton(t('common.updateDownload'), () => window.brightdesk.downloadUpdate(), t('common.updateDownloadStarting'));
  }
  if (updateState.status === 'downloaded') {
    addActionButton(t('common.updateInstall'), () => window.brightdesk.installUpdate(), t('common.updateInstallStarting'));
  }
});
loadLocal();
if (launchAppId === 'notes') window.BrightdeskProductWindow.start();
$('platform').textContent=`Brightdesk desktop · ${window.brightdesk.platform}`;
(async()=>{
  try {
    const version = await window.brightdesk.getVersion();
    if (version) { $('version-label').textContent = `Version ${version}`; $('footer-version').textContent = `Brightdesk ${version}`; }
  } catch (error) { console.warn('The desktop version could not be read.', error); }
  try { await refreshLanguageData(); } catch(error) { console.error('Language packs could not be loaded.',error); }
  try { await refreshDictionaries(); } catch(error) { console.error('Spelling dictionaries could not be loaded.',error); }
  state.fontFamilies = await readFontFamilies();
  applyTypingFont();
  try { await followComputerLanguage(); } catch (error) { console.warn('The language of this computer could not be used.', error); }
  render();
  if (isNotesTitleWaiting) chooseNotesPageTitle();
  if (state.app === 'notes') await syncNotesReminders();
})();
