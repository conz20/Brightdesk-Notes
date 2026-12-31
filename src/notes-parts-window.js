// Draws the parts inside a page: small spreadsheets that calculate, pictures, video recordings, file printouts and stickers.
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

  // Draws a picture as the page shows it: turned, and only the chosen part.
  const lookOf = ({ turned = 0, crop = null } = {}) => (turned || crop ? ` ${turned} ${crop || ''}` : '');
  async function addressOf(file, look) {
    const key = file.id + lookOf(look);
    if (key === file.id) return pictureAddress(file);
    if (!shownPictures.has(key)) {
      const picture = new Image();
      picture.src = await pictureAddress(file);
      await picture.decode();
      const { naturalWidth: width, naturalHeight: height } = picture;
      const isSide = look.turned % 180 !== 0;
      const [across, down] = isSide ? [height, width] : [width, height];
      const [left, top, partWidth, partHeight] = look.crop || [0, 0, 100, 100];
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((across * partWidth) / 100));
      canvas.height = Math.max(1, Math.round((down * partHeight) / 100));
      const context = canvas.getContext('2d');
      context.translate(across / 2 - (across * left) / 100, down / 2 - (down * top) / 100);
      context.rotate((look.turned * Math.PI) / 180);
      context.drawImage(picture, -width / 2, -height / 2);
      shownPictures.set(key, canvas.toDataURL('image/png'));
    }
    return shownPictures.get(key);
  }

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

  /* ---------- file printouts ---------- */
  const MOST_SHEETS = 60;
  const ACROSS = 1400;
  const shownSheets = new Map();
  let pdfTools = null;

  async function drawSheets(file) {
    pdfTools ||= import('./frame/pdfjs/pdf.min.mjs').then(tools => {
      tools.GlobalWorkerOptions.workerSrc = new URL('frame/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
      return tools;
    });
    const tools = await pdfTools;
    const { dataBase64 } = await window.brightdesk.readNotePdf(file);
    const task = tools.getDocument({ data: Uint8Array.from(atob(dataBase64), letter => letter.charCodeAt(0)), isEvalSupported: false, enableXfa: false });
    try {
      const paper = await task.promise;
      const sheets = [];
      for (let number = 1; number <= Math.min(paper.numPages, MOST_SHEETS); number++) {
        const page = await paper.getPage(number);
        const viewport = page.getViewport({ scale: ACROSS / page.getViewport({ scale: 1 }).width });
        const canvas = document.createElement('canvas');
        canvas.width = ACROSS;
        canvas.height = Math.min(Math.ceil(viewport.height), 8000);
        await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport, background: '#ffffff' }).promise;
        sheets.push(canvas.toDataURL('image/jpeg', 0.88));
        canvas.width = 0;
      }
      return { sheets, count: paper.numPages };
    } finally {
      await task.destroy();
    }
  }

  // The same file on two pages is drawn once.
  function sheetsOf(file) {
    if (!shownSheets.has(file.id)) {
      const drawing = drawSheets(file);
      shownSheets.set(file.id, drawing);
      drawing.then(
        done => shownSheets.set(file.id, done),
        () => shownSheets.delete(file.id)
      );
    }
    return shownSheets.get(file.id);
  }

  function showSheets(view, name, { sheets, count }) {
    const { make } = window.BrightdeskFrame;
    view.append(...sheets.map((src, index) => make('img', { src, alt: `${name}, page ${index + 1}`, className: 'notes-printout' })));
    if (count > sheets.length)
      view.append(
        make('p', { className: 'notes-part-missing', text: `The first ${sheets.length} of ${count} pages are shown. Open the file to see the rest.` })
      );
  }

  // Every look a picture has on a page, because it can stand there more than once.
  const looksOf = (page, file) => [...String(page.content).matchAll(new RegExp(`${file.id}\\n[^<]*`, 'g'))].map(found => rules.readFile(found[0]));

  // Reads the pictures and printouts of pages that are about to be printed.
  const prepare = pages =>
    Promise.allSettled(
      pages.flatMap(page =>
        (page.attachments || [])
          .filter(file => String(page.content).includes(file.id))
          .flatMap(file =>
            window.BrightdeskNotesWords.isPicture(file)
              ? looksOf(page, file).map(look => addressOf(file, look))
              : /\.pdf$/i.test(file.fileName)
                ? [sheetsOf(file)]
                : []
          )
      )
    );

  /* ---------- stickers ---------- */
  const stickers = window.BrightdeskNotesStickers;
  const stickerAddress = id => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(stickers.draw(id))}`;

  function drawSticker(block, view) {
    const { make } = window.BrightdeskFrame;
    const kept = stickers.read(block.textContent);
    if (!kept || !stickers.draw(kept.id)) {
      view.append(
        make('p', { className: 'notes-part-missing', text: 'This sticker is not in this copy of Notes.' }),
        make('div', { className: 'notes-part-tools' }, [removeButton(block, view)])
      );
      return;
    }
    const picture = make('img', { src: stickerAddress(kept.id), alt: kept.name, draggable: false });
    const show = size => {
      picture.style.width = `${stickers.SIZES[size]}px`;
      view.style.setProperty('--size', `${stickers.SIZES[size]}px`);
    };
    show(kept.size);
    const sizes = Object.keys(stickers.SIZES).map(size => {
      const button = make('button', { type: 'button', text: size[0].toUpperCase() + size.slice(1) });
      button.addEventListener('click', () => {
        block.textContent = stickers.write(kept.id, size);
        show(size);
        saveActiveNotesPage();
      });
      return button;
    });
    view.append(picture, make('div', { className: 'notes-part-tools' }, [...sizes, removeButton(block, view)]));
  }

  // Shows the whole picture with a frame on it. The frame is drawn with the mouse, a pen or the arrow keys.
  async function cropPicture(block, keep) {
    if (window.BrightdeskNotesPage.refuse()) return;
    const { make, dialog } = window.BrightdeskFrame;
    const look = rules.readFile(block.textContent);
    const file = (activeNotesPage()?.attachments || []).find(item => item.id === look.id);
    if (!file) return;
    let frame = look.crop || [0, 0, 100, 100];
    const mark = make('i');
    const stage = make('div', { className: 'notes-crop-stage', tabIndex: 0 }, [
      make('img', { src: await addressOf(file, { turned: look.turned }), alt: look.about || look.name, draggable: false }),
      mark
    ]);
    stage.setAttribute('role', 'group');
    stage.setAttribute('aria-label', 'Crop');
    const show = () => ['left', 'top', 'width', 'height'].forEach((side, index) => (mark.style[side] = `${frame[index]}%`));
    const limit = (value, least, most) => Math.round(Math.max(least, Math.min(most, value)));
    let from = null;
    const spot = event => {
      const box = stage.getBoundingClientRect();
      return [limit(((event.clientX - box.left) / box.width) * 100, 0, 100), limit(((event.clientY - box.top) / box.height) * 100, 0, 100)];
    };
    stage.addEventListener('pointerdown', event => {
      from = spot(event);
      stage.setPointerCapture(event.pointerId);
    });
    stage.addEventListener('pointermove', event => {
      if (!from) return;
      const to = spot(event);
      const next = [Math.min(from[0], to[0]), Math.min(from[1], to[1]), Math.abs(from[0] - to[0]), Math.abs(from[1] - to[1])];
      // A click is not a frame.
      if (next[2] < 5 || next[3] < 5) return;
      frame = next;
      show();
    });
    stage.addEventListener('pointerup', () => (from = null));
    // The arrows move the frame, and with Shift they change its size.
    stage.addEventListener('keydown', event => {
      const [x, y] = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[event.key] || [];
      if (x === undefined) return;
      event.preventDefault();
      const [left, top, width, height] = frame;
      frame = event.shiftKey
        ? [left, top, limit(width + x, 5, 100 - left), limit(height + y, 5, 100 - top)]
        : [limit(left + x, 0, 100 - width), limit(top + y, 0, 100 - height), width, height];
      show();
    });
    show();
    const box = dialog({ title: 'Crop', content: [stage], action: 'Crop', onAction: () => queueMicrotask(() => block.isConnected && keep(frame)) });
    box.classList.add('notes-crop-dialog');
    stage.focus();
  }

  // Turning a picture and describing it for people who cannot see it.
  function pictureTools(block, view) {
    const { make, ask } = window.BrightdeskFrame;
    const change = next => {
      if (window.BrightdeskNotesPage.refuse()) return;
      block.textContent = rules.writeFile({ ...rules.readFile(block.textContent), ...next });
      saveActiveNotesPage();
      view.replaceChildren();
      void drawFile(block, view, 'picture');
    };
    const button = (caption, action) => {
      const item = make('button', { type: 'button', text: caption });
      item.addEventListener('click', action);
      return item;
    };
    return [
      button('Rotate', () => {
        const { turned, crop } = rules.readFile(block.textContent);
        change({ turned: (turned + 90) % 360, crop: rules.turnCrop(crop) });
      }),
      button('Crop', () => void cropPicture(block, crop => change({ crop }))),
      button('Describe picture', async () => {
        const about = await ask('Describe picture', rules.readFile(block.textContent).about, { lines: 3 });
        if (about !== null && block.isConnected) change({ about });
      })
    ];
  }

  async function drawFile(block, view, kind) {
    const { make } = window.BrightdeskFrame;
    const look = rules.readFile(block.textContent);
    const { id, name, about } = look;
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
    // What was drawn before is there at once, so printing a section never has to wait.
    const known = kind === 'printout' && shownSheets.get(file.id);
    if (known?.sheets) {
      showSheets(view, name, known);
      view.append(tools);
      return;
    }
    if (kind === 'picture') tools.prepend(...pictureTools(block, view));
    if (kind === 'picture' && shownPictures.has(file.id + lookOf(look))) {
      view.append(make('img', { src: shownPictures.get(file.id + lookOf(look)), alt: about || name }), tools);
      return;
    }
    try {
      if (kind === 'printout') {
        view.append(note);
        note.textContent = `Drawing ${name}…`;
        const drawn = await sheetsOf(file);
        note.remove();
        showSheets(view, name, drawn);
      } else {
        view.append(
          kind === 'picture'
            ? make('img', { src: await addressOf(file, look), alt: about || name })
            : window.BrightdeskNotesRecorder.player(await videoAddress(file), 'video')
        );
      }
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
      else if (block.dataset.notesPart === 'sticker') drawSticker(block, view);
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
    if (window.BrightdeskNotesPage.refuse()) return;
    const view = insert('sheet', rules.writeSheet(Array.from({ length: 4 }, () => Array(4).fill(''))));
    view.querySelector('td').focus();
    say('Type a number or a formula such as =SUM(A1:A3)');
  }

  window.BrightdeskNotesPartsWindow = Object.freeze({
    draw,
    prepare,
    forget: () => {
      shownPictures.clear();
      shownSheets.clear();
    },
    stickerAddress,
    insertSticker: id => insert('sticker', stickers.write(id, 'medium')),
    insertSheet,
    insertFile: (kind, file) => insert(kind, `${file.id}\n${file.fileName.replace(/\n/g, ' ')}`)
  });
})();
