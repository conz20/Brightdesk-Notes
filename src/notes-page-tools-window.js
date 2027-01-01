// Page tools: styles, sums, symbols, calendars, more tags, own templates, copies, page lock, text direction,
// going back and forward, recent edits, the accessibility check, ink replay and folders of Markdown notes.
(() => {
  'use strict';

  const rules = window.BrightdeskNotesPageTools;
  const service = window.BrightdeskNotesService;
  const OWNER = 'local-owner';
  const editor = () => $('notes-editor');
  const say = words => window.BrightdeskFrame.showMessage(words);
  const plain = error => String(error?.message || error).replace(/^Error invoking remote method '[^']*': (?:Error: )?/, '');
  const language = () => state.displayLanguage || 'en-AU';

  /* ---------- a locked page ---------- */
  let lockedLook = null;

  // True, with the reason shown, when the words of this page cannot be changed now.
  function refuse() {
    if (window.BrightdeskNotesLock.refuse()) return true;
    if (!activeNotesPage()?.locked) return false;
    say(service.LOCKED_PAGE);
    return true;
  }

  // Everything that changes a page ends in one save. On a locked page that save puts the page back instead.
  function keepLocked(shown) {
    if (lockedLook !== null && shown !== lockedLook) {
      renderNotesWorkspace();
      say(service.LOCKED_PAGE);
    }
  }

  const cleaned = () => {
    const copy = editor().cloneNode(true);
    copy.querySelectorAll('[data-notes-diagram-render="1"]').forEach(node => node.remove());
    return safeHtml(copy.innerHTML, true);
  };

  function showLock(page) {
    const locked = page.locked === true;
    editor().contentEditable = String(!locked);
    // A page that cannot be typed in is still the person's own words, so they are never translated.
    editor().toggleAttribute('data-own-words', locked);
    if (locked)
      editor()
        .querySelectorAll('[contenteditable]:not([contenteditable="false"])')
        .forEach(node => (node.contentEditable = 'false'));
    $('notes-page-title').readOnly = locked;
    document.querySelector('.notes-editor-panel').classList.toggle('is-page-locked', locked);
    lockedLook = locked ? cleaned() : null;
  }

  function toggleLock() {
    if (window.BrightdeskNotesLock.refuse()) return;
    const page = activeNotesPage();
    if (!page.locked) saveActiveNotesPage();
    service.setPageLocked(activeNotesNotebook(), page.id, !page.locked, OWNER);
    persist();
    renderNotesWorkspace();
    renderToolbar();
  }

  function setDirection(direction) {
    if (window.BrightdeskNotesLock.refuse()) return;
    saveActiveNotesPage();
    service.setPageDirection(activeNotesNotebook(), activeNotesPage().id, direction, OWNER);
    persist();
    renderNotesWorkspace();
  }

  const COLUMNS = ['One column', 'Two columns', 'Three columns'];

  function columnsMenu(button) {
    const now = activeNotesPage().columns || 1;
    window.BrightdeskFrame.menu(
      button,
      'Columns',
      COLUMNS.map((caption, index) => ({
        caption,
        current: index + 1 === now,
        pick() {
          if (window.BrightdeskNotesLock.refuse()) return;
          saveActiveNotesPage();
          service.setPageColumns(activeNotesNotebook(), activeNotesPage().id, index + 1, OWNER);
          persist();
          renderNotesWorkspace();
        }
      }))
    );
  }

  // The columns stand on the page itself, so a printed copy has them too. In a narrow window there are fewer.
  function showColumns({ columns }) {
    const { style } = editor();
    style.columns = columns ? `${columns} 200px` : '';
    style.columnGap = columns ? '36px' : '';
    style.columnRule = columns ? '1px solid rgb(128 128 128 / 35%)' : '';
    editor().classList.toggle('has-columns', Boolean(columns));
  }

  /* ---------- styles and pasting ---------- */
  function stylesMenu(button) {
    const styles = [
      ['Heading 3', 'H3'],
      ['Heading 4', 'H4'],
      ['Heading 5', 'H5'],
      ['Heading 6', 'H6'],
      ['Quote', 'BLOCKQUOTE'],
      ['Code', 'PRE']
    ].map(([caption, tag]) => ({
      caption,
      pick: () => {
        if (refuse()) return;
        formatNote('formatBlock', tag);
        window.BrightdeskNotesFind.refresh();
      }
    }));
    window.BrightdeskFrame.menu(button, 'More styles', [...styles, { caption: 'Clear formatting', pick: clearFormatting }]);
  }

  function clearFormatting() {
    if (refuse()) return;
    formatNote('removeFormat');
    formatNote('formatBlock', 'P');
  }

  let onlyText = false;
  function pasteText() {
    if (refuse()) return;
    focusNotesCanvasSelection(editor());
    onlyText = true;
    void window.brightdesk.useClipboard('paste').finally(() => setTimeout(() => (onlyText = false), 300));
  }
  // Answers once whether the paste that is happening now should leave its formatting behind.
  function takesOnlyText() {
    const answer = onlyText;
    onlyText = false;
    return answer;
  }

  /* ---------- sums, and Enter in code ---------- */
  function lineBeforeCursor(block) {
    const { focusNode, focusOffset } = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(block);
    range.setEnd(focusNode, focusOffset);
    return range.toString();
  }

  function onKey(event) {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey || (event.key !== 'Enter' && event.key !== ' ')) return;
    const selection = window.getSelection();
    if (!selection.isCollapsed || activeNotesPage()?.locked) return;
    const element = selection.focusNode?.nodeType === Node.TEXT_NODE ? selection.focusNode.parentElement : selection.focusNode;
    if (!element || !editor().contains(element) || element.closest('.notes-part-view, a, .notes-equation')) return;
    const code = element.closest('pre');
    if (code && editor().contains(code)) {
      if (event.key === 'Enter' && !event.shiftKey) enterInCode(event, code);
      return;
    }
    const answer = rules.answerFor(lineBeforeCursor(element.closest('p, div, li, td, th, h1, h2, h3, h4, h5, h6, blockquote') || editor()));
    if (answer !== null) document.execCommand('insertText', false, answer);
  }

  // Enter keeps the code in one piece. On an empty last line it leaves the code, as in a list.
  function enterInCode(event, code) {
    event.preventDefault();
    const before = lineBeforeCursor(code);
    const atEnd = !code.textContent.slice(before.length).trim();
    if (atEnd && /\n\s*$/.test(before)) {
      code.textContent = code.textContent.trimEnd();
      const line = document.createElement('p');
      line.append(document.createElement('br'));
      code.after(line);
      window.getSelection().collapse(line, 0);
    } else {
      // A line break at the very end is only seen when something stands after it.
      const range = window.getSelection().getRangeAt(0);
      const text = document.createTextNode(atEnd && !code.textContent.endsWith('\n') ? '\n\n' : '\n');
      range.insertNode(text);
      window.getSelection().collapse(text, 1);
    }
    saveActiveNotesPage();
    window.BrightdeskNotesFind.refresh();
  }

  /* ---------- symbols, calendars and dates ---------- */
  const SYMBOLS = [
    '© ® ™ § ¶ † ‡ • … – — “ ” ‘ ’ « » ¿ ¡ ° ′ ″ № ‰',
    '€ £ $ ¥ ₹ ₩ ₽ ₺ ₫ ₦ ฿ ¢',
    '± × ÷ ≈ ≠ ≤ ≥ ∞ √ ∑ ∏ ∫ ∂ ∆ ∈ ∉ ∩ ∪ ⊂ ⊃ ∀ ∃ ∴ ½ ⅓ ¼ ¾ ¹ ² ³',
    '← ↑ → ↓ ↔ ↕ ⇐ ⇒ ⇔ ↩ ↪ ↻',
    'α β γ δ ε ζ η θ ι κ λ μ ν ξ π ρ σ τ φ χ ψ ω Γ Δ Θ Λ Π Σ Φ Ψ Ω',
    '✓ ✗ ★ ☆ ♥ ♦ ♣ ♠ ♪ ♫ ☀ ☁ ☂ ☎ ✉ ✂ ⚠ ⚑',
    '😀 😂 🙂 😉 😍 🤔 😎 😢 😡 👍 👎 👏 🙏 💪 👋 🎉 🎂 🎁 🔥 ⭐ 💡 📌 📎 📅 ✅ ❌ ❗ ❓ ❤️ 🚀 🏠 🚗 ✈️ ☕ 🍎 🐱 🐶 🌱 🌍'
  ];

  function insertHtml(html) {
    if (refuse()) return;
    focusNotesCanvasSelection(editor());
    document.execCommand('insertHTML', false, html);
    saveActiveNotesPage();
  }

  function chooseSymbol() {
    if (refuse()) return;
    const { make, dialog } = window.BrightdeskFrame;
    rememberNotesSelection();
    const range = state.notesCanvasCaretRange?.cloneRange();
    const box = dialog({
      title: 'Symbols',
      content: SYMBOLS.map(line =>
        make(
          'div',
          { className: 'notes-symbols' },
          line.split(' ').map(sign => {
            const button = make('button', { type: 'button', text: sign });
            button.addEventListener('click', () => {
              box.close();
              editor().focus();
              if (range?.startContainer.isConnected) {
                window.getSelection().removeAllRanges();
                window.getSelection().addRange(range);
              }
              insertNoteText(sign);
            });
            return button;
          })
        )
      )
    });
    box.classList.add('notes-symbol-dialog');
  }

  function chooseCalendar() {
    if (refuse()) return;
    const { make, dialog } = window.BrightdeskFrame;
    rememberNotesSelection();
    const range = state.notesCanvasCaretRange?.cloneRange();
    const now = new Date();
    const month = make('input', {
      type: 'month',
      required: true,
      min: '1900-01',
      max: '2199-12',
      value: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    });
    const year = make('input', { type: 'checkbox' });
    dialog({
      title: 'Calendar',
      content: [
        make('label', { className: 'notes-calendar-field' }, ['Month', month]),
        make('label', { className: 'notes-calendar-field is-check' }, [year, 'Whole year'])
      ],
      action: 'Insert',
      onAction: () => {
        const [chosenYear, chosenMonth] = month.value.split('-').map(Number);
        const months = year.checked ? Array.from({ length: 12 }, (_, index) => index) : [chosenMonth - 1];
        queueMicrotask(() => {
          editor().focus();
          if (range?.startContainer.isConnected) {
            window.getSelection().removeAllRanges();
            window.getSelection().addRange(range);
          }
          insertHtml(rules.calendarHtml(chosenYear, months, language()));
        });
      }
    });
  }

  function dateMenu(button) {
    window.BrightdeskFrame.menu(
      button,
      'Date and time',
      rules.dateChoices(new Date(), language()).map(caption => ({
        caption,
        own: true,
        pick: () => !refuse() && insertNoteText(caption)
      }))
    );
  }

  /* ---------- tags ---------- */
  const MORE_TAGS = [
    ['⚑', 'Remember for later'],
    ['✎', 'Definition'],
    ['✦', 'Highlight'],
    ['☺', 'Contact'],
    ['⌂', 'Address'],
    ['☎', 'Phone number']
  ];
  const TAG = /^\s*[★?⚑✎✦☺⌂☎]\ufe0f?\s/u;

  // Puts the sign in front of the line with the cursor, changes one that is there, or takes the same one off.
  function markLine(sign) {
    if (refuse()) return;
    focusNotesCanvasSelection(editor());
    const node = window.getSelection().anchorNode;
    const element = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    let line = element?.closest('p, li, h1, h2, h3, h4, h5, h6, blockquote, td, th');
    if (!line || !editor().contains(line) || line.closest('.notes-part-view')) {
      document.execCommand('formatBlock', false, 'P');
      const at = window.getSelection().anchorNode;
      line = (at?.nodeType === Node.TEXT_NODE ? at.parentElement : at)?.closest('p');
      if (!line || !editor().contains(line)) return;
    }
    const [old = ''] = TAG.exec(line.textContent) || [];
    const range = document.createRange();
    range.selectNodeContents(line);
    range.collapse(true);
    const selection = window.getSelection();
    if (old) {
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      let left = old.length;
      while (left > 0 && walker.nextNode()) {
        const part = Math.min(left, walker.currentNode.length);
        range.setEnd(walker.currentNode, part);
        left -= part;
      }
    }
    selection.removeAllRanges();
    selection.addRange(range);
    if (old.includes(sign)) document.execCommand('delete');
    else document.execCommand('insertText', false, `${sign}\u00a0`);
    selection.selectAllChildren(line);
    selection.collapseToEnd();
    saveActiveNotesPage();
  }

  const tagsMenu = button =>
    window.BrightdeskFrame.menu(
      button,
      'More tags',
      MORE_TAGS.map(([sign, caption]) => ({
        caption,
        pick: () => markLine(sign)
      }))
    );

  // A page with every tagged line and a link to where it stands. Protected sections stay out of it.
  function makeTagPage(groups) {
    if (window.BrightdeskNotesLock.refuse()) return;
    const say_ = window.BrightdeskWindowWords.say;
    const content = groups
      .map(([caption, list]) => {
        const lines = list
          .filter(tag => !tag.where.section.protection)
          .map(tag => {
            const words = `${tag.kind === 'followUp' || tag.kind === 'todo' ? `${tag.done ? '☑' : '☐'} ` : ''}${tag.text}`;
            return `<li>${rules.escape(words)} – <a href="brightdesk-notes:${tag.where.page.id}">${rules.escape(tag.where.page.title)}</a></li>`;
          });
        return lines.length ? `<h2>${rules.escape(say_(caption))}</h2><ul>${lines.join('')}</ul>` : '';
      })
      .join('');
    if (!content) return;
    addPage({ title: say_('Tag summary'), content });
  }

  function addPage({ title, content }) {
    saveActiveNotesPage();
    const page = service.createPage(activeNotesNotebook(), activeNotesSection().id, { title, content: safeHtml(content), format: 'html' });
    getNotesWorkspace().activePageId = page.id;
    persist();
    renderNotesWorkspace();
  }

  // The open follow-up tasks of this page as a file for a calendar or task program.
  function saveCalendarFile() {
    const page = activeNotesPage();
    const tasks = window.BrightdeskNotesTags.inPage(page.content)
      .filter(tag => tag.kind === 'followUp' && !tag.done)
      .map(({ text, due }, index) => ({
        id: `${page.id}-${index}`,
        text,
        due,
        page: page.title
      }));
    if (!tasks.length) return say('There are no open follow-up tasks on this page.');
    const link = window.BrightdeskFrame.make('a', {
      href: URL.createObjectURL(
        new Blob([rules.calendarFile(tasks)], {
          type: 'text/calendar;charset=utf-8'
        })
      ),
      download: `${page.title.replace(/[^\p{L}\p{N} _-]+/gu, '-').trim() || 'Brightdesk'}.ics`
    });
    link.click();
    URL.revokeObjectURL(link.href);
  }

  /* ---------- templates of the person's own ---------- */
  const ownTemplates = () => getNotesWorkspace().pageTemplates || [];

  // The page a new page starts from. 'section' stands for the choice that was made for the section.
  function template(id) {
    const wanted = id === 'section' ? activeNotesSection()?.templateId || 'blank' : id;
    const own = ownTemplates().find(item => item.id === wanted);
    if (own)
      return {
        title: own.name,
        content: own.content,
        format: 'html',
        tags: [],
        backgroundColor: own.backgroundColor,
        backgroundPattern: own.backgroundPattern
      };
    try {
      return window.BrightdeskNotesPageTemplates.getPageTemplate(wanted);
    } catch {
      // The chosen template was removed, so the page starts empty.
      return window.BrightdeskNotesPageTemplates.getPageTemplate('blank');
    }
  }

  async function saveTemplate() {
    if (window.BrightdeskNotesLock.refuse()) return;
    // A template has no password, so words of a protected section must not go into one.
    if (activeNotesSection().protection) return say('A page in a protected section cannot be a template.');
    saveActiveNotesPage();
    const page = activeNotesPage();
    const name = await window.BrightdeskFrame.ask('Save page as template', page.title, { action: 'Save' });
    if (!name?.trim()) return;
    const copy = new DOMParser().parseFromString(page.format === 'html' ? page.content : `<p>${rules.escape(page.content)}</p>`, 'text/html');
    // Files belong to one page only.
    copy
      .querySelectorAll('pre.notes-part:is([data-notes-part="picture"], [data-notes-part="video"], [data-notes-part="printout"])')
      .forEach(node => node.remove());
    try {
      service.savePageTemplate(getNotesWorkspace(), {
        ...page,
        name: name.trim(),
        content: copy.body.innerHTML
      });
      persist();
      say('Template saved');
    } catch (error) {
      say(plain(error));
    }
  }

  const templateItems = button => [
    ...ownTemplates().map(({ id, name }) => ({
      caption: name,
      own: true,
      pick: () => createNotesPage(null, id)
    })),
    { caption: 'Save page as template', pick: () => void saveTemplate() },
    ...(ownTemplates().length
      ? [
          {
            caption: 'Remove template',
            pick: () =>
              window.BrightdeskFrame.menu(
                button,
                'Remove template',
                ownTemplates().map(({ id, name }) => ({
                  caption: name,
                  own: true,
                  pick: () => {
                    service.removePageTemplate(getNotesWorkspace(), id);
                    persist();
                  }
                }))
              )
          }
        ]
      : [])
  ];

  function chooseSectionTemplate() {
    if (window.BrightdeskNotesLock.refuse()) return;
    const { make, dialog } = window.BrightdeskFrame;
    const section = activeNotesSection();
    const list = make('select', { className: 'notes-merge-list' }, [
      make('option', { value: '', text: 'None' }),
      ...ownTemplates().map(({ id, name }) => {
        const option = make('option', { value: id, text: name });
        option.dataset.ownWords = '';
        return option;
      }),
      ...[...$('notes-page-template').options]
        .filter(option => option.value !== 'blank')
        .map(option => make('option', { value: option.value, text: option.text }))
    ]);
    list.value = section.templateId || '';
    list.setAttribute('aria-label', 'Template for new pages');
    dialog({
      title: 'Template for new pages',
      content: [list],
      action: 'OK',
      onAction: () => {
        service.setSectionTemplate(activeNotesNotebook(), section.id, list.value, OWNER);
        persist();
      }
    });
  }

  /* ---------- copies, levels and links ---------- */
  async function copyFiles(pages) {
    const files = new Map();
    try {
      for (const file of pages.flatMap(page => page.attachments || [])) files.set(file.id, await window.brightdesk.copyNoteAttachment(file));
      return files;
    } catch (error) {
      await Promise.allSettled([...files.values()].map(file => window.brightdesk.removeNoteAttachment(file)));
      throw error;
    }
  }

  // Several picked pages are copied together, or none is: the copies are tried on a copy of the notebook first.
  async function duplicate(what, pageIds = [activeNotesPage().id]) {
    if (window.BrightdeskNotesLock.refuse()) return;
    saveActiveNotesPage();
    const notebook = activeNotesNotebook();
    const section = activeNotesSection();
    let files = null;
    try {
      files = await copyFiles(what === 'page' ? section.pages.filter(item => pageIds.includes(item.id)) : section.pages);
      // The notebook can have been closed or locked while its files were copied.
      const now = getNotesWorkspace().notebooks.find(item => item.id === notebook.id);
      const workspace = getNotesWorkspace();
      if (what === 'page') {
        const trial = structuredClone(now);
        for (const id of pageIds) service.duplicatePage(trial, id, files, OWNER);
        const copies = pageIds.map(id => service.duplicatePage(now, id, files, OWNER));
        workspace.activePageId = copies[0].id;
      } else {
        const copy = service.duplicateSection(now, section.id, files, OWNER);
        workspace.activeSectionId = copy.id;
        workspace.activePageId = copy.pages[0].id;
      }
      persist();
      renderNotesWorkspace();
    } catch (error) {
      if (files) await Promise.allSettled([...files.values()].map(file => window.brightdesk.removeNoteAttachment(file)));
      say(plain(error));
    }
  }

  function changeLevel(deeper) {
    if (window.BrightdeskNotesLock.refuse()) return;
    saveActiveNotesPage();
    try {
      if (!service.changePageLevel(activeNotesNotebook(), activeNotesPage().id, deeper, OWNER)) return;
      persist();
      renderNotesWorkspace();
    } catch (error) {
      say(plain(error));
    }
  }

  // The copied link opens this page from any other page it is pasted into.
  function copyLink() {
    const page = activeNotesPage();
    const address = `brightdesk-notes:${page.id}`;
    const put = event => {
      event.preventDefault();
      event.stopImmediatePropagation();
      event.clipboardData.setData('text/plain', address);
      event.clipboardData.setData('text/html', `<a href="${address}">${rules.escape(page.title)}</a>`);
      say('Link copied');
    };
    document.addEventListener('copy', put, { capture: true, once: true });
    document.execCommand('copy');
    document.removeEventListener('copy', put, { capture: true });
  }

  /* ---------- going back and forward ---------- */
  const visited = [];
  let at = -1;
  let moving = false;

  function remember(page) {
    if (moving || visited[at] === page.id) return;
    visited.splice(at + 1, Infinity, page.id);
    if (visited.length > 100) visited.shift();
    at = visited.length - 1;
  }

  const findPage = id => {
    for (const notebook of getNotesWorkspace().notebooks)
      for (const section of notebook.sections) {
        const page = !window.BrightdeskNotesLock.isLocked(section) && section.pages.find(item => item.id === id);
        if (page) return { notebook, section, page };
      }
    return null;
  };

  // Pages that were deleted or locked since are passed by.
  function travel(by) {
    let next = at + by;
    while (visited[next] && !findPage(visited[next])) next += by;
    if (!visited[next]) return;
    at = next;
    moving = true;
    try {
      openNotesInternalPage(visited[at]);
    } finally {
      moving = false;
    }
  }

  function switchNotebook() {
    const button = $('notes-notebook-list').querySelector('.active') || $('notes-notebook-list');
    window.BrightdeskFrame.menu(
      button,
      'Switch notebook',
      [...$('notes-notebook-list').children].map(item => ({
        caption: item.textContent,
        own: true,
        current: item.classList.contains('active'),
        pick: () => item.click()
      }))
    );
  }

  /* ---------- recent edits and the accessibility check ---------- */
  const result = (words, about, own, pick) => {
    const { make } = window.BrightdeskFrame;
    const button = make('button', { type: 'button', className: 'notes-tag-result' }, [
      make('span', { text: words }),
      ...(about ? [make('small', { text: about })] : [])
    ]);
    if (own) button.dataset.ownWords = '';
    else button.querySelector('small')?.setAttribute('data-own-words', '');
    button.addEventListener('click', pick);
    return button;
  };

  function showRecent() {
    const { make } = window.BrightdeskFrame;
    const day = new Intl.DateTimeFormat(language(), {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    });
    const pages = getNotesWorkspace()
      .notebooks.flatMap(notebook =>
        notebook.sections
          .filter(section => !window.BrightdeskNotesLock.isLocked(section))
          .flatMap(section => section.pages.map(page => ({ notebook, section, page })))
      )
      .sort((one, two) => String(two.page.updatedAt).localeCompare(String(one.page.updatedAt)))
      .slice(0, 60);
    const days = Map.groupBy(pages, ({ page }) => day.format(new Date(page.updatedAt)));
    $('notes-recent-list').replaceChildren(
      ...[...days].map(([name, list]) =>
        make('section', {}, [
          make('h3', { text: name }),
          ...list.map(({ notebook, section, page }) => result(page.title, `${notebook.title} · ${section.title}`, true, () => openNotesInternalPage(page.id)))
        ])
      )
    );
    window.BrightdeskProductWindow.showPane('recent', 'Recent edits');
  }

  function problemsOnPage() {
    const found = [];
    const add = (words, node, about = '') => found.push({ words, node, about });
    editor()
      .querySelectorAll('pre.notes-part[data-notes-part="picture"]')
      .forEach(node => {
        const { name, about } = window.BrightdeskNotesParts.readFile(node.textContent);
        if (!about) add('Picture without a description', node.nextElementSibling || node, name);
      });
    editor()
      .querySelectorAll('table:not(.notes-sheet)')
      .forEach(table => table.rows.length > 1 && !table.querySelector('th') && add('Table without a header row', table));
    let level = 0;
    editor()
      .querySelectorAll('h1, h2, h3, h4, h5, h6')
      .forEach(node => {
        const next = Number(node.tagName[1]);
        if (level && next > level + 1) add('Heading that skips a level', node, node.textContent.trim().slice(0, 80));
        level = next;
      });
    editor()
      .querySelectorAll('a[href]')
      .forEach(node => {
        const words = node.textContent.trim();
        if (!words || /^(?:https?:\/\/|www\.)/i.test(words)) add('Link that shows only its address', node, words.slice(0, 80));
      });
    return found;
  }

  function checkAccessibility() {
    const { make } = window.BrightdeskFrame;
    const found = problemsOnPage();
    $('notes-check-list').replaceChildren(
      ...found.map(({ words, node, about }) =>
        result(words, about, false, () => {
          node.scrollIntoView({ block: 'center' });
          node.classList.add('is-shown-problem');
          setTimeout(() => node.classList.remove('is-shown-problem'), 2000);
        })
      ),
      ...(found.length
        ? []
        : [
            make('p', {
              className: 'notes-tags-none',
              text: 'No problems found'
            })
          ])
    );
    window.BrightdeskProductWindow.showPane('check', 'Check accessibility');
  }

  /* ---------- ink replay ---------- */
  let replaying = 0;

  function replay() {
    const page = activeNotesPage();
    const strokes = page?.inkStrokes || [];
    if (!strokes.length) return say('There is no drawing on this page.');
    state.notesInkOpen = true;
    renderNotesWorkspace();
    const canvas = $('notes-ink-canvas');
    const total = strokes.reduce((sum, stroke) => sum + stroke.points.length, 0);
    const length = Math.min(12_000, Math.max(1200, total * 9));
    const turn = ++replaying;
    const began = performance.now();
    const draw = time => {
      if (turn !== replaying) return;
      const done = Math.min(1, (time - began) / length);
      if (done === 1 || activeNotesPage() !== page || !state.notesInkOpen) {
        replaying++;
        renderNotesInk();
        return;
      }
      const width = Math.max(320, canvas.clientWidth);
      const height = Math.max(160, canvas.clientHeight);
      const context = canvas.getContext('2d');
      context.clearRect(0, 0, width, height);
      let left = Math.ceil(done * total);
      for (const stroke of strokes) {
        if (left <= 0) break;
        drawInkStroke(context, { ...stroke, points: stroke.points.slice(0, left) }, width, height);
        left -= stroke.points.length;
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }

  /* ---------- pens to use again ---------- */
  const PENS = 'brightdesk-notes-pens';
  const MOST_PENS = 10;

  function pens() {
    try {
      const list = JSON.parse(localStorage.getItem(PENS) || '[]');
      const sound = pen => ['pen', 'highlighter'].includes(pen?.tool) && /^#[0-9a-f]{6}$/i.test(pen.color) && pen.width >= 1 && pen.width <= 20;
      return Array.isArray(list) ? list.filter(sound).slice(0, MOST_PENS) : [];
    } catch {
      return [];
    }
  }
  const keepPens = list => {
    localStorage.setItem(PENS, JSON.stringify(list));
    renderToolbar();
  };
  const samePen = (one, two) => one.tool === two.tool && one.color.toLowerCase() === two.color.toLowerCase() && one.width === two.width;

  function usePen(pen) {
    const isMarker = pen.tool === 'highlighter';
    state[isMarker ? 'notesHighlighterColor' : 'notesInkColor'] = pen.color;
    state[isMarker ? 'notesHighlighterWidth' : 'notesInkWidth'] = pen.width;
    selectNotesInkTool(pen.tool);
  }

  function addPens(toolbar) {
    const { group, large, stack, tool, menu, make } = window.BrightdeskFrame;
    const box = group(toolbar, 'My pens');
    const isMarker = state.notesInkTool === 'highlighter';
    const now = {
      tool: isMarker ? 'highlighter' : 'pen',
      color: isMarker ? state.notesHighlighterColor : state.notesInkColor,
      width: isMarker ? state.notesHighlighterWidth : state.notesInkWidth
    };
    const list = pens();
    large(box, 'plus', 'Keep this pen', () => {
      if (!list.some(pen => samePen(pen, now))) keepPens([...list, now].slice(-MOST_PENS));
    });
    if (!list.length) return;
    const rows = stack(box, 'bd-rows');
    const lines = [stack(rows, 'bd-row'), stack(rows, 'bd-row')];
    list.forEach((pen, index) => {
      const name = t(pen.tool === 'pen' ? 'notes.penTool' : 'notes.highlighter');
      const button = tool(lines[index % 2], { caption: `${name}, ${pen.color}, ${pen.width} px`, pressed: samePen(pen, now), action: () => usePen(pen) });
      const line = make('span', { className: `notes-pen-line${pen.tool === 'pen' ? '' : ' is-marker'}` });
      line.style.background = pen.color;
      line.style.height = `${Math.min(14, Math.max(2, pen.width))}px`;
      button.append(line);
      button.addEventListener('contextmenu', event => {
        event.preventDefault();
        menu(button, name, [{ caption: 'Remove', pick: () => keepPens(list.filter(item => item !== pen)) }]);
      });
      // Delete does the same from the keyboard.
      button.addEventListener('keydown', event => event.key === 'Delete' && keepPens(list.filter(item => item !== pen)));
    });
  }

  /* ---------- the colour of the window ---------- */
  const COLOUR = 'brightdesk-notes-colour';
  const COLOURS = [
    ['teal', 'Teal'],
    ['blue', 'Blue'],
    ['green', 'Green'],
    ['orange', 'Orange'],
    ['red', 'Red'],
    ['pink', 'Pink'],
    ['grey', 'Grey']
  ];
  const windowColour = () => {
    const kept = localStorage.getItem(COLOUR);
    return COLOURS.some(([id]) => id === kept) ? kept : 'teal';
  };
  function showColour() {
    const now = windowColour();
    for (const [id] of COLOURS) document.documentElement.classList.toggle(`bd-colour-${id}`, id === now);
  }

  function addColours(toolbar) {
    const { group, stack, tool, make } = window.BrightdeskFrame;
    const rows = stack(group(toolbar, 'Colour'), 'bd-rows');
    const lines = [stack(rows, 'bd-row'), stack(rows, 'bd-row')];
    COLOURS.forEach(([id, name], index) => {
      const button = tool(lines[index < 4 ? 0 : 1], {
        caption: name,
        pressed: windowColour() === id,
        action: () => {
          localStorage.setItem(COLOUR, id);
          showColour();
          renderToolbar();
        }
      });
      button.append(make('span', { className: `notes-window-colour bd-colour-${id}` }));
    });
  }
  showColour();

  /* ---------- a folder of Markdown notes ---------- */
  function pageFrom(note, ids, findNote) {
    const { tags, text } = rules.readFrontMatter(note.text);
    const findFile = target => note.attachments.find(file => file.id === (Object.hasOwn(note.names, target) ? note.names[target] : null));
    const { text: marked, kept } = rules.takeLinks(text, {
      findNote,
      findFile
    });
    const html = safeHtml(restoreNotesMarkdownDiagrams(window.BrightdeskNotesMarkdown.markdownToHtml(marked)));
    const content = rules.putBack(html, kept, ({ note: target, words, file, about = '' }) => {
      if (target) return `<a href="brightdesk-notes:${ids.get(target)}">${rules.escape(words)}</a>`;
      const kind = window.BrightdeskNotesWords.isPicture(file) ? 'picture' : /\.pdf$/i.test(file.fileName) ? 'printout' : null;
      if (!kind) return rules.escape(file.fileName);
      const part =
        kind === 'picture'
          ? window.BrightdeskNotesParts.writeFile({
              id: file.id,
              name: file.fileName,
              turned: 0,
              about
            })
          : `${file.id}\n${file.fileName}`;
      return `</p><pre class="notes-part" data-notes-part="${kind}" contenteditable="false">${rules.escape(part)}</pre><p>`;
    });
    return { tags, content: safeHtml(content, true) };
  }

  async function importFolder() {
    let read = null;
    try {
      read = await window.brightdesk.readMarkdownFolder();
      if (!read) return;
      saveActiveNotesPage();
      const workspace = getNotesWorkspace();
      const made = service.createNotesWorkspace({
        ownerId: OWNER,
        notebookTitle: uniqueImportedNotebookTitle(
          read.name.slice(0, 180) || 'Markdown',
          new Set(workspace.notebooks.map(item => item.title.toLocaleLowerCase()))
        )
      });
      const [notebook] = made.notebooks;
      notebook.sections = [];
      const sections = new Map();
      const pages = new Map();
      const ids = new Map();
      for (const note of read.pages) {
        if (!sections.has(note.folder)) {
          const title = note.folder.split('/').join(' / ').slice(-200).trim() || read.name.slice(0, 200) || 'General';
          sections.set(note.folder, service.createSection(notebook, { title }));
        }
        const page = service.createPage(notebook, sections.get(note.folder).id, {
          title: note.title.slice(0, 200).trim() || 'Untitled page',
          format: 'html'
        });
        pages.set(note, page);
        ids.set(note, page.id);
      }
      const findNote = rules.linkFinder(read.pages);
      for (const [note, page] of pages)
        Object.assign(page, pageFrom(note, ids, findNote), {
          attachments: note.attachments
        });
      // Checked before it joins the other notebooks, so a folder that does not fit changes nothing.
      service.validateNotesDocument({
        ...workspace,
        notebooks: [...workspace.notebooks, notebook]
      });
      workspace.notebooks.push(notebook);
      Object.assign(workspace, {
        activeNotebookId: notebook.id,
        activeSectionId: notebook.sections[0].id,
        activePageId: notebook.sections[0].pages[0].id
      });
      state.notesSectionGroupId = null;
      persist();
      renderNotesWorkspace();
      void window.BrightdeskNotesWords.readAll();
      say(
        read.missed
          ? `${read.missed} files were left out, because they are too large or too many.`
          : `${pages.size} ${pages.size === 1 ? 'page is' : 'pages are'} now in ${notebook.title}`
      );
    } catch (error) {
      if (read) await Promise.allSettled(read.pages.flatMap(note => note.attachments).map(file => window.brightdesk.removeNoteAttachment(file)));
      say(plain(error));
    }
  }

  /* ---------- in the window ---------- */
  // Runs each time a page is drawn.
  function arrange(page) {
    remember(page);
    if (page.direction) editor().dir = page.direction;
    else editor().removeAttribute('dir');
    showColumns(page);
    showLock(page);
    window.BrightdeskNotesTableTools.follow();
    window.BrightdeskNotesFind.refresh();
  }

  function start(addPane) {
    const { make } = window.BrightdeskFrame;
    const recent = make('div', { className: 'notes-result-list' });
    recent.id = 'notes-recent-list';
    const check = make('div', { className: 'notes-result-list' });
    check.id = 'notes-check-list';
    addPane('recent', make('div', { className: 'notes-pane-part' }, [recent]));
    addPane('check', make('div', { className: 'notes-pane-part' }, [check]));
    editor().addEventListener('keydown', onKey);
    window.BrightdeskNotesTableTools.start();
    window.BrightdeskNotesFind.start();
  }

  window.BrightdeskNotesPage = Object.freeze({
    start,
    arrange,
    refuse,
    keepLocked,
    toggleLock,
    setDirection,
    columnsMenu,
    stylesMenu,
    clearFormatting,
    pasteText,
    takesOnlyText,
    chooseSymbol,
    chooseCalendar,
    dateMenu,
    markLine,
    tagsMenu,
    makeTagPage,
    saveCalendarFile,
    template,
    templateItems,
    chooseSectionTemplate,
    duplicate,
    changeLevel,
    copyLink,
    travel,
    switchNotebook,
    showRecent,
    checkAccessibility,
    result,
    replay,
    addPens,
    addColours,
    importFolder
  });
})();
