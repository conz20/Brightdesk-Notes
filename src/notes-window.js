// The separate Brightdesk Notes window: ribbon, notebooks and sections, pages, the page itself and a details pane.
(() => {
  'use strict';

  const frame = window.BrightdeskFrame;
  const { make, tool, group, stack, choice, menu, large } = frame;
  const $ = id => document.getElementById(id);
  const press = id => $(id).click();
  const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];
  const FONTS = ['Inter', 'Roboto', 'Open Sans', 'IBM Plex Sans', 'Playfair Display', 'Archivo', 'Geist Mono', 'Carter One'];
  const TEXT_COLOURS = [
    ['Automatic', '#202338'],
    ['Red', '#b3261e'],
    ['Amber', '#9a5b00'],
    ['Green', '#1f6f43'],
    ['Teal', '#0b6480'],
    ['Blue', '#2b52c0'],
    ['Violet', '#7433a8'],
    ['Grey', '#5c5c66']
  ];
  const MARKERS = [
    ['Yellow', '#fff2a8'],
    ['Green', '#c9f2cf'],
    ['Blue', '#cfe4ff'],
    ['Pink', '#ffd6e8'],
    ['Orange', '#ffe0bd'],
    ['None', '#ffffff']
  ];
  const SHAPES = [
    ['rectangle', 'Rectangle'],
    ['ellipse', 'Ellipse'],
    ['triangle', 'Triangle'],
    ['diamond', 'Diamond'],
    ['line', 'Line'],
    ['arrow', 'Arrow']
  ];
  const TABS = [
    ['home', 'Home'],
    ['insert', 'Insert'],
    ['draw', 'Draw'],
    ['history', 'History'],
    ['review', 'Review'],
    ['view', 'View'],
    ['help', 'Help']
  ];
  let pane = null;
  let date = null;
  let sections = null;
  let zoom = 100;

  /* ---------- the font and size at the cursor ---------- */
  function textLook() {
    const editor = $('notes-editor');
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const at = range && editor.contains(range.startContainer) ? range.startContainer : state.notesSelectionRange?.startContainer;
    const element = at?.nodeType === Node.TEXT_NODE ? at.parentElement : at;
    const style = getComputedStyle(element?.isConnected ? element : editor);
    // A font or size chosen with nothing selected is shown until the cursor moves, as Word does.
    const waiting = (typeof notesFormatAtCursorHere === 'function' && notesFormatAtCursorHere())?.styles || {};
    const size = waiting['font-size'];
    return {
      font: (waiting['font-family'] || style.fontFamily).split(',')[0].replace(/["']/g, '').trim(),
      size: size
        ? String(Math.round(Number.parseFloat(size) * (size.endsWith('px') ? 7.5 : 10)) / 10)
        : String(Math.round(Number.parseFloat(style.fontSize) * 7.5) / 10)
    };
  }

  document.addEventListener('selectionchange', () => {
    const node = window.getSelection()?.focusNode;
    if (!node || !$('notes-editor')?.contains(node)) return;
    const font = document.querySelector('#toolbar select[data-font-menu="font"]');
    const size = document.querySelector('#toolbar select[data-font-menu="size"]');
    if (!font || !size) return;
    const look = textLook();
    if (font.value !== look.font) font.value = look.font;
    if (size.value !== look.size) size.value = look.size;
  });

  /* ---------- commands ---------- */
  const showPane = (id, title) => {
    if (id === 'access') state.notesAccessOpen = true;
    pane.show(id, title);
    if (id === 'access') renderNotesPermissions();
  };

  function addTag(html) {
    focusNotesCanvasSelection($('notes-editor'));
    if (!window.getSelection().rangeCount) placeCaretAtEnd();
    document.execCommand('insertHTML', false, html);
    saveActiveNotesPage();
  }

  async function insertTable() {
    const size = await frame.ask('Table size, across by down', '3 x 3', {
      action: 'Insert'
    });
    const [, across, down] = /^\s*(\d{1,2})\s*[x×,]\s*(\d{1,2})\s*$/i.exec(size || '') || [];
    if (!across) {
      if (size !== null) frame.showMessage('Type a size such as 3 x 4.');
      return;
    }
    const row = `<tr>${'<td><br></td>'.repeat(Math.max(1, Math.min(12, Number(across))))}</tr>`;
    addTag(`<table><tbody>${row.repeat(Math.max(1, Math.min(50, Number(down))))}</tbody></table><p><br></p>`);
  }

  function useClipboard(command) {
    focusNotesCanvasSelection($('notes-editor'));
    void window.brightdesk.useClipboard(command);
  }

  function setZoom(value) {
    zoom = Math.max(60, Math.min(200, value));
    $('notes-editor').style.zoom = `${zoom}%`;
    frame.showMessage(`Zoom ${zoom}%`);
  }

  function newPageMenu(button) {
    menu(
      button,
      'New page',
      [
        { caption: 'Templates with pictures…', pick: () => frame.openNew() },
        ...window.BrightdeskNotesPage.templateItems(button),
        ...[...$('notes-page-template').options].map(option => ({
          caption: option.text,
          pick: () => createNotesPage(null, option.value)
        }))
      ],
      'notes-template-menu'
    );
  }

  const pickFrom = (container, caption, id, width = 112) =>
    choice(container, {
      caption,
      width,
      value: $(id).value,
      choices: [...$(id).options].map(option => [option.value, option.text]),
      pick: value => {
        $(id).value = value;
        $(id).dispatchEvent(new Event('change'));
      }
    });

  /* ---------- ribbon ---------- */
  const ribbon = {
    home(toolbar) {
      const clipboard = group(toolbar, 'Clipboard');
      large(clipboard, 'paste', 'Paste', () => useClipboard('paste'));
      const clips = stack(clipboard);
      tool(clips, {
        icon: 'cut',
        caption: 'Cut',
        size: 'small',
        action: () => useClipboard('cut')
      });
      tool(clips, {
        icon: 'copy',
        caption: 'Copy',
        size: 'small',
        action: () => useClipboard('copy')
      });
      window.BrightdeskNotesTools.addPainter(clips);
      const rows = stack(group(toolbar, 'Basic text'), 'bd-rows');
      const top = stack(rows, 'bd-row');
      const look = textLook();
      const font = choice(top, {
        caption: 'Text font',
        width: 150,
        value: look.font,
        choices: [...new Set([look.font, ...FONTS])].map(name => [name, name]),
        pick: value => applyNotesTextStyle('fontName', value)
      });
      const size = choice(top, {
        caption: 'Text size',
        width: 66,
        value: look.size,
        choices: [...new Set([look.size, ...SIZES.map(String)])].map(value => [value, value]),
        pick: value => applyNotesTextStyle('fontSize', `${value}pt`)
      });
      // The shared font list finds its menus by this name, because their labels change with the language.
      font.dataset.fontMenu = 'font';
      size.dataset.fontMenu = 'size';
      preserveNotesSelectionOnControl(font);
      preserveNotesSelectionOnControl(size);
      tool(top, {
        icon: 'bullets',
        caption: 'Bullets',
        action: () => formatNote('insertUnorderedList')
      });
      tool(top, {
        icon: 'numbering',
        caption: 'Numbering',
        action: () => formatNote('insertOrderedList')
      });
      tool(top, {
        icon: 'outdent',
        caption: 'Decrease indent',
        action: () => formatNotesParagraph('outdent')
      });
      tool(top, {
        icon: 'indent',
        caption: 'Increase indent',
        action: () => formatNotesParagraph('indent')
      });
      tool(top, {
        icon: 'alignLeft',
        caption: 'Align left',
        action: () => formatNotesParagraph('justifyLeft')
      });
      tool(top, {
        icon: 'alignCentre',
        caption: 'Centre',
        action: () => formatNotesParagraph('justifyCenter')
      });
      tool(top, {
        icon: 'alignRight',
        caption: 'Align right',
        action: () => formatNotesParagraph('justifyRight')
      });
      const low = stack(rows, 'bd-row');
      tool(low, {
        mark: 'B',
        markClass: 'is-bold',
        caption: 'Bold',
        action: () => formatNote('bold')
      });
      tool(low, {
        mark: 'I',
        markClass: 'is-italic',
        caption: 'Italic',
        action: () => formatNote('italic')
      });
      tool(low, {
        mark: 'U',
        markClass: 'is-underline',
        caption: 'Underline',
        action: () => formatNote('underline')
      });
      tool(low, {
        mark: 'ab',
        markClass: 'is-struck',
        caption: 'Strikethrough',
        action: () => formatNote('strikeThrough')
      });
      tool(low, {
        mark: 'x₂',
        caption: 'Subscript',
        action: () => formatNote('subscript')
      });
      tool(low, {
        mark: 'x²',
        caption: 'Superscript',
        action: () => formatNote('superscript')
      });
      const paint = (caption, list, command) => button =>
        menu(
          button,
          caption,
          list.map(([name, value]) => ({
            caption: name,
            swatch: value,
            pick: () => applyNotesTextStyle(command, value)
          }))
        );
      [
        tool(low, {
          icon: 'painter',
          caption: 'Highlight',
          menu: true,
          action: paint('Highlight', MARKERS, 'hiliteColor')
        }),
        tool(low, {
          mark: 'A',
          markClass: 'is-coloured',
          caption: 'Text colour',
          menu: true,
          action: paint('Text colour', TEXT_COLOURS, 'foreColor')
        })
      ].forEach(preserveNotesSelectionOnControl);
      const styles = stack(group(toolbar, 'Styles'));
      [
        ['Heading 1', 'H1'],
        ['Heading 2', 'H2'],
        ['Normal', 'P']
      ].forEach(([caption, tag]) =>
        tool(styles, {
          caption,
          size: 'small',
          action: () => formatNote('formatBlock', tag)
        }).classList.add(`notes-style-${tag.toLowerCase()}`)
      );
      const moreStyles = stack(styles.parentElement);
      preserveNotesSelectionOnControl(
        tool(moreStyles, { icon: 'dropCap', caption: 'More styles', size: 'small', menu: true, action: window.BrightdeskNotesPage.stylesMenu })
      );
      tool(moreStyles, { icon: 'eraser', caption: 'Clear formatting', size: 'small', action: window.BrightdeskNotesPage.clearFormatting });
      tool(moreStyles, { icon: 'paste', caption: 'Paste text only', size: 'small', action: window.BrightdeskNotesPage.pasteText });
      const tags = stack(group(toolbar, 'Tags'));
      tool(tags, {
        icon: 'check',
        caption: 'To Do',
        size: 'small',
        action: () => window.BrightdeskNotesTools.tagLine('')
      });
      tool(tags, {
        icon: 'star',
        caption: 'Important',
        size: 'small',
        action: () => addTag('<b>★&nbsp;</b>')
      });
      tool(tags, {
        icon: 'list',
        caption: 'Question',
        size: 'small',
        action: () => addTag('<b>?&nbsp;</b>')
      });
      const follow = stack(tags.parentElement);
      tool(follow, { icon: 'calendar', caption: 'Follow up', size: 'small', menu: true, action: window.BrightdeskNotesTools.followUpMenu });
      tool(follow, { icon: 'find', caption: 'Find tags', size: 'small', action: window.BrightdeskNotesTools.findTags });
      tool(follow, { icon: 'star', caption: 'More tags', size: 'small', menu: true, action: window.BrightdeskNotesPage.tagsMenu });
      const find = group(toolbar, 'Find');
      large(find, 'find', 'Find', () => $('notes-search').focus());
      large(find, 'page', 'Find on page', window.BrightdeskNotesFind.open);
      window.BrightdeskDictation.addTool(group(toolbar, 'Voice'));
    },
    insert(toolbar) {
      const pages = group(toolbar, 'Pages');
      large(pages, 'page', 'New page', newPageMenu, { menu: true });
      large(pages, 'plus', 'New section', () => void createNotesSection());
      const tables = group(toolbar, 'Tables');
      large(tables, 'table', 'Table', () => void insertTable());
      large(tables, 'sheet', 'Spreadsheet', window.BrightdeskNotesPartsWindow.insertSheet, { hint: 'A small sheet in the page that works out formulas' });
      const files = group(toolbar, 'Files');
      large(files, 'emailFile', 'File', () => press('notes-attach-file'), {
        hint: 'Attach a file to this page'
      });
      large(files, 'printout', 'File printout', () => void window.BrightdeskNotesExtras.addPrintout(), {
        hint: 'Show the pages of a PDF, Word, Excel or text file on this page'
      });
      large(files, 'clip', 'Screen clipping', () => void window.BrightdeskNotesTools.clipScreen(), {
        hint: 'Put a part of your screen into this page'
      });
      window.BrightdeskNotesRecorder.addTool(group(toolbar, 'Recording'));
      const links = group(toolbar, 'Links');
      large(links, 'link', 'Link', () => void insertNotesLink());
      large(links, 'contents', 'Page link', () => void insertNotesPageLink());
      const more = group(toolbar, 'Symbols & diagrams');
      large(more, 'function', 'Equation', insertNotesEquation);
      large(more, 'symbol', 'Symbols', window.BrightdeskNotesPage.chooseSymbol);
      large(more, 'groupItems', 'Diagram', () => void insertNotesDiagram());
      large(more, 'sticker', 'Stickers', window.BrightdeskNotesExtras.chooseSticker);
      const small = stack(group(toolbar, 'Page parts'));
      tool(small, {
        icon: 'calendar',
        caption: 'Date',
        size: 'small',
        action: () => insertNoteText(new Date().toLocaleDateString())
      });
      const dates = stack(small.parentElement);
      tool(dates, { mark: '◷', caption: 'Date and time', size: 'small', menu: true, action: window.BrightdeskNotesPage.dateMenu });
      tool(dates, { icon: 'grid', caption: 'Calendar', size: 'small', action: window.BrightdeskNotesPage.chooseCalendar });
      tool(small, {
        icon: 'line',
        caption: 'Divider',
        size: 'small',
        action: () => insertNoteText('\n\n---\n\n')
      });
      tool(small, {
        icon: 'textBox',
        caption: 'Text box',
        size: 'small',
        action: addNotesCanvasBlock
      });
      tool(stack(small.parentElement), { icon: 'space', caption: 'Insert space', size: 'small', action: window.BrightdeskNotesTools.insertSpace });
      if (notesCanvasBlocks().length) large(group(toolbar, 'Layout'), 'list', 'Back to plain text', returnNotesCanvasToFlow);
    },
    history(toolbar) {
      const versions = group(toolbar, 'Versions');
      large(versions, 'save', 'Save version', () => {
        press('notes-save-version');
        showPane('versions', 'Page versions');
      });
      large(versions, 'speak', 'Page versions', () => showPane('versions', 'Page versions'));
      const backups = group(toolbar, 'Backups');
      large(backups, 'save', 'Back up now', () => void window.BrightdeskNotesTools.backUp(), { hint: 'Keep a dated copy of every notebook on this computer' });
      large(backups, 'calendar', 'Backups', () => void window.BrightdeskNotesTools.showBackups());
      large(group(toolbar, 'Recycle bin'), 'trash', 'Recycle bin', () => {
        $('notes-recycle-panel').open = !$('notes-recycle-panel').open;
        $('notes-recycle-panel').scrollIntoView({ block: 'nearest' });
      });
    },
    review(toolbar) {
      const page = $('notes-editor');
      const proofing = group(toolbar, 'Proofing');
      large(
        proofing,
        'proofing',
        'Spell check',
        button => {
          page.spellcheck = !page.spellcheck;
          button.setAttribute('aria-pressed', String(page.spellcheck));
        },
        { pressed: page.spellcheck }
      );
      if (state.installedDictionaries.length) large(proofing, 'find', 'Check with dictionary', () => void checkCurrentDocumentSpelling());
      large(proofing, 'book', 'Thesaurus', window.BrightdeskNotesThesaurus.show, { hint: 'Find English words with a similar meaning' });
      large(proofing, 'count', 'Word count', () => {
        const count = currentDocumentText().trim().match(/\S+/g)?.length || 0;
        frame.showMessage(`${count} word${count === 1 ? '' : 's'} on this page`);
      });
      const language = group(toolbar, 'Language');
      large(language, 'language', 'Languages', () => press('manage-languages'));
      window.BrightdeskNotesCaptions.addTool(language);
      large(proofing, 'accessibility', 'Check accessibility', window.BrightdeskNotesPage.checkAccessibility);
      const details = group(toolbar, 'Page');
      large(details, 'lock', activeNotesPage()?.locked ? 'Unlock page' : 'Lock page', window.BrightdeskNotesPage.toggleLock);
      large(details, 'list', 'Details', () => showPane('details', 'Page details'), { hint: 'Tags, reminder, files and links to this page' });
      large(details, 'link', 'Linked notes', window.BrightdeskNotesLinked.show, { hint: 'Link each paragraph you write to what you are reading' });
      large(details, 'people', 'Access', () => showPane('access', 'Access'), {
        hint: 'Who should have access when you choose to share'
      });
      window.BrightdeskNotesLock.addTools(toolbar);
      const share = group(toolbar, 'Email');
      large(share, 'email', 'Email page', () => void frame.email(false));
      large(share, 'emailFile', 'Email as PDF', () => void frame.email(true));
    },
    view(toolbar) {
      frame.addAppearance(toolbar);
      window.BrightdeskNotesPage.addColours(toolbar);
      const reading = group(toolbar, 'Reading');
      large(reading, 'speak', 'Read aloud', () => void window.BrightdeskNotesReaderWindow.readAloud(), {
        hint: 'Reads the page with a voice of this computer, from the cursor or only what is selected'
      });
      large(reading, 'book', 'Immersive Reader', () => void window.BrightdeskNotesReaderWindow.openReader(), {
        hint: 'A calm view with large text, line focus and syllables'
      });
      const pages = group(toolbar, 'Pages');
      const steps = stack(pages);
      tool(steps, { icon: 'readBack', caption: 'Back', size: 'small', action: () => window.BrightdeskNotesPage.travel(-1) });
      tool(steps, { icon: 'readNext', caption: 'Forward', size: 'small', action: () => window.BrightdeskNotesPage.travel(1) });
      const jumps = stack(pages);
      tool(jumps, { icon: 'calendar', caption: 'Recent edits', size: 'small', action: window.BrightdeskNotesPage.showRecent });
      tool(jumps, { icon: 'book', caption: 'Switch notebook', size: 'small', action: window.BrightdeskNotesPage.switchNotebook });
      const setup = group(toolbar, 'Page setup');
      large(setup, 'ruledPaper', 'Rule lines', window.BrightdeskNotesExtras.paperMenu, { menu: true, hint: 'Lines or a grid on this page' });
      const columns = large(setup, 'board', 'Columns', window.BrightdeskNotesPage.columnsMenu, { menu: true });
      columns.querySelector('svg').innerHTML = '<path d="M4 5h6.5M4 9h6.5M4 13h6.5M4 17h4M13.5 5H20M13.5 9H20M13.5 13H20M13.5 17h4"/>';
      const paper = stack(setup);
      pickFrom(paper, 'Page colour', 'notes-page-background');
      pickFrom(paper, 'Paper pattern', 'notes-page-pattern');
      const direction = stack(setup);
      tool(direction, { icon: 'alignLeft', caption: 'Left to right', size: 'small', action: () => window.BrightdeskNotesPage.setDirection('ltr') });
      tool(direction, { icon: 'alignRight', caption: 'Right to left', size: 'small', action: () => window.BrightdeskNotesPage.setDirection('rtl') });
      const size = group(toolbar, 'Zoom');
      large(size, 'zoomOut', 'Zoom out', () => setZoom(zoom - 10));
      large(size, 'zoomFit', '100%', () => setZoom(100));
      large(size, 'zoomIn', 'Zoom in', () => setZoom(zoom + 10));
      large(group(toolbar, 'Organise'), 'board', 'Organise', () => showPane('organise', 'Organise'), {
        hint: 'Move, colour and rename notebooks, sections and pages'
      });
      const look = stack(group(toolbar, 'Window'));
      tool(look, {
        icon: 'dock',
        caption: 'Dock to side',
        size: 'small',
        action: window.BrightdeskNotesExtras.dock,
        hint: 'A small Notes window at the side of the screen, in front of other programs'
      });
      tool(look, {
        icon: 'page',
        caption: 'Page in new window',
        size: 'small',
        action: () => void window.BrightdeskNotesPageWindow.show(),
        hint: 'Opens this page in a small window of its own. Changes show in both windows'
      });
      tool(look, {
        icon: 'list',
        caption: 'Ribbon commands',
        size: 'small',
        action: window.BrightdeskNotesRibbon.show,
        hint: 'Choose which commands the ribbon shows'
      });
      large(group(toolbar, 'Source'), 'contents', 'Page source', () => press('notes-view-source'));
    },
    table: toolbar => window.BrightdeskNotesTableTools.addTab(toolbar),
    help(toolbar) {
      frame.addHelpTab(toolbar, 'Brightdesk Notes', 'Your notebooks stay on this device.');
    }
  };

  // The drawing tools already existed, so they are kept and only given the new look.
  function arrangeDrawTab(toolbar) {
    window.BrightdeskNotesWords.addTools(toolbar);
    window.BrightdeskNotesPage.addPens(toolbar);
    const draw = frame.group(toolbar, 'Draw');
    frame.large(draw, 'ruler', 'Ruler', window.BrightdeskNotesRuler.toggle, {
      hint: 'Draw along the edge of the ruler for a straight line',
      pressed: window.BrightdeskNotesRuler.isOpen()
    });
    frame.large(draw, 'play', 'Replay', window.BrightdeskNotesPage.replay);
    toolbar.querySelectorAll('.ribbon-group').forEach(box => box.classList.add('bd-group'));
    toolbar.querySelectorAll('.ribbon-group-label').forEach(label => {
      label.classList.add('bd-group-label');
      if (label.textContent === 'common.tools') label.textContent = 'Tools';
    });
    toolbar.querySelectorAll('.tool:not(.bd-tool)').forEach(button => {
      const caption = button.textContent;
      const shape = SHAPES.find(([, name]) => name === caption)?.[0];
      const icon =
        { Draw: 'painter', 'Close drawing': 'close' }[caption] || (['rectangle', 'ellipse', 'triangle', 'arrow', 'line'].includes(shape) ? shape : null);
      button.classList.add('bd-tool', 'bd-tool-small');
      if (icon) button.prepend(frame.icon(icon, 17));
      if (['Draw', 'Close drawing'].includes(caption)) button.addEventListener('click', () => renderToolbar());
    });
    window.BrightdeskNotesRibbon.apply(toolbar, 'draw');
  }

  /* ---------- screen ---------- */
  function arrange() {
    const page = activeNotesPage();
    if (!page) return;
    document.querySelectorAll('#notes-wrap :is(.notes-nav-item, .notes-section-tab)').forEach(item => item.classList.add('bd-side-item'));
    window.BrightdeskNotesPick.show();
    window.BrightdeskNotesLinked.follow();
    window.BrightdeskNotesMoments.follow();
    sections.arrange(getNotesWorkspace(), activeNotesNotebook(), activeNotesSection());
    $('notes-section-group-list').hidden = !(activeNotesNotebook().sectionGroups || []).length;
    const changed = new Date(page.updatedAt || page.createdAt || Date.now());
    date.replaceChildren(
      make('span', {
        text: changed.toLocaleDateString(undefined, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        })
      }),
      make('span', {
        text: changed.toLocaleTimeString(undefined, {
          hour: 'numeric',
          minute: '2-digit'
        })
      })
    );
    // New pages are plain paper, so they follow light and dark. A colour the person chose stays.
    $('notes-editor').classList.toggle('is-plain', (page.backgroundColor || '#ffffff') === '#ffffff');
    document.querySelector('.notes-editor-panel').classList.toggle('is-drawing', state.notesInkOpen === true);
    window.BrightdeskNotesLock.arrange();
    window.BrightdeskNotesReaderWindow.check();
    window.BrightdeskNotesPage.arrange(page);
    if (state.ribbonTab === 'view') renderToolbar();
  }

  // Adds lines below what is already on the page, wherever the cursor is.
  function addLine(text) {
    const place = notesCanvasBlocks().at(-1)?.querySelector('[contenteditable="true"]') || $('notes-editor');
    place.append(...text.split('\n').map(line => make('p', { text: line })));
    saveActiveNotesPage();
  }

  function placeCaretAtEnd() {
    const selection = window.getSelection();
    selection.selectAllChildren($('notes-editor'));
    selection.collapseToEnd();
  }

  function buildPane() {
    const part = (...content) => make('div', { className: 'notes-pane-part' }, content);
    const field = (text, ...content) => make('div', { className: 'notes-pane-field' }, [make('strong', { text }), ...content]);
    pane.add(
      'details',
      part(
        document.querySelector('.notes-tags-field'),
        document.querySelector('.notes-reminder-field'),
        document.querySelector('.notes-attachments-panel'),
        document.querySelector('.notes-backlinks-panel')
      )
    );
    pane.add('versions', part(document.querySelector('.notes-versions-panel')));
    pane.add('access', part($('notes-permissions-panel')));
    pane.add(
      'organise',
      part(
        field(
          'This page',
          $('notes-toggle-page-pin'),
          $('notes-add-subpage'),
          $('notes-move-page-up'),
          $('notes-move-page-down'),
          $('notes-move-page-section'),
          $('notes-move-page-parent'),
          $('notes-move-page')
        ),
        field(
          'This section',
          $('notes-rename-section'),
          $('notes-section-color'),
          $('notes-move-section-up'),
          $('notes-move-section-down'),
          $('notes-move-section-group'),
          $('notes-move-section'),
          $('notes-move-section-notebook'),
          $('notes-move-section-to-notebook')
        ),
        field('Section groups', $('notes-add-section-group'), $('notes-rename-section-group'), $('notes-delete-section-group')),
        field('This notebook', $('notes-notebook-color'), $('notes-move-notebook-up'), $('notes-move-notebook-down'))
      )
    );
    $('notes-move-section-up').textContent = 'Move section up';
    $('notes-move-section-down').textContent = 'Move section down';
    $('notes-add-section-group').textContent = 'New section group';
    // Two buttons had the same words, so each one now says where the section goes.
    $('notes-move-section').textContent = 'Move section to this group';
    $('notes-move-section-to-notebook').textContent = 'Move section to this notebook';
    $('notes-add-section-group').classList.add('secondary');
    const keep = make(
      'div',
      { className: 'notes-busy' },
      ['notes-cancel-onenote-export', 'notes-cancel-notecraft-import', 'notes-cancel-onenote', 'notes-cancel-joplin-import'].map($)
    );
    $('workspace').append(keep);
  }

  function buildColumns(panel) {
    const side = panel.querySelector('.notes-sidebar');
    side.classList.add('bd-side');
    const heading = (text, id, caption) => {
      const button = $(id);
      button.replaceChildren(frame.icon('plus', 15));
      button.title = caption;
      return make('div', { className: 'notes-heading' }, [make('span', { text }), button]);
    };
    const add = make('button', { type: 'button', className: 'notes-add-page' }, [frame.icon('plus', 17), 'Add page']);
    add.addEventListener('click', () => void createNotesPage(null, 'section'));
    const pages = make('div', { className: 'notes-pages bd-side' }, [add, $('notes-page-list'), $('notes-recycle-panel')]);
    pages.setAttribute('role', 'group');
    pages.setAttribute('aria-label', 'Pages');
    $('notes-add-section').removeAttribute('data-i18n-aria-label');
    const search = $('notes-search');
    // The File menu presses these buttons. They move out before the list is emptied, or they would be gone.
    const store = make('div', { hidden: true }, [
      search,
      $('notes-page-template'),
      $('notes-add-page'),
      ...[
        'notes-import-joplin',
        'notes-import-onenote',
        'notes-preview-onenote-export',
        'notes-export-onenote',
        'notes-import-notecraft',
        'notes-export-notecraft',
        'notes-import-markdown',
        'notes-markdown-file',
        'notes-joplin-file',
        'notes-delete-page',
        'notes-view-source',
        'notes-export-markdown',
        'notes-manage-access',
        'notes-page-background',
        'notes-page-pattern'
      ].map($)
    ]);
    panel.append(store);
    side.replaceChildren(
      heading('Notebooks', 'notes-add-notebook', 'New notebook'),
      $('notes-notebook-list'),
      heading('Sections', 'notes-add-section', 'New section'),
      $('notes-section-group-list'),
      $('notes-section-list')
    );
    side.after(pages);
    const remove = make(
      'button',
      {
        type: 'button',
        className: 'notes-delete-page',
        title: 'Move this page to the recycle bin'
      },
      [frame.icon('trash', 16)]
    );
    remove.setAttribute('aria-label', 'Move this page to the recycle bin');
    remove.addEventListener('click', () => press('notes-delete-page'));
    date = make('div', { className: 'notes-date' });
    panel
      .querySelector('.notes-page-header')
      .replaceChildren(make('div', { className: 'notes-title-row' }, [$('notes-page-title'), remove]), date, $('notes-location-label'));
  }

  const words = () => {
    const copy = $('notes-editor').cloneNode(true);
    // A sheet is sent with its results. A picture or video leaves only its name.
    copy.querySelectorAll('.notes-part-view.is-sheet').forEach(view => view.removeAttribute('data-notes-diagram-render'));
    copy.querySelectorAll('pre.notes-part[data-notes-part="sheet"], .notes-part-tools').forEach(node => node.remove());
    copy.querySelectorAll('pre.notes-part').forEach(node => (node.textContent = `[${node.textContent.split('\n')[1]}]`));
    copy.querySelectorAll('[data-notes-canvas-ui="1"], [data-notes-diagram-render="1"]').forEach(node => node.remove());
    copy.querySelectorAll('p, div, li, h1, h2, h3, h4, h5, h6, tr, blockquote, pre, br').forEach(node => node.after('\n'));
    copy.querySelectorAll('td, th').forEach(node => node.after('\t'));
    return copy.textContent
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  };

  let printScope = null;

  // A section or a notebook is drawn page by page, exactly as each page looks when it is open.
  function printed() {
    if (printScope !== 'section' && printScope !== 'notebook') return printedPage();
    const workspace = getNotesWorkspace();
    const { activeSectionId, activePageId } = workspace;
    const sections = printScope === 'section' ? [activeNotesSection()] : activeNotesNotebook().sections;
    const show = (sectionId, pageId) => {
      workspace.activeSectionId = sectionId;
      workspace.activePageId = pageId;
      renderNotesWorkspace();
    };
    try {
      return sections
        .filter(section => !window.BrightdeskNotesLock.isLocked(section))
        .flatMap(section => section.pages.map(page => [section.id, page.id]))
        .map(([sectionId, pageId], index) => {
          show(sectionId, pageId);
          const paper = make('section', {}, printedPage());
          if (index) paper.style.breakBefore = 'page';
          return paper;
        });
    } finally {
      show(activeSectionId, activePageId);
    }
  }

  function printedPage() {
    const copy = $('notes-editor').cloneNode(true);
    copy.removeAttribute('id');
    copy.removeAttribute('contenteditable');
    copy.style.removeProperty('zoom');
    copy.querySelectorAll('[data-notes-canvas-ui="1"], pre.notes-part, .notes-part-tools, .notes-part-view video').forEach(node => node.remove());
    copy.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
    const ink = $('notes-ink-canvas');
    const page = [make('h1', { text: $('notes-page-title').value }), copy];
    if (activeNotesPage()?.inkStrokes?.length) {
      const open = state.notesInkOpen;
      if (!open) {
        state.notesInkOpen = true;
        renderNotesInk();
      }
      page.push(
        make('img', {
          src: ink.toDataURL('image/png'),
          alt: '',
          className: 'notes-printed-ink'
        })
      );
      if (!open) {
        state.notesInkOpen = false;
        renderNotesInk();
      }
    }
    return page;
  }

  // Looking at another page is not a change to save.
  const PLACES = new Set(['activeNotebookId', 'activeSectionId', 'activePageId', 'updatedAt', 'text', 'words']);
  const read = () => JSON.stringify(window.BrightdeskNotesLock.saved(state.docs), (key, value) => (PLACES.has(key) ? undefined : value));

  function start() {
    const panel = $('notes-wrap');
    document.documentElement.classList.remove('is-product-window');
    panel.classList.add('bd-panel', 'notes-window');
    pane = frame.addPane(panel);
    buildPane();
    window.BrightdeskNotesTools.start((id, part) => pane.add(id, part));
    window.BrightdeskNotesPage.start((id, part) => pane.add(id, part));
    window.BrightdeskNotesLinked.start((id, part) => pane.add(id, part));
    window.BrightdeskNotesThesaurus.start((id, part) => pane.add(id, part));
    window.BrightdeskNotesPageWindow.start();
    buildColumns(panel);
    const choose = id => value => {
      const list = $(id);
      list.value = value;
      list.dispatchEvent(new Event('change'));
    };
    const organise = () => showPane('organise', 'Organise');
    const focusName = id => () => {
      $(id).focus();
      $(id).select();
    };
    sections = window.BrightdeskNotesSectionTabs.start({
      frame,
      commands: {
        newPage: () => void createNotesPage(null, 'section'),
        newSubpage: () => press('notes-add-subpage'),
        newSection: () => void createNotesSection(),
        newSectionGroup: () => void createNotesSectionGroup(),
        newNotebook: () => void createNotesNotebook(),
        openNotebook: () => press('notes-import-notecraft'),
        renameNotebook: focusName('doc-title'),
        renameSection: () => void renameNotesSection(),
        renamePage: focusName('notes-page-title'),
        movePageUp: () => reorderNotesPage(-1),
        movePageDown: () => reorderNotesPage(1),
        deletePage: () => press('notes-delete-page'),
        selectPage: window.BrightdeskNotesPick.begin,
        duplicatePage: () => void window.BrightdeskNotesPage.duplicate('page'),
        duplicateSection: () => void window.BrightdeskNotesPage.duplicate('section'),
        copyPageLink: window.BrightdeskNotesPage.copyLink,
        makeSubpage: () => window.BrightdeskNotesPage.changeLevel(true),
        raisePage: () => window.BrightdeskNotesPage.changeLevel(false),
        sectionTemplate: window.BrightdeskNotesPage.chooseSectionTemplate,
        deleteSection: () => void deleteNotesSection(),
        deleteNotebook: () => void deleteNotesNotebook(),
        colourNotebook: choose('notes-notebook-color'),
        colourSection: choose('notes-section-color'),
        organise,
        password: window.BrightdeskNotesLock.setPassword,
        mergeSection: window.BrightdeskNotesExtras.mergeSection,
        email: () => void frame.email(false),
        search: () => $('notes-search').focus(),
        toDo: () => window.BrightdeskNotesTools.tagLine(''),
        important: () => addTag('<b>★&nbsp;</b>'),
        question: () => addTag('<b>?&nbsp;</b>'),
        heading1: () => formatNote('formatBlock', 'H1'),
        heading2: () => formatNote('formatBlock', 'H2'),
        normal: () => formatNote('formatBlock', 'P')
      }
    });
    const editor = $('notes-editor');
    startNotesMiniToolbar(editor);
    frame.start({
      id: 'notes',
      searchBox: 'notes-search',
      exportCaption: 'Save this page as a file…',
      openItems: [
        ['OneNote notebook', 'Bring in a notebook from OneNote', 'notes-import-onenote'],
        ['Notebook folder', 'Open a notebook saved as a folder', 'notes-import-notecraft'],
        ['Joplin notebook', 'Bring in a notebook from Joplin', 'notes-import-joplin'],
        ['Text or Markdown file', 'Make a page from a text file', 'notes-import-markdown']
      ]
        .map(([caption, note, id]) => ({ caption, note, pick: () => press(id) }))
        .concat({
          caption: 'Folder of Markdown notes',
          note: 'Bring in an Obsidian vault or another folder of notes',
          pick: () => void window.BrightdeskNotesPage.importFolder()
        }),
      exportItems: [
        ['Markdown page', 'Saves this page as a Markdown file.', 'notes-export-markdown'],
        ['Notebook folder', 'Saves the whole notebook as a folder of pages and files.', 'notes-export-notecraft'],
        ['Copy for OneNote', 'Makes a copy of the notebook that OneNote can open.', 'notes-export-onenote'],
        ['Preview the OneNote copy', 'Shows what the copy will look like before it is made.', 'notes-preview-onenote-export']
      ].map(([caption, about, id]) => ({ caption, about, drawing: 'file', pick: () => press(id) })),
      create: [
        { caption: 'New page', pick: () => void createNotesPage(null, 'blank') },
        { caption: 'New section', about: 'In this notebook', picture: 'new-section', pick: () => void createNotesSection() },
        { caption: 'New notebook', about: 'With its own sections', picture: 'new-notebook', pick: () => void createNotesNotebook() }
      ],
      templates: {
        items: window.BrightdeskNotesReadyPages.items,
        open: id => void createNotesPage(null, id),
        shape: '15 / 13',
        width: 190,
        // Templates someone imported. A Word template becomes a new page in the open notebook.
        own: window.brightdesk.templates && {
          list: () => window.brightdesk.templates.list(),
          import: () => window.brightdesk.templates.import(),
          open: async id => createNotesPageFromImport(await window.brightdesk.templates.open(id)),
          preview: id => window.brightdesk.templates.preview(id),
          remove: id => window.brightdesk.templates.remove(id),
          findOnline: () => window.brightdesk.templates.findOnline()
        }
      },
      scopes: [
        { id: 'page', caption: 'Print current page', note: 'Only the page that is open', drawing: 'onePage' },
        { id: 'section', caption: 'Print current section', note: 'Every page in this section' },
        { id: 'notebook', caption: 'Print current notebook', note: 'Every section in this notebook' }
      ],
      chooseScope: id => {
        printScope = id;
        const sections = id === 'notebook' ? activeNotesNotebook().sections : [activeNotesSection()];
        void window.BrightdeskNotesPartsWindow.prepare(sections.flatMap(section => section.pages));
      },
      facts: () => [
        ['Notebook', activeNotesNotebook()?.title || ''],
        ['Section', activeNotesSection()?.title || ''],
        ['Pages in this notebook', String(activeNotesNotebook()?.sections.reduce((sum, section) => sum + section.pages.length, 0) || 0)]
      ],
      read,
      snapshot: () => JSON.stringify(state.docs),
      write: storeDocuments,
      restore: text => {
        const typing = document.activeElement === editor;
        state.docs = JSON.parse(text);
        renderNotesWorkspace();
        if (typing) {
          editor.focus();
          placeCaretAtEnd();
        }
      },
      isBusy: window.BrightdeskNotesRecorder.isOn,
      finishWork: () => window.BrightdeskNotesRecorder.stop(),
      subject: () => $('notes-page-title').value || 'Note',
      emailText: words,
      printed,
      tabs: () => window.BrightdeskProductWindow.tabs,
      currentTab: () => state.ribbonTab,
      openTab: id => {
        state.ribbonTab = id;
        renderToolbar();
      },
      renderRibbon: () => renderToolbar()
    });
    window.BrightdeskNotesLock.start();
    window.BrightdeskNotesWords.start();
    window.BrightdeskNotesReaderWindow.start();
    // Undo and Redo in the page use the same steps as the buttons, so they never disagree.
    editor.addEventListener('keydown', event => {
      const key = event.key.toLowerCase();
      if (!(event.ctrlKey || event.metaKey) || (key !== 'z' && key !== 'y')) return;
      event.preventDefault();
      event.stopPropagation();
      document.querySelector(`.bd-quick [aria-label="${key === 'y' || event.shiftKey ? 'Redo' : 'Undo'}"]`).click();
    });
  }

  // The small formatting bar over text selected with the mouse, as in OneNote. Its buttons are the Home
  // ribbon's own commands, so the bar and the ribbon always do the same thing.
  function startNotesMiniToolbar(editor) {
    const mini = window.BrightdeskMiniToolbar;
    if (!mini) return;
    const paint = (caption, list, command) => button =>
      menu(
        button,
        caption,
        list.map(([name, value]) => ({ caption: name, swatch: value, pick: () => applyNotesTextStyle(command, value) }))
      );
    mini.start({
      editor,
      fill: bar => {
        tool(bar, { mark: 'B', markClass: 'is-bold', caption: 'Bold', action: () => formatNote('bold') });
        tool(bar, { mark: 'I', markClass: 'is-italic', caption: 'Italic', action: () => formatNote('italic') });
        tool(bar, { mark: 'U', markClass: 'is-underline', caption: 'Underline', action: () => formatNote('underline') });
        [
          tool(bar, { icon: 'painter', caption: 'Highlight', menu: true, action: paint('Highlight', MARKERS, 'hiliteColor') }),
          tool(bar, { mark: 'A', markClass: 'is-coloured', caption: 'Text colour', menu: true, action: paint('Text colour', TEXT_COLOURS, 'foreColor') })
        ].forEach(preserveNotesSelectionOnControl);
        tool(bar, { icon: 'bullets', caption: 'Bullets', action: () => formatNote('insertUnorderedList') });
        tool(bar, { icon: 'numbering', caption: 'Numbering', action: () => formatNote('insertOrderedList') });
        tool(bar, { icon: 'outdent', caption: 'Decrease indent', action: () => formatNotesParagraph('outdent') });
        tool(bar, { icon: 'indent', caption: 'Increase indent', action: () => formatNotesParagraph('indent') });
      }
    });
  }

  window.BrightdeskProductWindow = Object.freeze({
    start,
    arrange,
    arrangeDrawTab,
    addLine,
    showPane,
    showDetails: () => showPane('details', 'Page details'),
    // Table tools is only there while the cursor is in a table.
    get tabs() {
      return window.BrightdeskNotesTableTools.isOpen() ? [...TABS.slice(0, -1), ['table', 'Table tools'], TABS.at(-1)] : TABS;
    },
    renderRibbon(toolbar, tab) {
      (ribbon[tab] || ribbon.home)(toolbar);
      window.BrightdeskNotesRibbon.apply(toolbar, tab);
    }
  });
})();
