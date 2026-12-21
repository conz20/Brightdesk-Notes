// The File area: a full page with its own list at the side, and the Print page with a preview of the real paper.
(() => {
  'use strict';

  const PATHS = {
    back: 'M14 6l-6 6 6 6M8 12h11',
    home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
    new: 'M6 3h8l4 4v14H6zM14 3v4h4M12 11v6M9 14h6',
    open: 'M3 6h6l2 2h9v3M3 6v13h15l3-8H7l-3 8',
    recent: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l4 2',
    computer: 'M3 5h18v11H3zM9 20h6M12 16v4',
    file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
    print: 'M7 9V3h10v6M5 9h14v8h-3M8 17H5V9M8 14h8v7H8z',
    pdf: 'M6 3h8l4 4v14H6zM14 3v4h4M9 17v-5h1.500a1.500 1.500 0 0 1 0 3H9M14 17v-5h3',
    pages: 'M8 3h8l3 3v12H8zM16 3v3h3M5 6v15h11',
    onePage: 'M6 3h8l4 4v14H6zM14 3v4h4',
    two: 'M4 4h7v16H4zM13 4h7v16h-7zM6 8h3M15 8h3',
    collate: 'M3 7h6v10H3zM9 7h6v10M15 7h6v10h-6',
    portrait: 'M6 3h12v18H6z',
    landscape: 'M3 6h18v12H3z',
    margins: 'M5 3h14v18H5zM8 3v18M16 3v18M5 6h14M5 18h14',
    perSheet: 'M5 3h14v18H5zM12 3v18M5 12h14',
    colour: 'M12 3a9 9 0 1 0 0 18c2 0 2-2 1-3s0-3 2-3h3a3 3 0 0 0 3-3c0-5-4-9-9-9zM8 9v.010M12 7v.010M16 9v.010M7 13v.010',
    email: 'M3 6h18v12H3zM3 7l9 7 9-7',
    export: 'M5 4h9v5M5 4v16h14v-5M11 13h10M18 9l4 4-4 4',
    slide: 'M3 6h18v12H3z',
    notesPage: 'M5 3h14v18H5zM8 6h8v6H8zM8 15h8M8 18h6',
    outline: 'M5 3h14v18H5zM8 8h8M10 12h6M10 16h6',
    handout: 'M5 3h14v18H5zM8 6h8v5H8zM8 13h8v5H8z'
  };

  const STYLES = `
.bd-file-area { --fa-fill: var(--bd-fill, var(--pl-fill)); --fa-accent: var(--bd-accent2, var(--pl-accent)); --fa-ink: var(--bd-ink2, var(--pl-ink)); --fa-quiet: var(--bd-quiet, var(--pl-muted)); --fa-rule: var(--bd-rule, var(--pl-line)); --fa-field: var(--bd-field, var(--pl-field)); --fa-back: var(--bd-ribbon, var(--pl-pane)); --fa-tint: var(--bd-tint, var(--pl-tint)); --fa-rail: var(--fa-fill); --fa-rail-ink: #fff; --fa-desk: #e3e3e7; position: fixed; z-index: 60; inset: 40px 0 0; display: grid; grid-template-columns: 178px minmax(0, 1fr); color: var(--fa-ink); background: var(--fa-back); font-size: 13.5px; }
.bd-file-area[hidden] { display: none; }
html:is(.bd-dark, .pages-dark-mode) .bd-file-area { --fa-rail: #2b2b30; --fa-desk: #151517; }
.bd-file-area button, .bd-file-area input { font: inherit; }
.bd-file-area svg { fill: none; stroke: currentColor; stroke-linecap: round; stroke-linejoin: round; stroke-width: 1.5; }
.bd-file-rail { display: flex; flex-direction: column; min-height: 0; padding: 8px 0 12px; overflow-y: auto; color: var(--fa-rail-ink); background: var(--fa-rail); }
.bd-file-rail button { display: flex; flex: 0 0 auto; align-items: center; gap: 11px; height: 37px; margin: 0; padding: 0 18px; color: inherit; background: transparent; border: 0; border-radius: 0; box-shadow: none; text-align: left; cursor: pointer; }
.bd-file-rail button:hover { background: rgba(255, 255, 255, .16); }
.bd-file-rail button[aria-current="page"] { background: rgba(0, 0, 0, .28); box-shadow: inset 3px 0 0 #fff; font-weight: 600; }
.bd-file-rail .is-plain { padding-left: 47px; }
.bd-file-rail .is-back { height: 46px; padding: 0 14px; }
.bd-file-rail .is-back svg { width: 27px; height: 27px; padding: 3px; border: 1.5px solid currentColor; border-radius: 50%; }
.bd-file-rail hr { width: auto; margin: 8px 18px; border: 0; border-top: 1px solid rgba(255, 255, 255, .38); }
.bd-file-rail .is-low { margin-top: auto; }
.bd-file-rail button:focus-visible { outline: 2px solid #fff; outline-offset: -3px; }
.bd-file-page { min-width: 0; min-height: 0; padding: 26px 34px; overflow: auto; }
.bd-file-page h1 { margin: 0 0 22px; color: var(--fa-ink); font-size: 31px; font-weight: 300; line-height: 1.2; }
.bd-file-page h2 { margin: 22px 0 9px; color: var(--fa-accent); font-size: 17px; font-weight: 400; }
.bd-file-page p { max-width: 560px; margin: 0 0 12px; color: var(--fa-quiet); line-height: 1.5; }
.bd-file-tiles { display: flex; flex-wrap: wrap; gap: 18px; }
.bd-file-tile { display: grid; gap: 9px; width: 148px; padding: 0; color: var(--fa-ink); background: none; border: 0; text-align: center; cursor: pointer; }
.bd-file-tile span:first-child { display: grid; place-items: center; height: 168px; color: var(--fa-accent); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 4px; }
.bd-file-tile.is-wide span:first-child { height: 96px; }
.bd-file-tile:hover span:first-child { border-color: var(--fa-accent); box-shadow: 0 0 0 1px var(--fa-accent); }
.bd-file-rows { display: grid; max-width: 640px; }
.bd-file-row { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; align-items: center; gap: 12px; width: 100%; min-height: 50px; padding: 6px 12px; color: var(--fa-ink); background: transparent; border: 0; border-bottom: 1px solid var(--fa-rule); border-radius: 0; text-align: left; cursor: pointer; }
.bd-file-row:hover { background: var(--fa-tint); }
.bd-file-row svg { color: var(--fa-accent); }
.bd-file-row b, .bd-file-row small { display: block; overflow: hidden; font-weight: 400; text-overflow: ellipsis; white-space: nowrap; }
.bd-file-row small, .bd-file-row time { color: var(--fa-quiet); font-size: 12px; }
.bd-file-facts { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 9px 26px; margin: 0; }
.bd-file-facts dt { color: var(--fa-quiet); }
.bd-file-facts dd { margin: 0; overflow-wrap: anywhere; }
.bd-file-print { display: grid; grid-template-columns: 318px minmax(0, 1fr); padding: 0; overflow: hidden; }
.bd-print-choices { min-height: 0; padding: 22px 24px 26px; overflow-y: auto; border-right: 1px solid var(--fa-rule); }
.bd-print-choices h1 { margin-bottom: 16px; }
.bd-print-choices h2 { margin: 18px 0 7px; }
.bd-print-top { display: flex; align-items: flex-start; gap: 18px; }
.bd-print-go { display: grid; place-items: center; gap: 4px; width: 84px; height: 84px; padding: 8px; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 3px; cursor: pointer; }
.bd-print-go:hover:not(:disabled) { background: var(--fa-tint); border-color: var(--fa-accent); }
.bd-print-go:disabled { opacity: .5; cursor: default; }
.bd-print-top label { display: flex; align-items: center; gap: 9px; margin: 0; }
.bd-file-area input:is([type="number"], [type="text"]) { box-sizing: border-box; height: 30px; padding: 0 8px; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 3px; }
.bd-print-top input { width: 66px; }
.bd-print-box { display: grid; grid-template-columns: 30px minmax(0, 1fr) 12px; align-items: center; gap: 10px; box-sizing: border-box; width: 100%; min-height: 46px; margin: 0 0 6px; padding: 5px 10px; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 3px; text-align: left; cursor: pointer; }
.bd-print-box:hover:not(:disabled) { border-color: var(--fa-accent); }
.bd-print-box:disabled { opacity: .5; cursor: default; }
.bd-print-box::after { content: ""; width: 5px; height: 5px; margin-top: -3px; border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); }
.bd-print-box :is(b, small), .bd-print-menu :is(b, small) { display: block; overflow: hidden; font-weight: 400; line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; }
.bd-print-box small, .bd-print-menu small { color: var(--fa-quiet); font-size: 12px; }
.bd-print-pages { display: flex; align-items: center; gap: 10px; margin: 0 0 8px; }
.bd-print-pages input { flex: 1; min-width: 0; }
.bd-print-link { display: block; margin: 0 0 4px auto; padding: 2px 0; color: var(--fa-accent); background: none; border: 0; text-decoration: underline; cursor: pointer; }
.bd-print-said { min-height: 18px; margin: 12px 0 0 !important; }
.bd-print-said.is-problem { color: #b3261e; }
html:is(.bd-dark, .pages-dark-mode) .bd-print-said.is-problem { color: #ffb4ab; }
.bd-print-menu { position: fixed; inset: auto; box-sizing: border-box; max-height: 70vh; margin: 0; padding: 4px; overflow-y: auto; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 4px; box-shadow: 0 8px 26px rgba(0, 0, 0, .28); font-size: 13.5px; }
.bd-print-menu button { display: grid; grid-template-columns: 30px minmax(0, 1fr); align-items: center; gap: 10px; width: 100%; min-height: 38px; padding: 4px 8px; color: var(--fa-ink); background: transparent; border: 1px solid transparent; border-radius: 3px; text-align: left; cursor: pointer; }
.bd-print-menu button:hover, .bd-print-menu button:focus-visible { background: var(--fa-tint); }
.bd-print-menu button[aria-checked="true"] { background: var(--fa-tint); border-color: var(--fa-accent); }
.bd-print-menu h3 { margin: 7px 8px 5px; font-size: 13px; font-weight: 600; }
.bd-print-menu .is-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; }
.bd-print-menu .is-grid button { grid-template-columns: 1fr; justify-items: center; gap: 3px; padding: 8px 4px; text-align: center; font-size: 12.5px; }
.bd-print-menu hr { margin: 5px 0; border: 0; border-top: 1px solid var(--fa-rule); }
.bd-print-menu .is-tick::before { content: ""; justify-self: center; width: 5px; height: 10px; }
.bd-print-menu .is-tick[aria-checked="true"] { background: transparent; border-color: transparent; }
.bd-print-menu .is-tick[aria-checked="true"]::before { border: solid var(--fa-accent); border-width: 0 2px 2px 0; transform: rotate(45deg); }
.bd-print-view { display: grid; grid-template-rows: minmax(0, 1fr) 36px; min-width: 0; min-height: 0; }
.bd-print-desk { display: flex; min-height: 0; padding: 22px; overflow: auto; background: var(--fa-desk); }
.bd-print-desk[aria-busy="true"] .bd-print-sheet { opacity: .55; }
.bd-print-sheet { position: relative; flex: 0 0 auto; margin: auto; background: #fff; box-shadow: 0 1px 8px rgba(0, 0, 0, .3); }
.bd-print-sheet canvas { position: absolute; display: block; }
.bd-print-sheet.is-grey canvas { filter: grayscale(1); }
.bd-print-desk > p { margin: auto; }
.bd-print-bar { display: flex; align-items: center; gap: 7px; padding: 0 14px; color: var(--fa-quiet); border-top: 1px solid var(--fa-rule); }
.bd-print-bar button { min-width: 26px; height: 25px; padding: 0 7px; color: var(--fa-ink); background: transparent; border: 0; border-radius: 3px; cursor: pointer; }
.bd-print-bar button:hover:not(:disabled) { background: var(--fa-tint); }
.bd-print-bar button:disabled { opacity: .4; cursor: default; }
.bd-print-bar input[type="text"] { width: 42px; height: 24px; text-align: center; }
.bd-print-bar input[type="range"] { width: 120px; accent-color: var(--fa-accent); }
.bd-print-bar .is-space { flex: 1; }
.bd-file-area :is(button, input):focus-visible, .bd-print-menu button:focus-visible { outline: 2px solid var(--fa-accent); outline-offset: 1px; }
.bd-file-area .bd-file-rail button:focus-visible { outline-color: #fff; }
.bd-file-export { display: grid; grid-template-columns: minmax(250px, 340px) minmax(0, 1fr); gap: 30px; max-width: 900px; }
.bd-file-export .bd-file-row { grid-template-columns: 30px minmax(0, 1fr); border-bottom: 0; }
.bd-file-export .bd-file-row[aria-pressed="true"] { background: var(--fa-tint); box-shadow: inset 0 0 0 1px var(--fa-accent); }
.bd-file-export h2 { margin-top: 0; }
@media (max-width: 1000px) { .bd-file-area { grid-template-columns: 148px minmax(0, 1fr); } .bd-file-rail button { padding: 0 13px; } .bd-file-rail .is-plain { padding-left: 42px; } .bd-file-print { grid-template-columns: 280px minmax(0, 1fr); } .bd-print-choices { padding: 18px 16px; } }
@media print { .bd-file-area, .bd-print-menu { display: none !important; } }`;

  const rules = window.BrightdeskPrintSettings;
  const PDF_PRINTER = {
    id: '',
    caption: 'Save as PDF',
    note: 'Makes a file you can keep or send',
    drawing: 'pdf'
  };
  const PRINTER_KEY = 'brightdesk-printer';

  function make(tag, { text, ...properties } = {}, children = []) {
    const element = Object.assign(document.createElement(tag), properties);
    if (text !== undefined) element.textContent = text;
    element.append(...children.filter(Boolean));
    return element;
  }

  function icon(name, size = 19) {
    const drawing = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    drawing.setAttribute('viewBox', '0 0 24 24');
    drawing.setAttribute('width', size);
    drawing.setAttribute('height', size);
    drawing.setAttribute('aria-hidden', 'true');
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    line.setAttribute('d', PATHS[name] || PATHS.file);
    drawing.append(line);
    return drawing;
  }

  const twoLines = (caption, note) => make('span', {}, [make('b', { text: caption }), note && make('small', { text: note })]);

  let pdfTools = null;
  function readPdfTools() {
    pdfTools ||= import('./pdfjs/pdf.min.mjs').then(tools => {
      tools.GlobalWorkerOptions.workerSrc = new URL('frame/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
      return tools;
    });
    return pdfTools;
  }

  /* ---------- the Print page ---------- */
  function createPrintPage(product) {
    const choices = {
      ...rules.DEFAULTS,
      printer: localStorage.getItem(PRINTER_KEY) || '',
      ownPages: Boolean(product.paper)
    };
    const range = { range: 'all', pages: '', current: 1 };
    const layouts = product.layouts;
    const layout = layouts
      ? {
          id: layouts.list[0].id,
          options: new Set(layouts.options.filter(option => option.on).map(option => option.id))
        }
      : null;
    if (layouts) choices.landscape = layouts.list[0].landscape === true;
    let scope = product.scopes?.[0].id;
    let printers = [PDF_PRINTER];
    let file = null;
    let sheets = [];
    let sheetAt = 0;
    let zoom = 0;
    let turn = 0;
    let drawing = 0;
    let busy = false;

    const root = make('section', { className: 'bd-file-page bd-file-print' });
    const go = make('button', { type: 'button', className: 'bd-print-go' }, [icon('print', 34), make('span', { text: 'Print' })]);
    const copies = make('input', {
      type: 'number',
      min: 1,
      max: 999,
      value: 1
    });
    copies.setAttribute('aria-label', 'Copies');
    const boxes = make('div');
    const pagesInput = make('input', {
      type: 'text',
      placeholder: 'For example 1, 3-5'
    });
    pagesInput.setAttribute('aria-label', product.pageWord === 'slide' ? 'Slides' : 'Pages');
    const said = make('p', { className: 'bd-print-said' });
    said.setAttribute('role', 'status');
    const desk = make('div', { className: 'bd-print-desk', tabIndex: 0 });
    desk.setAttribute('aria-label', 'Preview');
    const wordNow = () => (layoutNow()?.sheetWord ? 'sheet' : product.pageWord || 'page');

    const say = (text, problem = false) => {
      said.textContent = text;
      said.classList.toggle('is-problem', problem);
    };
    const layoutNow = () => layouts?.list.find(item => item.id === layout.id);
    const toPdf = () => choices.printer === '';
    const currentChoices = () => ({
      ...choices,
      ...(product.paper ? product.paper.read() : {}),
      ownPages: Boolean(product.paper) || Boolean(layoutNow()?.ownPages)
    });

    /* the preview */
    const before = make('button', { type: 'button', text: '◀' });
    before.setAttribute('aria-label', 'Previous sheet');
    const after = make('button', { type: 'button', text: '▶' });
    after.setAttribute('aria-label', 'Next sheet');
    const place = make('input', {
      type: 'text',
      inputMode: 'numeric',
      value: '1'
    });
    place.setAttribute('aria-label', 'Sheet number');
    const total = make('span');
    const fit = make('button', {
      type: 'button',
      text: 'Fit',
      title: 'Show the whole sheet'
    });
    const slider = make('input', {
      type: 'range',
      min: 25,
      max: 200,
      value: 100
    });
    slider.setAttribute('aria-label', 'Zoom');
    const percent = make('span');

    async function draw() {
      const mine = (drawing += 1);
      const at = sheetAt;
      before.disabled = at === 0;
      after.disabled = at >= sheets.length - 1;
      place.value = String(sheets.length ? at + 1 : 0);
      total.textContent = `of ${sheets.length}`;
      if (!sheets.length) return;
      const pages = await Promise.all(sheets[at].map(number => file.getPage(number)));
      if (mine !== drawing) return;
      const size = pages[0].getViewport({ scale: 1 });
      const many = toPdf() ? 1 : choices.perSheet;
      const turned = many === 2 || many === 6;
      const paper = turned ? { width: size.height, height: size.width } : { width: size.width, height: size.height };
      const across = Math.ceil(Math.sqrt(many)) === Math.sqrt(many) ? Math.sqrt(many) : paper.width > paper.height ? (many === 2 ? 2 : 3) : many === 2 ? 1 : 2;
      const down = many / across;
      const room = Math.min((desk.clientWidth - 44) / paper.width, (desk.clientHeight - 44) / paper.height);
      const scale = Math.max(0.05, zoom ? (zoom / 100) * (96 / 72) : room);
      const shown = Math.round(scale * 75);
      slider.value = String(shown);
      percent.textContent = `${shown}%`;
      const sheet = make('div', { className: 'bd-print-sheet' });
      sheet.classList.toggle('is-grey', !toPdf() && !choices.colour);
      sheet.style.width = `${paper.width * scale}px`;
      sheet.style.height = `${paper.height * scale}px`;
      const cell = {
        width: (paper.width * scale) / across,
        height: (paper.height * scale) / down
      };
      const pageScale = Math.min(cell.width / size.width, cell.height / size.height) * (many > 1 ? 0.94 : 1);
      const sharp = window.devicePixelRatio || 1;
      await Promise.all(
        pages.map((page, index) => {
          const viewport = page.getViewport({ scale: pageScale * sharp });
          const canvas = make('canvas', {
            width: Math.ceil(viewport.width),
            height: Math.ceil(viewport.height)
          });
          const width = viewport.width / sharp;
          const height = viewport.height / sharp;
          Object.assign(canvas.style, {
            width: `${width}px`,
            height: `${height}px`,
            left: `${(index % across) * cell.width + (cell.width - width) / 2}px`,
            top: `${Math.floor(index / across) * cell.height + (cell.height - height) / 2}px`
          });
          sheet.append(canvas);
          return page.render({ canvas, viewport }).promise;
        })
      );
      if (mine === drawing) desk.replaceChildren(sheet);
    }

    function arrangeSheets() {
      const chosen = file ? rules.choosePages(range, file.numPages) : [];
      if (chosen === null) {
        say(`Type ${wordNow()} numbers such as 1, 3-5. There ${file.numPages === 1 ? 'is' : 'are'} ${file.numPages}.`, true);
        sheets = [];
      } else if (!chosen.length && file) {
        say(`There is no even ${wordNow()} to print.`, true);
        sheets = [];
      } else {
        say('');
        sheets = rules.makeSheets(chosen, toPdf() ? 1 : choices.perSheet);
      }
      sheetAt = Math.min(sheetAt, Math.max(0, sheets.length - 1));
      go.disabled = busy || !sheets.length;
      if (!sheets.length) desk.replaceChildren();
      return draw();
    }

    // Makes the paper again. Needed when something changes what is on each page.
    async function refresh() {
      const mine = (turn += 1);
      desk.setAttribute('aria-busy', 'true');
      go.disabled = true;
      try {
        if (layouts) layouts.choose(layout.id, [...layout.options]);
        if (product.scopes) product.chooseScope(scope);
        const [tools, data] = await Promise.all([readPdfTools(), window.brightdesk.printPreview(currentChoices())]);
        if (mine !== turn) return;
        const opened = await tools.getDocument({
          data: new Uint8Array(data),
          isEvalSupported: false
        }).promise;
        if (mine !== turn) {
          void opened.loadingTask.destroy();
          return;
        }
        void file?.loadingTask.destroy();
        file = opened;
        await arrangeSheets();
      } catch (error) {
        console.error('The preview could not be made.', error);
        if (mine === turn) {
          file = null;
          sheets = [];
          desk.replaceChildren(make('p', { text: 'The preview could not be made.' }));
        }
      } finally {
        if (mine === turn) desk.removeAttribute('aria-busy');
      }
    }

    const step = by => {
      const next = sheetAt + by;
      if (next < 0 || next >= sheets.length) return;
      sheetAt = next;
      void draw();
    };
    before.addEventListener('click', () => step(-1));
    after.addEventListener('click', () => step(1));
    place.addEventListener('change', () => {
      const wanted = Number(place.value);
      if (Number.isInteger(wanted) && wanted >= 1) sheetAt = Math.min(wanted, sheets.length) - 1;
      void draw();
    });
    desk.addEventListener('keydown', event => {
      if (event.key === 'PageDown' || event.key === 'PageUp') {
        event.preventDefault();
        step(event.key === 'PageDown' ? 1 : -1);
      }
    });
    slider.addEventListener('input', () => {
      zoom = Number(slider.value);
      void draw();
    });
    fit.addEventListener('click', () => {
      zoom = 0;
      void draw();
    });
    new ResizeObserver(() => {
      if (!zoom && sheets.length && root.isConnected) void draw();
    }).observe(desk);

    /* the choices */
    function openMenu(button, label, build) {
      document.querySelector('.bd-print-menu')?.remove();
      const list = make('div', { className: 'bd-print-menu', popover: 'auto' });
      list.setAttribute('role', 'group');
      list.setAttribute('aria-label', label);
      build(list);
      list.addEventListener('toggle', event => {
        if (event.newState === 'closed') list.remove();
      });
      list.addEventListener('keydown', event => {
        if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
        event.preventDefault();
        const all = [...list.querySelectorAll('button')];
        all[(all.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus();
      });
      root.append(list);
      list.showPopover();
      const at = button.getBoundingClientRect();
      list.style.width = `${at.width}px`;
      list.style.left = `${at.left}px`;
      list.style.top = `${Math.max(46, Math.min(at.bottom + 2, window.innerHeight - list.offsetHeight - 8))}px`;
      (list.querySelector('[aria-checked="true"]') || list.querySelector('button'))?.focus();
      return list;
    }

    function item(list, { caption, note, drawing: drawn, current, tick }, pick) {
      const button = make('button', { type: 'button', className: tick ? 'is-tick' : '' }, [!tick && icon(drawn, 22), twoLines(caption, note)]);
      button.setAttribute('role', tick ? 'menuitemcheckbox' : 'menuitemradio');
      button.setAttribute('aria-checked', String(current === true));
      button.addEventListener('click', pick);
      list.append(button);
      return button;
    }

    function box(label, options, value, pick, disabled = false) {
      const now = options.find(option => option.id === value) || options[0];
      const button = make('button', { type: 'button', className: 'bd-print-box', disabled }, [icon(now.drawing, 24), twoLines(now.caption, now.note)]);
      button.setAttribute('aria-label', `${label}: ${now.caption}`);
      button.setAttribute('aria-haspopup', 'true');
      button.addEventListener('click', () => {
        const list = openMenu(button, label, place =>
          options.forEach(option =>
            item(place, { ...option, current: option.id === now.id }, () => {
              list.hidePopover();
              pick(option.id);
              drawChoices(label);
            })
          )
        );
      });
      button.dataset.choice = label;
      boxes.append(button);
      return button;
    }

    function layoutBox() {
      const now = layoutNow();
      const button = make('button', { type: 'button', className: 'bd-print-box' }, [icon(now.drawing, 24), twoLines(now.caption, now.note)]);
      button.setAttribute('aria-label', `Print layout: ${now.caption}`);
      button.setAttribute('aria-haspopup', 'true');
      button.dataset.choice = 'Print layout';
      button.addEventListener('click', () => {
        const list = openMenu(button, 'Print layout', place => {
          for (const group of [...new Set(layouts.list.map(entry => entry.group))]) {
            const grid = make('div', { className: 'is-grid' });
            place.append(make('h3', { text: group }), grid);
            layouts.list
              .filter(entry => entry.group === group)
              .forEach(entry =>
                item(
                  grid,
                  {
                    caption: entry.short || entry.caption,
                    drawing: entry.drawing,
                    current: entry.id === now.id
                  },
                  () => {
                    list.hidePopover();
                    layout.id = entry.id;
                    choices.landscape = entry.landscape === true;
                    drawChoices('Print layout');
                    void refresh();
                  }
                )
              );
          }
          place.append(make('hr'));
          layouts.options.forEach(option => {
            const line = item(
              place,
              {
                caption: option.caption,
                tick: true,
                current: layout.options.has(option.id)
              },
              () => {
                if (!layout.options.delete(option.id)) layout.options.add(option.id);
                line.setAttribute('aria-checked', String(layout.options.has(option.id)));
                void refresh();
              }
            );
          });
        });
      });
      boxes.append(button);
    }

    function drawChoices(focus) {
      boxes.replaceChildren(make('h2', { text: 'Printer' }));
      box('Printer', printers, choices.printer, id => {
        choices.printer = id;
        localStorage.setItem(PRINTER_KEY, id);
        void arrangeSheets();
      });
      const system = make('button', {
        type: 'button',
        className: 'bd-print-link',
        text: 'Use the print window of this computer'
      });
      system.addEventListener('click', () => void printWith(() => window.brightdesk.printWithSystem(currentChoices())));
      boxes.append(system, make('h2', { text: 'Settings' }));
      if (product.scopes) {
        box(
          'What to print',
          product.scopes.map(entry => ({ drawing: 'pages', ...entry })),
          scope,
          id => {
            scope = id;
            void refresh();
          }
        );
      }
      const word = wordNow();
      const ranges = [
        {
          id: 'all',
          caption: `Print all ${word}s`,
          note: 'The whole thing',
          drawing: 'pages'
        },
        {
          id: 'current',
          caption: `Print the ${word} in the preview`,
          note: 'Only the one you are looking at',
          drawing: 'onePage'
        },
        {
          id: 'custom',
          caption: 'Custom print',
          note: `Type the ${word} numbers`,
          drawing: 'pages'
        },
        {
          id: 'odd',
          caption: `Only print odd ${word}s`,
          note: '1, 3, 5',
          drawing: 'pages'
        },
        {
          id: 'even',
          caption: `Only print even ${word}s`,
          note: '2, 4, 6',
          drawing: 'pages'
        }
      ];
      box('Print range', ranges, range.range, id => {
        if (id === 'current') range.current = sheets[sheetAt]?.[0] || 1;
        range.range = id;
        if (id !== 'custom') {
          range.pages = '';
          pagesInput.value = '';
        }
        void arrangeSheets();
      });
      boxes.append(make('label', { className: 'bd-print-pages' }, [`${word[0].toUpperCase()}${word.slice(1)}s:`, pagesInput]));
      if (layouts) layoutBox();
      const pdf = toPdf();
      box(
        'Sides',
        [
          {
            id: 'one',
            caption: 'Print one sided',
            note: 'Only print on one side',
            drawing: 'onePage'
          },
          {
            id: 'long',
            caption: 'Print on both sides',
            note: 'Flip pages on the long edge',
            drawing: 'two'
          },
          {
            id: 'short',
            caption: 'Print on both sides',
            note: 'Flip pages on the short edge',
            drawing: 'two'
          }
        ],
        choices.sides,
        id => {
          choices.sides = id;
        },
        pdf
      );
      box(
        'Collate',
        [
          {
            id: true,
            caption: 'Collated',
            note: '1,2,3   1,2,3   1,2,3',
            drawing: 'collate'
          },
          {
            id: false,
            caption: 'Uncollated',
            note: '1,1,1   2,2,2   3,3,3',
            drawing: 'collate'
          }
        ],
        choices.collate,
        id => {
          choices.collate = id;
        },
        pdf
      );
      const paper = currentChoices();
      const change = part => {
        if (product.paper) product.paper.write(part);
        else Object.assign(choices, part);
        void refresh();
      };
      box(
        'Orientation',
        [
          { id: false, caption: 'Portrait orientation', drawing: 'portrait' },
          { id: true, caption: 'Landscape orientation', drawing: 'landscape' }
        ],
        paper.landscape,
        id => change({ landscape: id })
      );
      const papers = product.paper?.papers || Object.keys(rules.PAPERS);
      box(
        'Paper size',
        papers.map(id => {
          const [caption, width, height] = rules.PAPERS[id];
          return {
            id,
            caption,
            note: `${width / 10} cm x ${height / 10} cm`,
            drawing: 'portrait'
          };
        }),
        paper.paper,
        id => change({ paper: id })
      );
      const cm = inches => `${(inches * 2.54).toFixed(2)} cm`;
      const margins = product.paper?.margins || Object.keys(rules.MARGINS);
      if (margins.length && !layoutNow()?.ownPages) {
        box(
          'Margins',
          margins.map(id => {
            const [caption, upright, sideways] = rules.MARGINS[id];
            return {
              id,
              caption,
              note: `Top and bottom ${cm(upright)}, sides ${cm(sideways)}`,
              drawing: 'margins'
            };
          }),
          paper.margins,
          id => change({ margins: id })
        );
      }
      box(
        'Pages per sheet',
        rules.PER_SHEET.map(count => ({
          id: count,
          caption: `${count} ${count === 1 ? 'page' : 'pages'} per sheet`,
          drawing: count === 1 ? 'onePage' : 'perSheet'
        })),
        pdf ? 1 : choices.perSheet,
        id => {
          choices.perSheet = id;
          void arrangeSheets();
        },
        pdf
      );
      box(
        'Colour',
        [
          { id: true, caption: 'Colour', drawing: 'colour' },
          { id: false, caption: 'Black and white', drawing: 'colour' }
        ],
        choices.colour,
        id => {
          choices.colour = id;
          void draw();
        },
        pdf
      );
      copies.disabled = pdf;
      go.lastElementChild.textContent = pdf ? 'Save PDF' : 'Print';
      if (focus) boxes.querySelector(`[data-choice="${focus}"]`)?.focus();
    }

    async function printWith(action) {
      busy = true;
      go.disabled = true;
      say('Sending to the printer…');
      try {
        const { printed, cancelled, reason } = await action();
        if (printed) say('Sent to the printer.');
        else if (cancelled) say('Printing was cancelled.');
        else say(`The printer did not take it. ${reason}`.trim(), true);
      } catch (error) {
        console.error('Printing did not work.', error);
        say('Printing did not work. Check that the printer is on and connected.', true);
      } finally {
        busy = false;
        go.disabled = !sheets.length;
      }
    }

    copies.addEventListener('change', () => {
      choices.copies = Math.min(999, Math.max(1, Math.round(Number(copies.value)) || 1));
      copies.value = String(choices.copies);
    });
    pagesInput.addEventListener('input', () => {
      range.pages = pagesInput.value;
      const wanted = range.pages.trim() ? 'custom' : 'all';
      if (wanted !== range.range) {
        range.range = wanted;
        const at = pagesInput.selectionStart;
        drawChoices();
        pagesInput.focus();
        pagesInput.setSelectionRange(at, at);
      }
      void arrangeSheets();
    });
    go.addEventListener('click', async () => {
      const pages = sheets.flat();
      if (!toPdf()) return printWith(() => window.brightdesk.printDocument(currentChoices(), pages, file.numPages));
      try {
        const { canceled } = await window.brightdesk.savePrintedPdf(currentChoices(), pages, file.numPages, product.subject());
        if (!canceled) say('PDF saved.');
      } catch (error) {
        console.error('The PDF could not be saved.', error);
        say('The PDF could not be saved. Choose another place and try again.', true);
      }
    });

    root.append(
      make('div', { className: 'bd-print-choices' }, [
        make('h1', { text: 'Print' }),
        make('div', { className: 'bd-print-top' }, [go, make('label', {}, ['Copies:', copies])]),
        boxes,
        said
      ]),
      make('div', { className: 'bd-print-view' }, [
        desk,
        make('div', { className: 'bd-print-bar' }, [before, place, total, after, make('span', { className: 'is-space' }), percent, slider, fit])
      ])
    );
    return {
      root,
      async open() {
        drawChoices();
        void refresh();
        try {
          const found = await window.brightdesk.listPrinters();
          printers = [
            ...found.map(({ name, displayName }) => ({
              id: name,
              caption: displayName,
              note: 'On this computer',
              drawing: 'print'
            })),
            PDF_PRINTER
          ];
        } catch (error) {
          console.warn('The printers could not be listed.', error);
        }
        // The last printer is used again while it is still there. Without one, the first printer is offered.
        const remembered = localStorage.getItem(PRINTER_KEY);
        choices.printer = printers.some(printer => printer.id === remembered) ? remembered : printers[0].id;
        drawChoices();
        if (file) void arrangeSheets();
      },
      close() {
        turn += 1;
        drawing += 1;
        void file?.loadingTask.destroy();
        file = null;
        sheets = [];
        desk.replaceChildren();
        layouts?.choose(null, []);
        product.chooseScope?.(null);
      }
    };
  }

  /* ---------- the other pages ---------- */
  function create(product) {
    const styles = new CSSStyleSheet();
    styles.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, styles];
    const rail = make('nav', { className: 'bd-file-rail' });
    rail.setAttribute('aria-label', 'File');
    const area = make('div', { className: 'bd-file-area', hidden: true }, [rail]);
    document.body.append(area);
    let printPage = null;
    let openId = null;
    let returnTo = null;

    const then = action => async () => {
      close();
      await action();
    };
    const page = (title, ...children) => make('section', { className: 'bd-file-page' }, [make('h1', { text: title }), ...children]);
    const row = (drawn, caption, note, action, end) => {
      const button = make('button', { type: 'button', className: 'bd-file-row' }, [icon(drawn, 24), twoLines(caption, note), end]);
      button.addEventListener('click', action);
      return button;
    };
    const rows = children => make('div', { className: 'bd-file-rows' }, children);

    // Pictures of the ready-made work this product comes with.
    const gallery =
      product.templates &&
      window.BrightdeskTemplateGallery.create({ ...product.templates, open: (id, choice) => then(() => product.templates.open(id, choice))() }, { area });

    // Like Word, whatever starts something new is a card with a picture of what opens. The empty one comes first.
    const starts = gallery
      ? (product.create || [])
          .map(({ caption, about, picture, pick }, at) => ({ id: at ? picture : 'blank', caption, about, pick: then(pick) }))
          .filter(({ id }) => id)
      : [];
    const otherTiles = () => (product.create || []).filter(({ picture }, at) => !gallery || (at > 0 && !picture));
    const newTiles = () =>
      otherTiles().length > 0 &&
      make(
        'div',
        { className: 'bd-file-tiles' },
        otherTiles().map(({ caption, drawing: drawn = 'new', wide, pick }) => {
          const tile = make(
            'button',
            {
              type: 'button',
              className: `bd-file-tile${wide ? ' is-wide' : ''}`
            },
            [make('span', {}, [icon(drawn, 38)]), make('span', { text: caption })]
          );
          tile.addEventListener('click', then(pick));
          return tile;
        })
      );

    function recentRows() {
      const list = rows([]);
      void product.recent
        .list()
        .then(found =>
          list.append(
            ...(found.length
              ? found.map(({ id, name, at }) => {
                  const when = make('time', {
                    dateTime: at,
                    text: new Date(at).toLocaleString(undefined, {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit'
                    })
                  });
                  return row(
                    'file',
                    name,
                    'On this computer',
                    then(() => product.recent.open(id)),
                    when
                  );
                })
              : [
                  make('p', {
                    text: 'Documents you put aside with New or Open are listed here.'
                  })
                ])
          )
        )
        .catch(error => {
          console.error('The recent documents could not be listed.', error);
          list.append(make('p', { text: 'The recent documents could not be listed.' }));
        });
      return list;
    }

    // Choose what to save on the left, and read what it does on the right.
    function chooser(title, choices) {
      const about = make('div');
      const list = make('div');
      const show = choice => {
        list.querySelectorAll('button').forEach((button, index) => button.setAttribute('aria-pressed', String(choices[index] === choice)));
        const act = make('button', { type: 'button', className: 'bd-print-go' }, [icon(choice.drawing, 32), make('span', { text: choice.action || 'Save' })]);
        act.addEventListener('click', then(choice.pick));
        about.replaceChildren(make('h2', { text: choice.caption }), make('p', { text: choice.about }), act);
      };
      list.append(...choices.map(choice => row(choice.drawing, choice.caption, choice.note, () => show(choice))));
      show(choices[0]);
      return page(title, make('div', { className: 'bd-file-export' }, [list, about]));
    }

    const pages = {
      home: () =>
        page(
          product.name,
          product.create && newTiles(),
          gallery?.few(() => show('new'), undefined, starts),
          product.recent && make('h2', { text: 'Recent' }),
          product.recent && recentRows()
        ),
      new: () => page('New', newTiles(), gallery?.full(starts)),
      open: () =>
        page(
          'Open',
          rows([
            row('computer', 'This computer', product.openNote || 'Choose a file on this computer', then(product.open)),
            ...(product.openItems || []).map(({ caption, note, pick }) => row('file', caption, note, then(pick)))
          ]),
          product.recent && make('h2', { text: 'Recent' }),
          product.recent && recentRows()
        ),
      info: () =>
        page(
          'Info',
          make(
            'dl',
            { className: 'bd-file-facts' },
            [['Name', product.subject()], ['Saving', product.saveWord()], ...(product.facts?.() || [])].flatMap(([name, value]) => [
              make('dt', { text: name }),
              make('dd', { text: value })
            ])
          ),
          make('h2', { text: 'Product' }),
          rows([
            row('recent', 'Check for updates', 'Looks for a newer version', then(product.updates)),
            row('file', 'Languages', 'Display and spelling languages', then(product.languages))
          ])
        ),
      saveAs: () => chooser('Save as', product.saveAs),
      export: () => chooser('Export', product.exports),
      share: () =>
        page(
          'Share',
          make('p', {
            text: 'Your own email program opens with a new message. You choose who it goes to and press Send.'
          }),
          rows([
            row(
              'email',
              'Email as text',
              'The words go into the message',
              then(() => product.email(false))
            ),
            row(
              'pdf',
              'Email as PDF',
              'Save a PDF, then drag it into the message',
              then(() => product.email(true))
            )
          ])
        ),
      options: () =>
        page(
          'Options',
          ...(hasHome()
            ? [
                make('h2', { text: 'Start up' }),
                rows([
                  (() => {
                    const on = startRule.isOn(localStorage, product.name);
                    const button = row('home', `Show the Home page when ${product.name} starts`, on ? 'On' : 'Off', () => {
                      startRule.set(localStorage, product.name, !on);
                      show('options');
                    });
                    button.setAttribute('aria-pressed', String(on));
                    return button;
                  })()
                ])
              ]
            : []),
          make('h2', { text: 'Appearance' }),
          rows(
            product.themes.map(({ caption, current, pick }) => {
              const button = row('colour', caption, current() ? 'In use' : '', () => {
                pick();
                show('options');
              });
              button.setAttribute('aria-pressed', String(current()));
              return button;
            })
          )
        )
    };

    const entries = [
      ['home', 'Home', 'home', product.create || product.recent],
      ['new', 'New', 'new', product.create],
      ['open', 'Open', 'open', product.open],
      [null],
      ['info', 'Info', '', true],
      ['save', 'Save', '', true],
      ['saveAs', 'Save as', '', product.saveAs],
      ['print', 'Print', '', true],
      ['share', 'Share', '', true],
      ['export', 'Export', '', product.exports?.length],
      ['options', 'Options', '', true, 'is-low']
    ].filter(([id, , , there]) => id === null || there);

    function show(id) {
      if (id === 'save') {
        close();
        product.save();
        return;
      }
      if (openId === 'print' && id !== 'print') printPage.close();
      openId = id;
      rail.querySelectorAll('button[data-page]').forEach(button => {
        if (button.dataset.page === id) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
      });
      if (id === 'print') printPage ||= createPrintPage(product);
      const next = id === 'print' ? printPage.root : pages[id]();
      next.setAttribute('aria-label', entries.find(([entry]) => entry === id)[1]);
      area.replaceChildren(rail, next);
      if (id === 'print') void printPage.open();
    }

    function open(id = entries[0][0]) {
      if (area.hidden) {
        returnTo = document.activeElement;
        product.beforeOpen?.();
        area.hidden = false;
        product.behind().forEach(part => {
          part.inert = true;
        });
      }
      show(pages[id] || id === 'print' ? id : 'info');
      rail.querySelector('[aria-current="page"]').focus();
    }

    function close() {
      if (area.hidden) return;
      document.querySelector('.bd-print-menu')?.remove();
      if (openId === 'print') printPage.close();
      openId = null;
      area.hidden = true;
      product.behind().forEach(part => {
        part.inert = false;
      });
      returnTo?.focus?.();
    }

    // Like Word's start screen: the window opens on Home, unless the person turns that off under Options.
    const startRule = window.BrightdeskStartOnHome;
    const hasHome = () => entries.some(([id]) => id === 'home');
    function openAtStart() {
      if (!hasHome() || !startRule.isOn(localStorage, product.name)) return;
      const waiting = document.querySelector('dialog[open]');
      if (waiting) waiting.addEventListener('close', openAtStart, { once: true });
      else open('home');
    }

    const back = make('button', { type: 'button', className: 'is-back' }, [icon('back', 27)]);
    back.setAttribute('aria-label', 'Back');
    back.title = 'Back';
    back.addEventListener('click', close);
    rail.append(
      back,
      ...entries.map(([id, caption, drawn, , place]) => {
        if (id === null) return make('hr');
        const button = make(
          'button',
          {
            type: 'button',
            className: [drawn ? '' : 'is-plain', place].filter(Boolean).join(' ')
          },
          [drawn && icon(drawn), make('span', { text: caption })]
        );
        button.dataset.page = id;
        button.addEventListener('click', () => show(id));
        return button;
      })
    );

    document.addEventListener(
      'keydown',
      event => {
        if (event.key === 'Escape' && !area.hidden && !document.querySelector('.bd-print-menu, .bd-tpl-look')) {
          event.preventDefault();
          event.stopPropagation();
          close();
          return;
        }
        if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || document.querySelector('dialog[open]')) return;
        const key = event.key.toLowerCase();
        const wanted = key === 'p' ? 'print' : key === 'o' && product.open ? 'open' : null;
        if (!wanted) return;
        event.preventDefault();
        event.stopPropagation();
        open(wanted);
      },
      true
    );
    return Object.freeze({ open, close, openAtStart, isOpen: () => !area.hidden, showTemplate: id => gallery?.look(id) });
  }

  // Fits the File area to the shared window, so each product only says what it can do.
  function forWindow(product, tools) {
    const click = id => () => document.getElementById(id).click();
    const files = product.files !== false;
    const own = product.documents;
    const shelf = own && window.BrightdeskDocumentShelf.createShelf({ store: window.BrightdeskDocumentShelf.openStore(own.store) });
    const putAside = (name, data) => (own.isBlank(data) ? undefined : shelf.add(name, data));
    const say = error => {
      console.error('The document could not be changed.', error);
      tools.showMessage('That did not work. Your document is unchanged.');
    };
    // The open document is put aside first, and only then does another one take its place.
    const replace = async change => {
      if (!(await tools.finishWork())) return;
      try {
        await putAside(tools.subject(), own.read());
        await change();
        tools.changed();
      } catch (error) {
        say(error);
      }
    };
    const openFile = async () => {
      if (!(await tools.finishWork())) return;
      const name = tools.subject();
      const before = own.read();
      await own.open();
      if (own.read() === before) return;
      await Promise.resolve(putAside(name, before)).catch(say);
    };
    const exportOne = product.exportCaption && {
      caption: product.exportCaption
        .replace(/^Save (?:as )?/, '')
        .replace(/…$/, '')
        .replace(/^./, first => first.toUpperCase()),
      about: product.exportAbout || 'Choose where to keep the file on this computer.',
      drawing: 'file',
      pick: product.exportFile || click('export-button')
    };
    const pdf = {
      caption: 'PDF document',
      about: 'Looks the same on every computer. Use Print to choose the paper and the pages.',
      drawing: 'pdf',
      pick: () => tools.savePdf()
    };
    return create({
      name: tools.name,
      subject: tools.subject,
      saveWord: tools.saveWord,
      facts: product.facts,
      create: product.create || (own && [{ caption: own.caption, pick: () => replace(own.blank) }]),
      templates: product.templates && {
        ...product.templates,
        open: own ? (id, choice) => replace(async () => own.restore(JSON.stringify(await product.templates.build(id, choice)))) : product.templates.open
      },
      recent: own && {
        list: shelf.list,
        open: id =>
          replace(async () => {
            const data = await shelf.read(id);
            await own.restore(data);
            await shelf.remove(id);
          })
      },
      open: own?.open ? openFile : files ? click('open-button') : product.open,
      openNote: product.openNote,
      openItems: product.openItems,
      paper: product.paper,
      save: tools.save,
      saveAs: files && [
        {
          caption: 'Brightdesk project',
          about: 'Keeps everything, so you can go on working on it later or on another computer.',
          drawing: 'file',
          pick: click('save-project')
        },
        exportOne,
        pdf
      ],
      exports: [pdf, exportOne, ...(product.exportItems || [])].filter(Boolean),
      email: tools.email,
      themes: tools.themes,
      updates: click('updates-button'),
      languages: click('manage-languages'),
      behind: tools.behind,
      beforeOpen: product.beforeFileArea,
      pageWord: product.pageWord,
      layouts: product.layouts,
      scopes: product.scopes,
      chooseScope: product.chooseScope
    });
  }

  window.BrightdeskFileArea = Object.freeze({ create, forWindow });
})();
