// Draws the parts inside a page: small spreadsheets that calculate, pictures and video recordings.
// The stored text of a part stays in a hidden block. What is drawn after it is never saved.
(() => {
  'use strict';

  const rules = window.BrightdeskNotesParts;
  const say = words => window.BrightdeskFrame.showMessage(words);

  const source = (kind, text) => {
    const block = document.createElement('pre');
    block.className = 'notes-part';
    block.dataset.notesPart = kind;
    block.contentEditable = 'false';
    block.textContent = text;
    return block;
  };

  function place(cellBox, block) {
    const selection = window.getSelection();
    if (selection.isCollapsed || block) selection.selectAllChildren(cellBox);
  }

  function drawSheet(block, view) {
    const { make } = window.BrightdeskFrame;
    const cells = rules.readSheet(block.textContent);
    let at = { row: 0, column: 0 };
    const table = make('table', { className: 'notes-sheet' });
    const boxes = () => [...table.rows].map(row => [...row.cells]);
    const keep = () => {
      block.textContent = rules.writeSheet(cells);
      saveActiveNotesPage();
    };

    // Every cell is worked out again, because a formula can use any other cell. The one being typed in stays as typed.
    function showValues() {
      boxes().forEach((row, r) =>
        row.forEach((box, c) => {
          if (box === document.activeElement) return;
          const value = String(rules.shown(cells, r, c));
          box.textContent = value;
          box.classList.toggle('is-number', value.trim() !== '' && Number.isFinite(Number(value)));
        })
      );
    }

    function go(row, column) {
      const box = boxes()[row]?.[column];
      if (!box) return;
      box.focus();
      place(box, true);
    }

    function build() {
      table.replaceChildren(
        make(
          'tbody',
          {},
          cells.map((line, row) =>
            make(
              'tr',
              {},
              line.map((_, column) => {
                const box = make('td', {
                  contentEditable: 'plaintext-only',
                  spellcheck: false
                });
                box.setAttribute('aria-label', `${String.fromCharCode(65 + column)}${row + 1}`);
                box.addEventListener('focus', () => {
                  at = { row, column };
                  box.textContent = cells[row][column];
                });
                box.addEventListener('blur', () => queueMicrotask(showValues));
                box.addEventListener('input', event => {
                  event.stopPropagation();
                  cells[row][column] = box.textContent.replace(/[\t\r\n]+/g, ' ');
                  keep();
                  showValues();
                });
                return box;
              })
            )
          )
        )
      );
      showValues();
    }

    table.addEventListener('keydown', event => {
      const move = {
        Enter: [event.shiftKey ? -1 : 1, 0],
        Tab: [0, event.shiftKey ? -1 : 1],
        ArrowDown: [1, 0],
        ArrowUp: [-1, 0]
      }[event.key];
      if (!move || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      event.stopPropagation();
      const row = at.row + move[0];
      if (event.key === 'Enter' && row === cells.length) {
        rules.addRow(cells, at.row);
        keep();
        build();
      }
      go(row, at.column + move[1]);
    });
    table.addEventListener('paste', event => {
      event.preventDefault();
      event.stopPropagation();
      const text = event.clipboardData.getData('text/plain');
      const { row, column } = at;
      rules.paste(cells, row, column, text);
      document.activeElement.blur();
      keep();
      build();
      go(row, column);
    });

    const change = (caption, action) => {
      const button = make('button', { type: 'button', text: caption });
      button.addEventListener('mousedown', event => event.preventDefault());
      button.addEventListener('click', () => {
        document.activeElement?.blur?.();
        action();
        at = {
          row: Math.min(at.row, cells.length - 1),
          column: Math.min(at.column, cells[0].length - 1)
        };
        keep();
        build();
      });
      return button;
    };
    build();
    view.append(
      table,
      make('div', { className: 'notes-part-tools' }, [
        change('Add row', () => rules.addRow(cells, at.row)),
        change('Add column', () => rules.addColumn(cells, at.column)),
        change('Remove row', () => rules.removeRow(cells, at.row)),
        change('Remove column', () => rules.removeColumn(cells, at.column)),
        removeButton(block, view)
      ])
    );
  }

  function removeButton(block, view) {
    const button = window.BrightdeskFrame.make('button', {
      type: 'button',
      text: 'Remove from page'
    });
    button.addEventListener('click', () => {
      block.remove();
      view.remove();
      saveActiveNotesPage();
    });
    return button;
  }

  // Pictures that were shown once are kept in memory, so paper and PDF show them without waiting.
  const shownPictures = new Map();

  async function pictureAddress(file) {
    if (!shownPictures.has(file.id)) {
      const { mimeType, dataBase64 } = await window.brightdesk.previewNoteAttachment(file);
      if (!/^image\/[a-z0-9]+$/.test(mimeType)) throw new Error('This file cannot be shown.');
      shownPictures.set(file.id, `data:${mimeType};base64,${dataBase64}`);
    }
    return shownPictures.get(file.id);
  }

  async function videoAddress(file) {
    const { mimeType, dataBase64 } = await window.brightdesk.readNoteSound(file);
    if (!/^video\/[a-z0-9]+$/.test(mimeType)) throw new Error('This file cannot be shown.');
    return `data:${mimeType};base64,${dataBase64}`;
  }

  // Reads the pictures of pages that are about to be printed.
  const prepare = pages =>
    Promise.allSettled(
      pages.flatMap(page =>
        (page.attachments || []).filter(file => String(page.content).includes(file.id) && window.BrightdeskNotesWords.isPicture(file)).map(pictureAddress)
      )
    );

  async function drawFile(block, view, kind) {
    const { make } = window.BrightdeskFrame;
    const [id, name] = block.textContent.split('\n');
    const file = (activeNotesPage()?.attachments || []).find(item => item.id === id);
    const note = make('p', {
      className: 'notes-part-missing',
      text: `${name} is no longer attached to this page.`
    });
    const tools = make('div', { className: 'notes-part-tools' }, [removeButton(block, view)]);
    if (!file) {
      view.append(note, tools);
      return;
    }
    if (kind === 'picture' && shownPictures.has(file.id)) {
      view.append(make('img', { src: shownPictures.get(file.id), alt: name }), tools);
      return;
    }
    try {
      view.append(
        kind === 'picture'
          ? make('img', { src: await pictureAddress(file), alt: name })
          : window.BrightdeskNotesRecorder.player(await videoAddress(file), 'video')
      );
    } catch (error) {
      note.textContent = `${name} could not be shown.`;
      view.append(note);
      console.warn(error);
    }
    view.append(tools);
  }

  // Runs each time a page is opened. Views that are there already are replaced.
  function draw(editor) {
    editor.querySelectorAll('pre.notes-part[data-notes-part]').forEach(block => {
      if (block.nextElementSibling?.classList.contains('notes-part-view')) block.nextElementSibling.remove();
      const view = window.BrightdeskFrame.make('div', {
        className: `notes-part-view is-${block.dataset.notesPart}`,
        contentEditable: 'false'
      });
      view.setAttribute('data-notes-diagram-render', '1');
      block.after(view);
      if (block.dataset.notesPart === 'sheet') drawSheet(block, view);
      else void drawFile(block, view, block.dataset.notesPart);
    });
  }

  function insert(kind, text) {
    const editor = $('notes-editor');
    const selection = window.getSelection();
    const range = state.notesCanvasCaretRange || (selection.rangeCount ? selection.getRangeAt(0) : null);
    const home = notesCanvasBlocks().at(-1) || editor;
    const start = range && editor.contains(range.startContainer) ? range.startContainer : null;
    const element = start?.nodeType === Node.TEXT_NODE ? start.parentElement : start;
    const container = element?.closest('.notes-canvas-block') || home;
    // The part goes below the block that holds the cursor, never into the middle of a sentence.
    let block = element && container.contains(element) ? element : null;
    while (block && block !== container && block.parentElement !== container) block = block.parentElement;
    const part = source(kind, text);
    const after = document.createElement('p');
    after.append(document.createElement('br'));
    if (block && block !== container) block.after(part, after);
    else container.append(part, after);
    saveActiveNotesPage();
    draw(editor);
    return part.nextElementSibling;
  }

  function insertSheet() {
    if (window.BrightdeskNotesLock.refuse()) return;
    const view = insert('sheet', rules.writeSheet(Array.from({ length: 4 }, () => Array(4).fill(''))));
    view.querySelector('td').focus();
    say('Type a number or a formula such as =SUM(A1:A3)');
  }

  window.BrightdeskNotesPartsWindow = Object.freeze({
    draw,
    prepare,
    forget: () => shownPictures.clear(),
    insertSheet,
    insertFile: (kind, file) => insert(kind, `${file.id}\n${file.fileName.replace(/\n/g, ' ')}`)
  });
})();
