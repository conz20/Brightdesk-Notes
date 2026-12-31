// Finds words on the open page and colours code. Both only mark the text on the screen, so nothing of them is ever saved.
(() => {
  'use strict';

  const HIDDEN = '[data-notes-canvas-ui="1"], pre.notes-part, .notes-part-tools, .notes-diagram-source, [data-notes-diagram-render="1"]:not(.notes-part-view)';
  const BLOCKS = 'p, div, li, h1, h2, h3, h4, h5, h6, td, th, blockquote, pre';
  const MOST = 2000;
  const editor = () => $('notes-editor');

  // The text of each paragraph as one piece, so words are also found when a part of them is bold.
  function paragraphs(root, wanted) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const found = new Map();
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const block = node.parentElement.closest(BLOCKS) || root;
      if (!wanted(node.parentElement, block)) continue;
      if (!found.has(block)) found.set(block, { text: '', nodes: [] });
      const part = found.get(block);
      part.nodes.push({ node, start: part.text.length });
      part.text += node.data;
    }
    return [...found.values()];
  }

  function rangeIn({ nodes }, start, end) {
    const range = document.createRange();
    const at = place => nodes.findLast(item => item.start <= place);
    const first = at(start);
    const last = at(end - 1);
    range.setStart(first.node, start - first.start);
    range.setEnd(last.node, end - last.start);
    return range;
  }

  /* ---------- find on page ---------- */
  let bar = null;
  let field = null;
  let count = null;
  let ranges = [];
  let now = 0;

  function look() {
    const words = field.value.trim();
    ranges = [];
    if (words) {
      const pattern = new RegExp(words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'giu');
      for (const part of paragraphs(editor(), element => !element.closest(HIDDEN))) {
        for (const match of part.text.matchAll(pattern)) if (ranges.length < MOST) ranges.push(rangeIn(part, match.index, match.index + match[0].length));
      }
    }
  }

  function show(scroll = true) {
    now = ranges.length ? (now + ranges.length) % ranges.length : 0;
    CSS.highlights.set('notes-found', new Highlight(...ranges));
    CSS.highlights.set('notes-found-now', new Highlight(...ranges.slice(now, now + 1)));
    CSS.highlights.get('notes-found-now').priority = 1;
    const nothing = field.value.trim() ? 'No matches' : '';
    count.textContent = ranges.length ? `${now + 1} of ${ranges.length}` : nothing;
    if (scroll)
      ranges[now]?.startContainer.parentElement.scrollIntoView({
        block: 'center'
      });
  }

  function step(by) {
    if (!bar) return open();
    look();
    now += by;
    show();
  }

  function close() {
    if (!bar) return;
    const range = ranges[now];
    bar.remove();
    bar = null;
    CSS.highlights.delete('notes-found');
    CSS.highlights.delete('notes-found-now');
    editor().focus();
    // The words that were found last stay selected, so they can be changed straight away.
    if (range?.startContainer.isConnected) {
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
    }
  }

  function put() {
    const { top, right } = document.querySelector('.notes-editor-panel').getBoundingClientRect();
    bar.style.top = `${top + 46}px`;
    bar.style.right = `${window.innerWidth - right + 22}px`;
  }

  let last = '';
  function open() {
    const { make, icon } = window.BrightdeskFrame;
    const picked = window.getSelection().toString().trim();
    if (!bar) {
      field = make('input', {
        type: 'search',
        placeholder: 'Find on page',
        value: last
      });
      field.setAttribute('aria-label', 'Find on page');
      count = make('span');
      count.setAttribute('role', 'status');
      const button = (drawing, caption, action) => {
        const item = make('button', { type: 'button', title: caption }, [icon(drawing, 15)]);
        item.setAttribute('aria-label', caption);
        item.addEventListener('click', action);
        return item;
      };
      bar = make('div', { className: 'notes-find-bar' }, [
        field,
        count,
        button('up', 'Previous match', () => step(-1)),
        button('down', 'Next match', () => step(1)),
        button('close', 'Close', close)
      ]);
      bar.setAttribute('role', 'search');
      field.addEventListener('input', () => {
        last = field.value;
        now = 0;
        look();
        show();
      });
      bar.addEventListener('keydown', event => {
        if (event.key === 'Escape') close();
        else if (event.key === 'Enter' && event.target === field) step(event.shiftKey ? -1 : 1);
        else return;
        event.preventDefault();
        event.stopPropagation();
      });
      $('notes-wrap').append(bar);
      put();
    }
    if (picked && picked.length <= 100 && !picked.includes('\n')) last = field.value = picked;
    now = 0;
    look();
    show();
    field.focus();
    field.select();
  }

  /* ---------- colours in code ---------- */
  const CODE = [
    ['notes-code-note', /\/\*[\s\S]*?\*\/|(?<![:\w])\/\/[^\n]*|(?<=^|\s)#(?!include\b)[^\n]*|<!--[\s\S]*?-->|(?<=^|\s)--\s[^\n]*/],
    ['notes-code-text', /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/],
    ['notes-code-number', /\b(?:0x[\da-f]+|\d+(?:\.\d+)?)\b/],
    [
      'notes-code-word',
      /\b(?:abstract|and|as|async|await|begin|bool|boolean|break|by|case|catch|char|class|const|continue|def|default|delete|do|double|elif|else|end|enum|except|export|extends|false|final|finally|float|fn|for|foreach|from|func|function|group|if|impl|implements|import|in|insert|int|interface|into|is|join|lambda|let|long|loop|match|mut|namespace|new|nil|none|not|null|or|order|package|pass|private|protected|pub|public|raise|return|select|self|set|static|string|struct|super|switch|table|then|this|throw|true|try|type|undefined|update|use|using|values|var|void|when|where|while|with|yield)\b/
    ]
  ];
  const TOKENS = new RegExp(CODE.map(([, pattern]) => `(${pattern.source})`).join('|'), 'gim');

  function colourCode() {
    const marks = CODE.map(() => []);
    if (editor().querySelector('pre')) {
      for (const part of paragraphs(editor(), (element, block) => block.tagName === 'PRE' && !element.closest(HIDDEN))) {
        if (part.text.length > 50_000) continue;
        for (const match of part.text.matchAll(TOKENS)) {
          marks[match.slice(1).findIndex(Boolean)].push(rangeIn(part, match.index, match.index + match[0].length));
        }
      }
    }
    CODE.forEach(([name], index) => CSS.highlights.set(name, new Highlight(...marks[index])));
  }

  let waiting = null;
  function start() {
    window.addEventListener('resize', () => bar && put());
    editor().addEventListener('input', () => {
      clearTimeout(waiting);
      waiting = setTimeout(refresh, 250);
    });
  }

  // After the page changed or another one was opened.
  function refresh() {
    colourCode();
    if (!bar) return;
    look();
    show(false);
  }

  window.BrightdeskNotesFind = Object.freeze({
    start,
    open,
    step,
    close,
    refresh
  });
})();
