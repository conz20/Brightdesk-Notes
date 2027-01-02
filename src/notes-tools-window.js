// Tools for the open page: follow-up tags, Find Tags, Format Painter, Insert Space, screen clipping,
// writing out recordings, and dated backups.
(() => {
  'use strict';

  const tags = window.BrightdeskNotesTags;
  const KINDS = [
    ['followUp', 'Follow up'],
    ['todo', 'To Do'],
    ['important', 'Important'],
    ['question', 'Question'],
    ['remember', 'Remember for later'],
    ['definition', 'Definition'],
    ['highlight', 'Highlight'],
    ['contact', 'Contact'],
    ['address', 'Address'],
    ['phone', 'Phone number']
  ];
  const say = words => window.BrightdeskFrame.showMessage(words);
  const plain = error => String(error?.message || error).replace(/^Error invoking remote method '[^']*': (?:Error: )?/, '');

  /* ---------- tags ---------- */
  // Puts a tag in front of the line with the cursor. A line that has a tag already gets a new line below it.
  function tagLine(words) {
    const editor = $('notes-editor');
    focusNotesCanvasSelection(editor);
    const at = window.getSelection().anchorNode;
    const element = at?.nodeType === Node.TEXT_NODE ? at.parentElement : at;
    let line = element?.closest('p, li, h1, h2, h3, h4, h5, h6, blockquote');
    if (!line || !editor.contains(line) || line.closest('.notes-part-view')) {
      line = document.createElement('p');
      const loose = at?.nodeType === Node.TEXT_NODE && at.parentElement === editor ? at : null;
      if (loose) {
        loose.before(line);
        line.append(loose);
      } else (notesCanvasBlocks().at(-1) || editor).append(line);
    } else if (/^\s*[☐☑]/.test(line.textContent)) {
      const next = document.createElement(line.tagName === 'LI' ? 'li' : 'p');
      line.after(next);
      line = next;
    }
    if (!line.textContent.trim()) line.replaceChildren();
    line.prepend(document.createTextNode(`☐\u00a0${words}`));
    const range = document.createRange();
    range.selectNodeContents(line);
    range.collapse(false);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    saveActiveNotesPage();
    rememberNotesSelection();
  }

  function followUp(kind) {
    if (window.BrightdeskNotesPage.refuse()) return;
    tagLine(`Follow up by ${tags.dayText(tags.dueDay(kind))}:\u00a0`);
    void syncNotesReminders();
  }

  const followUpMenu = button =>
    window.BrightdeskFrame.menu(
      button,
      'Follow up',
      [...tags.CHOICES.map(([kind, caption]) => ({ caption, pick: () => followUp(kind) })), { caption: 'Save as calendar file', pick: window.BrightdeskNotesPage.saveCalendarFile }]
    );

  // A click on the box in front of a task ticks it, and a second click opens it again.
  function tick(event) {
    const range = document.caretRangeFromPoint(event.clientX, event.clientY);
    const node = range?.startContainer;
    if (node?.nodeType !== Node.TEXT_NODE || !$('notes-editor').contains(node) || node.parentElement.closest('.notes-part-view')) return;
    const spot = [range.startOffset, range.startOffset - 1].find(index => {
      if (!/[☐☑]/.test(node.data[index] || '')) return false;
      const letter = document.createRange();
      letter.setStart(node, index);
      letter.setEnd(node, index + 1);
      const box = letter.getBoundingClientRect();
      return event.clientX >= box.left - 2 && event.clientX <= box.right + 2 && event.clientY >= box.top && event.clientY <= box.bottom;
    });
    if (spot === undefined || node.data.slice(0, spot).trim()) return;
    node.replaceData(spot, 1, node.data[spot] === '☐' ? '☑' : '☐');
    saveActiveNotesPage();
    void syncNotesReminders();
    if (!$('notes-tags-pane').closest('[hidden]')) listTags();
  }

  function pagesIn(scope) {
    const notebook = activeNotesNotebook();
    const section = activeNotesSection();
    return getNotesWorkspace()
      .notebooks.filter(item => scope === 'all' || item === notebook)
      .flatMap(item =>
        item.sections
          .filter(part => (scope === 'all' || scope === 'notebook' || part === section) && !window.BrightdeskNotesLock.isLocked(part))
          .flatMap(part => part.pages.filter(page => scope !== 'page' || page === activeNotesPage()).map(page => ({ notebook: item, section: part, page })))
      );
  }

  function openPage({ notebook, section, page }) {
    const workspace = getNotesWorkspace();
    Object.assign(workspace, {
      activeNotebookId: notebook.id,
      activeSectionId: section.id,
      activePageId: page.id
    });
    state.notesSectionGroupId = section.groupId || null;
    persist();
    renderNotesWorkspace();
  }

  function taggedLines() {
    const done = $('notes-tags-done').checked;
    const found = pagesIn($('notes-tags-scope').value)
      .flatMap(where => tags.inPage(where.page.content).map(tag => ({ ...tag, where })))
      .filter(tag => done || !tag.done);
    const groups = KINDS.map(([kind, caption]) => [caption, found.filter(tag => tag.kind === kind)]).filter(([, list]) => list.length);
    groups.forEach(([, list]) => list.sort((one, two) => one.done - two.done || (one.due || 0) - (two.due || 0)));
    return groups;
  }

  function listTags() {
    const { make } = window.BrightdeskFrame;
    const groups = taggedLines();
    $('notes-tags-page').hidden = !groups.length;
    $('notes-tags-list').replaceChildren(
      ...groups.map(([caption, list]) =>
        make('section', {}, [
          make('h3', { text: `${caption} (${list.length})` }),
          ...list.map(tag => {
            const late = !tag.done && tags.isLate(tag.due);
            const where = `${tag.where.page.title}${tag.due ? ` · ${late ? 'late, ' : ''}${tags.dayText(tag.due)}` : ''}`;
            const button = make(
              'button',
              {
                type: 'button',
                className: `notes-tag-result${tag.done ? ' is-done' : ''}${late ? ' is-late' : ''}`
              },
              [make('span', { text: tag.text }), make('small', { text: where })]
            );
            button.addEventListener('click', () => openPage(tag.where));
            return button;
          })
        ])
      ),
      ...(groups.length
        ? []
        : [
            make('p', {
              className: 'notes-tags-none',
              text: 'No tags here yet. Add one with the Tags buttons on the Home tab.'
            })
          ])
    );
  }

  function buildTagsPane() {
    const { make } = window.BrightdeskFrame;
    const scope = make(
      'select',
      {},
      [
        ['all', 'All notebooks'],
        ['notebook', 'This notebook'],
        ['section', 'This section'],
        ['page', 'This page']
      ].map(([value, text]) => make('option', { value, text }))
    );
    scope.id = 'notes-tags-scope';
    scope.setAttribute('aria-label', 'Where to look');
    const done = make('input', { type: 'checkbox' });
    done.id = 'notes-tags-done';
    const list = make('div');
    list.id = 'notes-tags-list';
    const page = make('button', { type: 'button', className: 'secondary', text: 'Make a summary page' });
    page.id = 'notes-tags-page';
    page.addEventListener('click', () => window.BrightdeskNotesPage.makeTagPage(taggedLines()));
    const pane = make('div', { className: 'notes-pane-part' }, [scope, make('label', { className: 'notes-tags-done' }, [done, 'Show finished tasks']), list, page]);
    pane.id = 'notes-tags-pane';
    scope.addEventListener('change', listTags);
    done.addEventListener('change', listTags);
    return pane;
  }

  function findTags() {
    window.BrightdeskProductWindow.showPane('tags', 'Find tags');
    listTags();
  }

  /* ---------- Format Painter ---------- */
  const SWITCHES = ['bold', 'italic', 'underline', 'strikeThrough'];
  let look = null;

  function takeLook(stay) {
    const editor = $('notes-editor');
    focusNotesCanvasSelection(editor);
    const at = window.getSelection().anchorNode;
    const element = at?.nodeType === Node.TEXT_NODE ? at.parentElement : at;
    if (!element || !editor.contains(element)) {
      say('Click in the text whose look you want to copy first.');
      return;
    }
    const style = getComputedStyle(element);
    look = {
      stay,
      on: Object.fromEntries(SWITCHES.map(name => [name, document.queryCommandState(name)])),
      font: style.fontFamily.split(',')[0].replace(/["']/g, '').trim(),
      size: `${Math.round(Number.parseFloat(style.fontSize) * 7.5) / 10}pt`,
      colour: style.color,
      marker: /^rgba\(.*, 0\)$/.test(style.backgroundColor) ? 'transparent' : style.backgroundColor,
      plain: element.closest('[style*="color"]') === null
    };
    markPainter();
    say(stay ? 'Select text to give it this look. Press Escape to stop' : 'Select the text that should get this look');
  }

  const markPainter = () => {
    document.querySelectorAll('[data-notes-painter]').forEach(button => button.setAttribute('aria-pressed', String(look !== null)));
    $('notes-editor').classList.toggle('is-painting', look !== null);
  };

  function dropLook() {
    look = null;
    markPainter();
  }

  function paint() {
    if (!look || window.getSelection().isCollapsed) return;
    SWITCHES.forEach(name => {
      if (document.queryCommandState(name) !== look.on[name]) document.execCommand(name);
    });
    document.execCommand('styleWithCSS', false, true);
    document.execCommand('fontName', false, look.font);
    if (!look.plain) {
      document.execCommand('foreColor', false, look.colour);
      document.execCommand('hiliteColor', false, look.marker);
    }
    document.execCommand('styleWithCSS', false, false);
    rememberNotesSelection();
    applyNotesTextStyle('fontSize', look.size);
    if (!look.stay) dropLook();
  }

  function addPainter(container) {
    const button = window.BrightdeskFrame.tool(container, {
      icon: 'painter',
      caption: 'Format Painter',
      size: 'small',
      pressed: look !== null,
      hint: 'Copy the look of one text to another. Double-click to use it more than once',
      action: () => (look ? dropLook() : takeLook(false))
    });
    button.dataset.notesPainter = 'true';
    button.addEventListener('dblclick', () => takeLook(true));
    preserveNotesSelectionOnControl(button);
  }

  /* ---------- Insert Space ---------- */
  const LINE = 28;

  function insertSpace() {
    if (window.BrightdeskNotesPage.refuse()) return;
    const { make } = window.BrightdeskFrame;
    const editor = $('notes-editor');
    const panel = document.querySelector('.notes-editor-panel').getBoundingClientRect();
    const guide = make('div', { className: 'notes-space-guide' }, [make('i')]);
    Object.assign(guide.style, {
      left: `${panel.left}px`,
      top: `${panel.top}px`,
      width: `${panel.width}px`,
      height: `${panel.height}px`
    });
    const band = guide.firstChild;
    let from = null;
    const show = (top, height) =>
      Object.assign(band.style, {
        top: `${top - panel.top}px`,
        height: `${Math.max(2, height)}px`
      });
    const close = () => {
      guide.remove();
      document.removeEventListener('keydown', onKey, true);
    };
    const onKey = event => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close();
    };
    guide.addEventListener('pointermove', event => show(from ?? event.clientY, from === null ? 2 : event.clientY - from));
    guide.addEventListener('pointerdown', event => {
      from = event.clientY;
      guide.setPointerCapture(event.pointerId);
    });
    guide.addEventListener('pointerup', event => {
      const room = event.clientY - from;
      close();
      if (room >= 8) addSpace(editor, from, room);
    });
    document.addEventListener('keydown', onKey, true);
    document.body.append(guide);
    say('Press where the space should start and drag down. Escape stops');
  }

  function addSpace(editor, from, room) {
    const boxes = notesCanvasBlocks();
    if (boxes.length) {
      boxes
        .filter(box => box.getBoundingClientRect().top >= from)
        .forEach(box => applyNotesCanvasRect(box, window.BrightdeskNotesCanvas.moveRect(readNotesCanvasRect(box), 0, room)));
    } else {
      const next = [...editor.children].find(child => {
        const { top, height } = child.getBoundingClientRect();
        return !child.matches('.notes-part-view') && top + height / 2 >= from;
      });
      const lines = Array.from({ length: Math.max(1, Math.min(60, Math.round(room / LINE))) }, () => {
        const line = document.createElement('p');
        line.append(document.createElement('br'));
        return line;
      });
      if (next) next.before(...lines);
      else editor.append(...lines);
    }
    saveActiveNotesPage();
  }

  /* ---------- screen clipping ---------- */
  async function clipScreen() {
    if (window.BrightdeskNotesPage.refuse()) return;
    if ((activeNotesPage().attachments || []).length >= 20) {
      say('This page already has 20 files. Use another page for the clipping.');
      return;
    }
    let screens;
    try {
      screens = await window.brightdesk.captureScreens();
    } catch (error) {
      say(plain(error));
      return;
    }
    const { make, icon } = window.BrightdeskFrame;
    const box = make('dialog', { className: 'notes-clip' });
    box.setAttribute('aria-label', 'Screen clipping');
    const picture = make('img', { alt: 'Your screen', draggable: false });
    const frame = make('i', { hidden: true });
    const stage = make('div', { className: 'notes-clip-stage' }, [picture, frame]);
    const choose = make(
      'select',
      { hidden: screens.length < 2 },
      screens.map(({ name }, index) => make('option', { value: String(index), text: name }))
    );
    choose.setAttribute('aria-label', 'Screen');
    const show = () => {
      picture.src = `data:image/png;base64,${screens[Number(choose.value) || 0].dataBase64}`;
    };
    choose.addEventListener('change', show);
    const cancel = make('button', { type: 'button', text: 'Cancel' });
    const whole = make('button', {
      type: 'button',
      text: 'Keep the whole screen'
    });
    cancel.addEventListener('click', () => box.close());
    const finish = area => {
      box.close();
      void keepClip(picture, area);
    };
    whole.addEventListener('click', () => finish({ left: 0, top: 0, width: 1, height: 1 }));
    let start = null;
    const spot = event => {
      const edge = picture.getBoundingClientRect();
      const part = (value, low, size) => Math.max(0, Math.min(1, (value - low) / size));
      return [part(event.clientX, edge.left, edge.width), part(event.clientY, edge.top, edge.height)];
    };
    const areaTo = event => {
      const end = spot(event);
      return {
        left: Math.min(start[0], end[0]),
        top: Math.min(start[1], end[1]),
        width: Math.abs(end[0] - start[0]),
        height: Math.abs(end[1] - start[1])
      };
    };
    picture.addEventListener('pointerdown', event => {
      start = spot(event);
      picture.setPointerCapture(event.pointerId);
    });
    picture.addEventListener('pointermove', event => {
      if (!start) return;
      const area = areaTo(event);
      frame.hidden = false;
      Object.entries(area).forEach(([name, value]) => (frame.style[name] = `${value * 100}%`));
    });
    picture.addEventListener('pointerup', event => {
      if (!start) return;
      const area = areaTo(event);
      start = null;
      frame.hidden = true;
      if (area.width > 0.005 && area.height > 0.005) finish(area);
    });
    box.append(make('header', {}, [icon('clip', 18), make('b', { text: 'Drag over the part you want to keep' }), choose, whole, cancel]), stage);
    box.addEventListener('close', () => box.remove());
    document.body.append(box);
    show();
    box.showModal();
  }

  async function keepClip(picture, area) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(picture.naturalWidth * area.width));
    canvas.height = Math.max(1, Math.round(picture.naturalHeight * area.height));
    canvas
      .getContext('2d')
      .drawImage(picture, picture.naturalWidth * area.left, picture.naturalHeight * area.top, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    try {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      const page = activeNotesPage();
      const time = new Date();
      const name = `Screen clipping ${tags.dayText(time)} ${time.toTimeString().slice(0, 8).replace(/:/g, '.')}.png`;
      const file = await window.brightdesk.importNoteAttachment(name, new Uint8Array(await blob.arrayBuffer()));
      page.attachments = [...(page.attachments || []), file];
      window.BrightdeskNotesPartsWindow.insertFile('picture', file);
      renderNotesAttachments();
      void window.BrightdeskNotesWords.readAll();
      say('The clipping is on your page');
    } catch (error) {
      say(`The clipping could not be kept. ${plain(error)}`);
    }
  }

  /* ---------- recordings to text ---------- */
  let writing = false;

  async function writeOut(file) {
    if (writing || window.BrightdeskNotesPage.refuse()) return;
    const { SAMPLE_RATE, createSegmenter, readPhrase } = window.BrightdeskSpeechSegmenter;
    writing = true;
    const page = activeNotesPage();
    const context = new AudioContext({ sampleRate: SAMPLE_RATE });
    try {
      await window.BrightdeskDictation.stop();
      say('Listening to the recording…');
      const { dataBase64 } = await window.brightdesk.readNoteSound(file);
      const bytes = Uint8Array.from(atob(dataBase64), letter => letter.charCodeAt(0));
      const sound = (await context.decodeAudioData(bytes.buffer)).getChannelData(0);
      const phrases = [];
      const segmenter = createSegmenter({
        onPhrase: samples => phrases.push(samples)
      });
      for (let at = 0; at < sound.length; at += 1600) segmenter.push(sound.slice(at, at + 1600));
      segmenter.flush();
      await window.brightdesk.startSpeech();
      const words = [];
      for (const [index, phrase] of phrases.entries()) {
        say(`Writing it out, ${Math.round((index / phrases.length) * 100)}%`);
        const { text } = readPhrase(await window.brightdesk.recogniseSpeech(phrase));
        if (text) words.push(text);
      }
      if (activeNotesPage()?.id !== page.id) {
        say('Writing out stopped because another page was opened.');
        return;
      }
      if (!words.length) {
        say('No words were heard in this recording.');
        return;
      }
      window.BrightdeskProductWindow.addLine(`${file.fileName.replace(/\.[a-z0-9]+$/i, '')}: ${words.join(' ')}`);
      say('The words are on your page. Check them, because some can be wrong');
    } catch (error) {
      console.warn(error);
      say(/speech files are missing/.test(error?.message) ? 'The speech files are missing from this copy.' : 'This recording could not be written out.');
    } finally {
      writing = false;
      await context.close();
      await window.brightdesk.stopSpeech();
    }
  }

  /* ---------- backups ---------- */
  const copyOfAll = () => ({
    docs: { notes: window.BrightdeskNotesLock.saved(state.docs).notes }
  });

  const spoken = id => {
    const [day, time] = id.split(' ');
    return new Date(`${day}T${time.replace(/\./g, ':')}`).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  };

  async function backUp() {
    try {
      await window.brightdesk.backUpNotes(copyOfAll(), false);
      say('Every notebook is backed up on this computer');
      if ($('notes-backup-list')) await listBackups();
    } catch (error) {
      say(`The backup could not be made. ${plain(error)}`);
    }
  }

  async function listBackups() {
    const { make } = window.BrightdeskFrame;
    const backups = await window.brightdesk.listNoteBackups();
    $('notes-backup-list').replaceChildren(
      ...backups.map(({ id }) => {
        const open = make('button', {
          type: 'button',
          text: 'Go back'
        });
        open.addEventListener('click', () => askToOpen(id));
        return make('div', { className: 'notes-backup' }, [make('span', { text: spoken(id) }), open]);
      }),
      ...(backups.length ? [] : [make('p', { text: 'There is no backup yet.' })])
    );
  }

  function askToOpen(id) {
    const { make, dialog } = window.BrightdeskFrame;
    dialog({
      title: 'Go back to this backup?',
      content: [
        make('p', {
          text: `All notebooks become as they were on ${spoken(id)}. The notebooks as they are now are backed up first, so you can return to them.`
        })
      ],
      action: 'Go back',
      onAction: () => void openBackup(id)
    });
  }

  async function openBackup(id) {
    try {
      await window.BrightdeskNotesRecorder.stop();
      saveActiveNotesPage();
      await window.BrightdeskNotesLock.lockQuietly();
      const notes = await window.brightdesk.openNoteBackup(id, copyOfAll());
      const checked = window.BrightdeskNotesService.migrateNotesDocument(notes, { ownerId: 'local-owner' });
      state.docs.notes = checked;
      state.notesSectionGroupId = null;
      window.BrightdeskNotesLock.forget();
      persist();
      window.BrightdeskFrame.forgetHistory();
      renderNotesWorkspace();
      await syncNotesReminders();
      await listBackups();
      say(`Your notebooks are as they were on ${spoken(id)}`);
    } catch (error) {
      say(`The backup could not be opened. ${plain(error)}`);
    }
  }

  // File > Open. A text file becomes a new page. A project takes the place of the notebooks here, so it is checked and
  // the notebooks are backed up before anything changes. If either fails, this throws and the notebooks stay as they are.
  // Answers true when the file is on the page and nothing has to be replaced.
  async function makeRoomFor(data) {
    // A Markdown file comes as plain words too. They are shown as they were written.
    if (data.kind === 'notes' || (data.kind === 'pages' && typeof data.text === 'string' && !data.html)) {
      const notebook = activeNotesNotebook();
      const section = activeNotesSection();
      if (!notebook || !section) throw new Error('Open a notebook section before importing a file.');
      if (window.BrightdeskNotesLock.refuse()) throw new Error('This section is locked. Type its password first.');
      saveActiveNotesPage();
      const page = window.BrightdeskNotesService.createPage(notebook, section.id, {
        title: String(data.title || '').trim().slice(0, 180) || 'Imported page',
        content: String(data.text || '').replace(/^\uFEFF/, ''),
        format: 'text'
      });
      getNotesWorkspace().activePageId = page.id;
      persist();
      renderNotesWorkspace();
      return true;
    }
    if (!data.docs) return false;
    // A project of another Brightdesk product has no notebooks in it.
    if (!data.docs.notes || typeof data.docs.notes !== 'object') throw new Error('This file could not be imported.');
    data.docs.notes = window.BrightdeskNotesService.migrateNotesDocument(data.docs.notes, { ownerId: 'local-owner' });
    await window.BrightdeskNotesRecorder.stop();
    saveActiveNotesPage();
    await window.BrightdeskNotesLock.lockQuietly();
    await window.brightdesk.backUpNotes(copyOfAll(), false);
    return false;
  }

  function buildBackupsPane() {
    const { make } = window.BrightdeskFrame;
    const list = make('div');
    list.id = 'notes-backup-list';
    const now = make('button', {
      type: 'button',
      className: 'secondary',
      text: 'Back up now'
    });
    now.addEventListener('click', () => void backUp());
    return make('div', { className: 'notes-pane-part' }, [
      make('p', {
        className: 'notes-backup-words',
        text: 'Notes makes one backup on each day you use it and keeps the newest ten. They stay on this computer, so copy your work to another place too.'
      }),
      now,
      list
    ]);
  }

  async function showBackups() {
    window.BrightdeskProductWindow.showPane('backups', 'Backups');
    await listBackups();
  }

  function start(addPane) {
    addPane('tags', buildTagsPane());
    addPane('backups', buildBackupsPane());
    const editor = $('notes-editor');
    editor.addEventListener('click', tick);
    editor.addEventListener('mouseup', () => setTimeout(paint));
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && look) dropLook();
    });
    let waiting = null;
    editor.addEventListener('input', () => {
      clearTimeout(waiting);
      waiting = setTimeout(() => void syncNotesReminders(), 5000);
    });
    setTimeout(() => {
      window.brightdesk.backUpNotes(copyOfAll(), true).catch(error => console.warn('The daily backup could not be made.', error));
    }, 8000);
  }

  window.BrightdeskNotesTools = Object.freeze({
    start,
    followUpMenu,
    followUp,
    tagLine,
    findTags,
    addPainter,
    insertSpace,
    clipScreen,
    writeOut,
    backUp,
    showBackups,
    makeRoomFor
  });
})();
