// Linked notes: while a person reads something, each paragraph they write keeps a link to it.
// The source is only what the person typed in: Notes never looks at other programs and never opens the address by itself.
(() => {
  'use strict';

  const MARK = '↗ ';
  const BLOCKS = 'p, h1, h2, h3, h4, h5, h6, blockquote, li, div';
  const $ = id => document.getElementById(id);
  const editor = () => $('notes-editor');
  const rules = () => window.BrightdeskNotesPageTools;
  let source = null;
  // What was on the page before: the blocks themselves, and their words for when the page is drawn again.
  let base = { page: null, blocks: new WeakSet(), words: new Set() };
  let lastBlock = null;

  const markOf = block => [...block.querySelectorAll('a[href]')].filter(link => link.textContent.startsWith(MARK)).at(-1);
  const wordsOf = block => {
    const link = markOf(block);
    const all = block.textContent;
    return (link ? all.replace(link.textContent, '') : all).replace(/\s+/g, ' ').trim();
  };

  // The innermost blocks with words of their own. Tables, code and inserted parts are left as they are.
  function blocks() {
    return [...editor().querySelectorAll(BLOCKS)].filter(
      block => !block.querySelector(BLOCKS) && !block.closest('table, pre, [contenteditable="false"]') && wordsOf(block)
    );
  }

  // The first line of an empty page can stand there without a paragraph around it.
  function wrapLooseWords(caret) {
    for (const node of [...editor().childNodes]) {
      if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim() || node === caret) continue;
      const paragraph = document.createElement('p');
      node.replaceWith(paragraph);
      paragraph.append(node);
    }
  }

  function keepBase() {
    const now = blocks();
    base = {
      page: activeNotesPage()?.id,
      blocks: new WeakSet(now),
      words: new Set(now.map(wordsOf))
    };
  }

  function caretNode() {
    const node = document.getSelection()?.anchorNode;
    return node && editor().contains(node) ? node : null;
  }

  // Links each finished new paragraph. The one being written waits until the person leaves it.
  function tie(isLeaving = false) {
    const page = activeNotesPage();
    if (!source || !page || page.locked || base.page !== page.id) return;
    const caret = isLeaving ? null : caretNode();
    wrapLooseWords(caret);
    let changed = false;
    for (const block of blocks()) {
      const words = wordsOf(block);
      if (base.blocks.has(block)) {
        base.words.add(words);
        continue;
      }
      if (base.words.has(words) || (caret && block.contains(caret))) continue;
      const link = markOf(block);
      if (link && block.lastChild === link) continue;
      if (link) block.append(' ', link);
      else {
        const made = document.createElement('a');
        made.href = source.address;
        made.textContent = MARK + source.name;
        block.append(' ', made);
      }
      changed = true;
    }
    if (!changed) return;
    saveActiveNotesPage();
    list();
  }

  function open(address) {
    if (address.startsWith('brightdesk-notes:')) openNotesInternalPage(address.slice('brightdesk-notes:'.length));
    else window.brightdesk.openExternal(address).catch(error => window.BrightdeskFrame.showMessage(`Could not open link: ${error.message}`));
  }

  function list() {
    const host = $('notes-linked-list');
    if (!host) return;
    const found = blocks().filter(markOf);
    host.replaceChildren(
      ...found.map(block => {
        const link = markOf(block);
        return window.BrightdeskNotesPage.result(wordsOf(block), link.textContent.slice(MARK.length), false, () => open(link.getAttribute('href')));
      })
    );
  }

  function showState(problem = '') {
    $('notes-linked-source').disabled = Boolean(source);
    $('notes-linked-start').hidden = Boolean(source);
    $('notes-linked-stop').hidden = !source;
    $('notes-linked-problem').textContent = problem;
    list();
  }

  function begin() {
    if (window.BrightdeskNotesPage.refuse()) return;
    const titleOf = id => {
      for (const notebook of getNotesWorkspace().notebooks)
        for (const section of notebook.sections) {
          const page = !window.BrightdeskNotesLock.isLocked(section) && section.pages.find(item => item.id === id);
          if (page) return page.title;
        }
      return null;
    };
    const found = rules().linkedSource($('notes-linked-source').value, titleOf);
    if (!found) return showState('Enter a web address or a link to a page');
    source = found;
    keepBase();
    showState();
    editor().focus();
  }

  function end() {
    tie(true);
    source = null;
    showState();
  }

  function show() {
    window.BrightdeskProductWindow.showPane('linked', 'Linked notes');
    showState();
    if (!source) $('notes-linked-source').focus();
  }

  // Called each time the window draws a page.
  function follow() {
    if (source && base.page !== activeNotesPage()?.id) keepBase();
    list();
  }

  function start(addPane) {
    const { make } = window.BrightdeskFrame;
    const box = make('input', {
      type: 'text',
      spellcheck: false
    });
    const startButton = make('button', {
      type: 'button',
      className: 'bd-button is-main',
      text: 'Start'
    });
    const stopButton = make('button', {
      type: 'button',
      className: 'bd-button',
      text: 'Stop',
      hidden: true
    });
    const problem = make('p', {
      className: 'notes-tags-none'
    });
    problem.setAttribute('role', 'status');
    const found = make('div', {
      className: 'notes-result-list'
    });
    addPane(
      'linked',
      make('div', { className: 'notes-pane-part' }, [
        make('label', { className: 'notes-linked-label' }, ['Source', box]),
        startButton,
        stopButton,
        problem,
        found
      ])
    );
    box.id = 'notes-linked-source';
    startButton.id = 'notes-linked-start';
    stopButton.id = 'notes-linked-stop';
    problem.id = 'notes-linked-problem';
    found.id = 'notes-linked-list';
    startButton.addEventListener('click', begin);
    stopButton.addEventListener('click', end);
    box.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.isComposing) return;
      // Without this, the same key press would also add a line to the page.
      event.preventDefault();
      begin();
    });
    editor().addEventListener('blur', () => tie(true));
    document.addEventListener('selectionchange', () => {
      if (!source) return;
      const node = caretNode();
      const block = (node instanceof Element ? node : node?.parentElement)?.closest(BLOCKS) || node;
      if (!block || block === lastBlock) return;
      lastBlock = block;
      tie();
    });
  }

  window.BrightdeskNotesLinked = Object.freeze({
    start,
    show,
    follow,
    isOn: () => Boolean(source)
  });
})();
