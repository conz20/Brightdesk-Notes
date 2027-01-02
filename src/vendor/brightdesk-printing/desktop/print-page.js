// The Print page of every Brightdesk product: the printers of this computer, the choices and a preview of the real paper.
// A product shows it inside its File area and supplies what is on the paper. See docs/print-page.md.
(() => {
  'use strict';

  const STYLES = `
.bd-file-print { display: grid; grid-template-columns: 318px minmax(0, 1fr); padding: 0; overflow: hidden; }
.bd-print-choices { min-height: 0; padding: 22px 24px 26px; overflow-y: auto; border-right: 1px solid var(--fa-rule); }
.bd-print-choices h1 { margin-bottom: 16px; }
.bd-print-choices h2 { margin: 18px 0 7px; }
.bd-print-top { display: flex; align-items: flex-start; gap: 18px; }
.bd-print-go { display: grid; place-items: center; gap: 4px; width: 84px; height: 84px; padding: 8px; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 3px; cursor: pointer; }
.bd-print-go:hover:not(:disabled) { background: var(--fa-tint); border-color: var(--fa-accent); }
.bd-print-go:disabled { opacity: .5; cursor: default; }
.bd-print-go span { font-weight: 600; }
.bd-print-top label { display: flex; align-items: center; gap: 9px; max-width: 100%; margin: 0; }
.bd-print-top input { flex: 0 1 66px; width: 66px; min-width: 46px; }
.bd-print-side { display: grid; grid-template-columns: minmax(0, 1fr); flex: 1; align-content: space-between; justify-items: start; min-width: 0; min-height: 84px; }
.bd-print-side .bd-print-link { margin: 0; text-align: start; }
.bd-print-box { display: grid; grid-template-columns: 34px minmax(0, 1fr) 12px; align-items: center; gap: 9px; box-sizing: border-box; width: 100%; min-height: 48px; margin: 0 0 4px; padding: 4px 10px 4px 7px; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 3px; text-align: left; cursor: pointer; }
.bd-print-box:hover:not(:disabled) { border-color: var(--fa-accent); }
.bd-print-box:disabled { opacity: .5; cursor: default; }
.bd-print-box::after { content: ""; width: 5px; height: 5px; margin-top: -3px; border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); }
.bd-print-box :is(b, small), .bd-print-menu :is(b, small) { display: block; overflow: hidden; font-weight: 400; line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; }
.bd-print-box small, .bd-print-menu small { color: var(--fa-quiet); font-size: 12px; }
.bd-print-pages, .bd-print-pages label { display: flex; align-items: center; gap: 10px; margin: 0; }
.bd-print-pages { gap: 4px; margin: 6px 0; }
.bd-print-pages label { flex: 1; min-width: 0; }
.bd-print-pages input { flex: 1; min-width: 0; }
.bd-print-link { display: block; margin: 0 0 4px auto; padding: 2px 0; color: var(--fa-accent); background: none; border: 0; text-align: end; text-decoration: underline; cursor: pointer; }
.bd-print-head { display: flex; align-items: center; justify-content: space-between; }
.bd-print-info { display: grid; flex: 0 0 auto; place-items: center; width: 24px; height: 24px; margin: 0 -4px 0 0; padding: 0; color: var(--fa-accent); background: none; border: 0; border-radius: 50%; cursor: pointer; }
.bd-print-info:hover { background: var(--fa-tint); }
.bd-print-head .bd-print-info { margin-top: 11px; }
.bd-print-picture { display: block; --paper: #fff; --edge: #6e6e78; --text: #8a8a94; --strong: var(--fa-fill); --body: #565660; overflow: visible; }
html:is(.bd-dark, .pages-dark-mode) .bd-print-picture { --paper: #e9e9ee; --edge: #b9b9c2; --text: #6e6e78; --body: #a3a3ad; }
.bd-print-picture .is-paper { fill: var(--paper); stroke: var(--edge); stroke-width: 1.2; }
.bd-print-picture .is-text { fill: none; stroke: var(--text); stroke-width: 1.2; }
.bd-print-picture .is-strong { fill: none; stroke: var(--strong); stroke-width: 1.5; }
.bd-print-picture .is-beside { fill: none; stroke: var(--fa-accent); stroke-width: 1.5; }
.bd-print-picture .is-block { fill: var(--strong); stroke: none; }
.bd-print-picture .is-body { fill: var(--body); stroke: none; }
.bd-print-picture .is-ink { stroke: none; }
.bd-print-picture .is-mark { stroke: var(--fa-field); stroke-width: 1.5; }
.bd-print-picture .is-sign { fill: none; stroke: #fff; stroke-width: 1.8; }
.bd-print-said { min-height: 18px; margin: 12px 0 0 !important; }
.bd-print-said.is-problem { color: #b3261e; }
html:is(.bd-dark, .pages-dark-mode) .bd-print-said.is-problem { color: #ffb4ab; }
.bd-print-menu { position: fixed; inset: auto; box-sizing: border-box; max-height: 70vh; margin: 0; padding: 4px; overflow-y: auto; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 4px; box-shadow: 0 8px 26px rgba(0, 0, 0, .28); font-size: 13.5px; }
.bd-print-menu button { display: grid; grid-template-columns: 34px minmax(0, 1fr); align-items: center; gap: 10px; width: 100%; min-height: 38px; padding: 4px 8px; color: var(--fa-ink); background: transparent; border: 1px solid transparent; border-radius: 3px; text-align: left; cursor: pointer; }
.bd-print-menu button:hover, .bd-print-menu button:focus-visible { background: var(--fa-tint); }
.bd-print-menu button[aria-checked="true"] { background: var(--fa-tint); border-color: var(--fa-accent); }
.bd-print-menu h3 { margin: 7px 8px 5px; font-size: 13px; font-weight: 600; }
.bd-print-menu .is-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; }
.bd-print-menu .is-grid button { grid-template-columns: 1fr; justify-items: center; gap: 3px; padding: 8px 4px; text-align: center; font-size: 12.5px; }
.bd-print-menu hr { margin: 5px 0; border: 0; border-top: 1px solid var(--fa-rule); }
.bd-print-menu .is-tick::before { content: ""; justify-self: center; width: 5px; height: 10px; }
.bd-print-menu .is-tick[aria-checked="true"] { background: transparent; border-color: transparent; }
.bd-print-menu .is-tick[aria-checked="true"]::before { border: solid var(--fa-accent); border-width: 0 2px 2px 0; transform: rotate(45deg); }
.bd-print-help { width: min(460px, calc(100vw - 32px)); padding: 18px 22px 20px; line-height: 1.45; }
.bd-print-help h2 { margin: 0 0 12px; font-size: 18px; font-weight: 600; }
.bd-print-help dl { margin: 0 0 16px; }
.bd-print-help dt { font-weight: 600; }
.bd-print-help dd { margin: 0 0 10px; color: var(--fa-quiet); }
.bd-print-help button { display: inline-block; width: auto; min-height: 32px; padding: 4px 16px; border-color: var(--fa-rule); text-align: center; }
.bd-print-view { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) 36px; min-width: 0; min-height: 0; }
.bd-print-desk { display: flex; min-height: 0; padding: 22px; overflow: auto; background: var(--fa-desk); }
.bd-print-desk[aria-busy="true"] .bd-print-sheet { opacity: .55; }
.bd-print-sheet { position: relative; flex: 0 0 auto; margin: auto; background: #fff; box-shadow: 0 1px 8px rgba(0, 0, 0, .3); }
.bd-print-sheet canvas { position: absolute; display: block; }
.bd-print-sheet.is-grey canvas { filter: grayscale(1); }
.bd-print-desk > p { margin: auto; }
.bd-print-bar { display: flex; align-items: center; gap: 7px; padding: 0 14px; color: var(--fa-quiet); border-top: 1px solid var(--fa-rule); white-space: nowrap; }
.bd-print-bar button { min-width: 26px; height: 25px; padding: 0 7px; color: var(--fa-ink); background: transparent; border: 0; border-radius: 3px; cursor: pointer; }
.bd-print-bar button:hover:not(:disabled) { background: var(--fa-tint); }
.bd-print-bar button:disabled { opacity: .4; cursor: default; }
.bd-print-bar input[type="text"] { width: 42px; height: 24px; text-align: center; }
.bd-print-bar .bd-print-picture { margin: auto; }
.bd-print-bar input[type="range"] { flex: 0 1 120px; width: 120px; min-width: 40px; accent-color: var(--fa-accent); }
.bd-print-bar .is-step { padding: 0; font-size: 17px; line-height: 1; }
.bd-print-bar .is-space { flex: 1; }
.bd-print-own-margins { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 14px; margin: 0 0 8px; }
.bd-print-own-margins label { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 3px 6px; margin: 0; }
.bd-print-own-margins span { grid-column: 1 / -1; }
.bd-print-own-margins input { width: 100%; min-width: 0; }
@media (max-width: 1000px) { .bd-file-print { grid-template-columns: 280px minmax(0, 1fr); } .bd-print-choices { padding: 18px 16px; } }
@media print { .bd-print-menu { display: none !important; } }`;

  const rules = window.BrightdeskPrintSettings;

  // Brightdesk's own pictures, in a square of 32. Paper stays light in dark mode too, because paper is.
  const part = (tag, kind, attributes) => [tag, { class: `is-${kind}`, ...attributes }];
  const line = (kind, d) => part('path', kind, { d });
  const paper = (x, y, width, height) => part('rect', 'paper', { x, y, width, height, rx: 1 });
  const text = (x, y, width, count, gap = 3) => line('text', Array.from({ length: count }, (_, index) => `M${x} ${y + index * gap}h${width}`).join(''));
  const DIGITS = { 1: 'M-1.3 -1.9l1.5-1.3v6.4', 2: 'M-1.700 -1.700a1.700 1.700 0 1 1 3 1.200l-3 3.700h3.500', 3: 'M-1.600 -2.800h3.200l-1.900 2.300a1.900 1.900 0 1 1-1.700 2.800' };
  const digit = (number, x, y) => part('path', 'strong', { d: DIGITS[number], transform: `translate(${x} ${y})` });
  const stack = (x, y, number) => [paper(x + 4, y, 9, 13), paper(x + 2, y + 2, 9, 13), paper(x, y + 4, 9, 13), digit(number, x + 4.5, y + 10.5)];
  const three = strong => [1, 2, 3].flatMap((number, index) => {
    const x = 2 + index * 9.5;
    return [paper(x, 9, 8.5, 13), strong.includes(number) ? part('rect', 'block', { x, y: 9, width: 8.5, height: 13, rx: 1 }) : text(x + 2, 13, 4.5, 3)];
  });
  const MARKS = {
    ready: ['#107c41', 'M-2.600 .200l1.800 1.800 3.400-3.800'],
    printing: ['#0f6cbd', 'M0-2.600v5M-2.200 .400L0 2.600 2.200 .400'],
    paused: ['#9a5b00', 'M-1.400-2.200v4.400M1.400-2.200v4.400'],
    offline: ['#b3261e', 'M-2-2l4 4M2-2l-4 4'],
    refusing: ['#b3261e', 'M0-2.800v3.200M0 2.700v.100'],
    add: ['#0f6cbd', 'M0-2.600v5.200M-2.600 0h5.200']
  };
  function printer(state) {
    const mark = MARKS[state];
    return [
      paper(9, 4, 14, 10),
      part('rect', 'body', { x: 4, y: 11, width: 24, height: 11, rx: 2 }),
      part('rect', 'ink', { x: 7, y: 14, width: 4, height: 1.8, rx: 0.9, fill: '#fff' }),
      paper(8.5, 18, 15, 10),
      text(11.5, 21.5, 9, 2),
      ...(mark
        ? [
            part('circle', 'mark', { cx: 25, cy: 24, r: 6, fill: mark[0] }),
            part('path', 'sign', { d: mark[1], transform: 'translate(25 24)' })
          ]
        : [])
    ];
  }
  // The sheet has the shape of the chosen paper, and large paper looks larger than small paper.
  function sheetOf([width, height], landscape = false) {
    const scale = Math.min(26, 20 + height / 80) / Math.max(height, 297);
    const [wide, high] = (landscape ? [height, width] : [width, height]).map(length => Math.max(8, length * scale));
    return { x: 16 - wide / 2, y: 16 - high / 2, wide, high };
  }
  function shared(count) {
    const across = { 1: 1, 2: 1, 4: 2, 6: 2, 9: 3, 16: 4 }[count];
    const down = count / across;
    const width = (15 - across) / across;
    const height = (21 - down) / down;
    return [
      paper(7, 4, 18, 24),
      ...Array.from({ length: count }, (_, index) =>
        part('rect', 'block', { x: 9 + (index % across) * (width + 1), y: 6 + Math.floor(index / across) * (height + 1), width, height, rx: 0.4, opacity: 0.72 })
      )
    ];
  }
  const PICTURES = {
    print: ({ state }) => printer(state),
    addPrinter: () => printer('add'),
    pdf: () => [paper(7, 3, 18, 25), text(10.5, 7.5, 11, 3), part('rect', 'block', { x: 4, y: 17, width: 24, height: 8, rx: 1.5 }), part('path', 'sign', { d: 'M8 23.200v-4.400h1.300a1.300 1.300 0 0 1 0 2.700H8M14 18.800v4.400h.900a2.200 2.200 0 0 0 0-4.400zM20.500 23.200v-4.400h3M20.500 21h2.400', 'stroke-width': 1.2 })],
    pages: () => [paper(11, 3, 15, 20), paper(8.5, 5.5, 15, 20), paper(6, 8, 15, 20), text(9, 12.5, 9, 4)],
    onePage: () => [paper(7.5, 4, 17, 24), text(10.5, 9, 11, 5)],
    current: () => [paper(7.5, 4, 17, 24), text(10.5, 9, 11, 5), part('rect', 'beside', { x: 4.5, y: 1.5, width: 23, height: 29, rx: 2 })],
    custom: () => three([2, 3]),
    odd: () => three([1, 3]),
    even: () => three([2]),
    long: () => [paper(5, 7, 11, 18), text(7.5, 11.5, 6, 4), paper(16, 7, 11, 18), text(18.5, 11.5, 6, 4), line('beside', 'M10 4.500c3-3 9-3 12 0M22.300 1.400v3.300h-3.300')],
    short: () => [paper(5, 4, 17, 12), text(7.5, 7.5, 12, 2), paper(5, 16, 17, 12), text(7.5, 19.5, 12, 2), line('beside', 'M25 10c3 3 3 9 0 12M28.200 22.300h-3.300v-3.300')],
    collated: () => [...stack(1.5, 7, 1), ...stack(17, 7, 1)],
    uncollated: () => [...stack(1.5, 7, 1), ...stack(17, 7, 2)],
    paper: ({ size, landscape }) => {
      const { x, y, wide, high } = sheetOf(size, landscape);
      return [paper(x, y, wide, high)];
    },
    portrait: () => [paper(7.5, 4, 17, 24), text(10.5, 9, 11, 5)],
    landscape: () => [paper(4, 7.5, 24, 17), text(7.5, 12, 17, 4)],
    margins: ({ room = [3, 3] }) => {
      const [upright, sideways] = room;
      return [
        paper(6.5, 3, 19, 26),
        ...(upright || sideways ? [line('strong', `M${6.5 + sideways} 3v26M${25.5 - sideways} 3v26M6.5 ${3 + upright}h19M6.5 ${29 - upright}h19`)] : []),
        text(8.5 + sideways, 6 + upright, 15 - 2 * sideways, Math.floor((20 - 2 * upright) / 3) + 1)
      ];
    },
    perSheet: ({ count = 4 }) => (count === 1 ? PICTURES.onePage() : shared(count)),
    scale: () => [paper(4, 4, 24, 24), part('rect', 'block', { x: 7, y: 15, width: 10, height: 10, rx: 0.5, opacity: 0.72 }), line('strong', 'M24.500 7.500l-6 6M18.500 9v4.500H23')],
    colour: () => [
      part('circle', 'ink', { cx: 16, cy: 11.5, r: 7, fill: '#e5484d' }),
      part('circle', 'ink', { cx: 11.5, cy: 19.5, r: 7, fill: '#2f7de1', opacity: 0.88 }),
      part('circle', 'ink', { cx: 20.5, cy: 19.5, r: 7, fill: '#f2b01e', opacity: 0.88 })
    ],
    grey: () => [
      part('circle', 'ink', { cx: 16, cy: 11.5, r: 7, fill: '#4a4a52' }),
      part('circle', 'ink', { cx: 11.5, cy: 19.5, r: 7, fill: '#85858f', opacity: 0.88 }),
      part('circle', 'ink', { cx: 20.5, cy: 19.5, r: 7, fill: '#c3c3cb', opacity: 0.88 })
    ],
    slide: () => [paper(3, 7, 26, 18), part('rect', 'block', { x: 6, y: 10, width: 20, height: 4, rx: 0.5 }), text(6, 18, 14, 2)],
    notesPage: () => [paper(7, 3, 18, 26), part('rect', 'block', { x: 9.5, y: 6, width: 13, height: 9, rx: 0.5 }), text(9.5, 19, 13, 3)],
    outline: () => [paper(7, 3, 18, 26), part('path', 'strong', { d: 'M10 8h11M10 17h11' }), text(12.5, 11, 9, 2), text(12.5, 20, 9, 2)],
    handout: ({ count = 3 }) => (count === 1 || PER_HANDOUT[count] ? handout(count) : handout(3)),
    fit: () => [part('rect', 'line', { x: 9, y: 7, width: 14, height: 18, rx: 1 }), part('path', 'line', { d: 'M3 9V3h6M23 3h6v6M29 23v6h-6M9 29H3v-6' })],
    fitWidth: () => [part('rect', 'line', { x: 7, y: 5, width: 18, height: 22, rx: 1 }), part('path', 'line', { d: 'M2 5v22M30 5v22M11 16h10M14 12.500L10.500 16l3.500 3.500M18 12.500l3.500 3.500-3.500 3.500' })],
    info: () => [part('circle', 'line', { cx: 16, cy: 16, r: 10.5 }), part('path', 'line', { d: 'M16 15v6.500M16 10.700v.100' })]
  };
  // How many slides go side by side on a handout.
  const PER_HANDOUT = { 2: 1, 3: 1, 4: 2, 6: 2, 9: 3 };
  function handout(count) {
    const across = PER_HANDOUT[count] || 1;
    const down = count / across;
    const width = (count === 3 ? 6 : 13 - across + 1) / across;
    const room = (21 - down) / down;
    // Slides are wide, also on paper that stands upright.
    const height = Math.min(room, width * 0.72);
    const slides = Array.from({ length: count }, (_, index) =>
      part('rect', 'block', { x: 9.5 + (index % across) * (width + 1), y: 5.5 + Math.floor(index / across) * (room + 1) + (room - height) / 2, width, height, rx: 0.4 })
    );
    return [paper(7, 3, 18, 26), ...slides, ...(count === 3 ? [text(17.5, 7.5, 5, 7)] : [])];
  }
  function picture(name, size, details = {}) {
    const drawing = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [key, value] of Object.entries({ viewBox: '0 0 32 32', width: size, height: size, 'aria-hidden': 'true', class: 'bd-print-picture' })) drawing.setAttribute(key, value);
    for (const [tag, attributes] of PICTURES[name](details)) {
      const shape = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [key, value] of Object.entries(attributes)) shape.setAttribute(key, value);
      drawing.append(shape);
    }
    return drawing;
  }
  const PDF_PRINTER = {
    id: '',
    caption: 'Save as PDF',
    note: 'Makes a file you can keep or send',
    drawing: 'pdf'
  };
  // Shown until the computer has told which printers it has. It needs no words, so no translation either.
  const LOOKING = Object.freeze({ id: '', caption: '…', note: '', drawing: 'print' });
  const ADD_PRINTER = {
    id: null,
    caption: 'Add a printer…',
    note: 'Opens the printer settings of this computer',
    drawing: 'addPrinter'
  };
  const STATES = { ready: 'Ready', printing: 'Printing now', paused: 'Paused', offline: 'Offline', refusing: 'Not taking jobs' };
  // The job is safe with the computer, but no paper comes out yet.
  const WAITING = {
    paused: 'Sent, but the printer is paused. It prints when the printer starts again.',
    offline: 'Sent, but the printer is offline. It prints when the printer is back.'
  };
  const GONE = 'Not found';
  // Each part starts with words the person sees on the Print page.
  const helpParts = pageWord => [
    ['Preview', 'This is how the paper will look. It changes as you choose.'],
    [pageWord === 'slide' ? 'Slides' : 'Pages', 'Type the numbers you want, such as 1, 3-5. Leave it empty to print everything.'],
    [PDF_PRINTER.caption, 'No printer? This makes a file you can keep, send or take to a print shop.'],
    [ADD_PRINTER.caption, 'Use this when your printer is not in the list.'],
    [STATES.paused, 'Start the printer again in the printer settings of this computer. Your job waits.'],
    [STATES.offline, 'Check that the printer is switched on and connected. Your job waits.'],
    [STATES.refusing, 'Check the printer for paper, ink or an error light, or choose another printer.']
  ];
  const NOT_KNOWN = Object.freeze({ colour: null, twoSided: null });
  const PRINTER_KEY = 'brightdesk-printer';
  const MARGINS_KEY = 'brightdesk-print-margins';

  function rememberedMargins() {
    try {
      const own = JSON.parse(localStorage.getItem(MARGINS_KEY));
      return rules.areMargins(own, rules.DEFAULTS.paper, false) ? own : null;
    } catch {
      return null;
    }
  }

  let hasStyles = false;
  function addStyles() {
    if (hasStyles) return;
    hasStyles = true;
    const styles = new CSSStyleSheet();
    styles.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, styles];
  }

  let pdfTools = null;
  function readPdfTools() {
    pdfTools ||= import(new URL('frame/pdfjs/pdf.min.mjs', document.baseURI).href).then(tools => {
      tools.GlobalWorkerOptions.workerSrc = new URL('frame/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
      return tools;
    });
    return pdfTools;
  }

  function create(product, { make, icon, twoLines }) {
    addStyles();
    // A product can name a picture of its own, such as a table. That one comes from the product.
    const draws = (option, size) => (Object.hasOwn(PICTURES, option.drawing) ? picture(option.drawing, size, option) : icon(option.drawing, size - 8));
    const choices = {
      ...rules.DEFAULTS,
      ownMargins: rememberedMargins(),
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
    // What can be printed may depend on what is open, such as the ticked items. The first one is used unless another was chosen.
    const scopesNow = () => (typeof product.scopes === 'function' ? product.scopes() : product.scopes) || [];
    const scopeNow = () => {
      const list = scopesNow();
      return (list.find(entry => entry.id === scope) || list[0])?.id;
    };
    let scope;
    // A wide table can ask for paper on its side. It is only turned when that wish changes, so a person's own choice stays.
    let wish;
    function turnPaper() {
      const { landscape } = scopesNow().find(entry => entry.id === scopeNow()) || {};
      if (landscape === undefined || landscape === wish) return;
      wish = landscape;
      choices.landscape = landscape;
    }
    let scaling = product.scalings?.[0].id;
    let abilities = NOT_KNOWN;
    let isOpen = false;
    let namedMargins = 'normal';
    let printers = [PDF_PRINTER];
    let file = null;
    let sheets = [];
    let sheetAt = 0;
    // 0 shows the whole sheet, 'width' its whole width, and a number is a percentage.
    let zoom = 0;
    let turn = 0;
    let drawing = 0;
    let busy = false;
    // Windows can need a few seconds to answer, the first time.
    let looking = true;

    const root = make('section', { className: 'bd-file-page bd-file-print' });
    const go = make('button', { type: 'button', className: 'bd-print-go' }, [picture('print', 42), make('span', { text: 'Print' })]);
    const copies = make('input', {
      type: 'number',
      min: 1,
      max: 999,
      value: 1
    });
    copies.setAttribute('aria-label', 'Copies');
    const help = make('button', { type: 'button', className: 'bd-print-link', text: 'Help with printing' });
    help.setAttribute('aria-haspopup', 'dialog');
    help.addEventListener('click', () => openHelp(help));
    // The small "i", next to what it explains.
    const infoButton = () => {
      const button = make('button', { type: 'button', className: 'bd-print-info', title: 'Help with printing' }, [picture('info', 20)]);
      button.setAttribute('aria-label', 'Help with printing');
      button.setAttribute('aria-haspopup', 'dialog');
      button.addEventListener('click', () => openHelp(button));
      return button;
    };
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
    // Nothing is chosen for the person while the computer is still telling which printers it has.
    const toPdf = () => !looking && choices.printer === '';
    const allowPrint = () => {
      go.disabled = busy || looking || !sheets.length;
    };
    // Ctrl+P and then Enter prints, unless the person already went to another choice.
    const offerPrint = () => {
      if (isOpen && !go.disabled && !root.contains(document.activeElement) && !document.querySelector('.bd-print-menu')) go.focus();
    };
    const currentChoices = () => ({
      ...choices,
      ...(product.paper ? product.paper.read() : {}),
      ownPages: Boolean(product.paper) || Boolean(layoutNow()?.ownPages),
      // What the printer cannot do is left out, and comes back with a printer that can.
      colour: toPdf() || (choices.colour && abilities.colour !== false),
      sides: abilities.twoSided === false ? 'one' : choices.sides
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
    // Pictures, because these words are long in many languages and the bar has to fit in a small window.
    const fit = make('button', { type: 'button', title: 'Show the whole sheet' }, [picture('fit', 19)]);
    fit.setAttribute('aria-label', 'Fit');
    const fitWidth = make('button', { type: 'button', title: 'Show the whole width' }, [picture('fitWidth', 19)]);
    fitWidth.setAttribute('aria-label', 'Fit width');
    const slider = make('input', {
      type: 'range',
      min: 25,
      max: 200,
      value: 100
    });
    slider.setAttribute('aria-label', 'Zoom');
    slider.id = 'bd-print-zoom';
    const percent = make('span');
    // Read aloud as "Zoom" and the sign, so this needs no new words in any language.
    const zoomStep = (sign, by) => {
      const button = make('button', { type: 'button', id: `bd-print-zoom-${by > 0 ? 'in' : 'out'}`, className: 'is-step', text: sign });
      button.setAttribute('aria-labelledby', `${slider.id} ${button.id}`);
      button.addEventListener('click', () => {
        // To the next round ten, so 74% becomes 80% or 70%.
        const now = Number(slider.value);
        zoom = Math.min(200, Math.max(25, by > 0 ? Math.floor(now / 10) * 10 + 10 : Math.ceil(now / 10) * 10 - 10));
        void draw();
      });
      return button;
    };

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
      const wide = (desk.clientWidth - 44) / paper.width;
      const room = zoom === 'width' ? wide : Math.min(wide, (desk.clientHeight - 44) / paper.height);
      const scale = Math.max(0.05, zoom > 0 ? (zoom / 100) * (96 / 72) : room);
      const shown = Math.round(scale * 75);
      slider.value = String(shown);
      percent.textContent = `${shown}%`;
      const sheet = make('div', { className: 'bd-print-sheet' });
      sheet.classList.toggle('is-grey', !currentChoices().colour);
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

    // An answer such as "Sent to the printer." goes away when the person changes something, and not by itself.
    function arrangeSheets({ keepAnswer = false } = {}) {
      const chosen = file ? rules.choosePages(range, file.numPages) : [];
      if (chosen === null) {
        say(`Type ${wordNow()} numbers such as 1, 3-5. There ${file.numPages === 1 ? 'is' : 'are'} ${file.numPages}.`, true);
        sheets = [];
      } else if (!chosen.length && file) {
        say(`There is no even ${wordNow()} to print.`, true);
        sheets = [];
      } else {
        if (!keepAnswer) say('');
        sheets = rules.makeSheets(chosen, toPdf() ? 1 : choices.perSheet);
      }
      sheetAt = Math.min(sheetAt, Math.max(0, sheets.length - 1));
      allowPrint();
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
        // A product may need a moment, for example to get the pictures of other pages.
        if (scopesNow().length) await product.chooseScope(scopeNow());
        if (mine !== turn) return;
        product.chooseScaling?.(scaling, currentChoices());
        const [tools, data] = await Promise.all([readPdfTools(), window.brightdesk.printPreview(currentChoices())]);
        product.keepPaperChoices?.({ ...currentChoices(), margins: namedMargins, scaling });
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
        if (mine === turn) offerPrint();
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
    fitWidth.addEventListener('click', () => {
      zoom = 'width';
      void draw();
    });
    new ResizeObserver(() => {
      if (!(zoom > 0) && sheets.length && root.isConnected) void draw();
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

    // It is one of the menus of this page, so Escape and a click beside it close only the help.
    function openHelp(from) {
      const list = openMenu(from, 'Help with printing', place => {
        place.classList.add('bd-print-help');
        const done = make('button', { type: 'button', text: 'Close' });
        done.addEventListener('click', () => {
          list.hidePopover();
          (from.isConnected ? from : help).focus();
        });
        place.append(
          make('h2', { text: 'Help with printing' }),
          make(
            'dl',
            {},
            helpParts(product.pageWord).flatMap(([word, meaning]) => [make('dt', { text: word }), make('dd', { text: meaning })])
          ),
          done
        );
      });
      list.setAttribute('role', 'dialog');
      // Wider than the button it belongs to, and always whole inside the window.
      list.style.width = '';
      const at = from.getBoundingClientRect();
      list.style.left = `${Math.max(16, Math.min(at.left, window.innerWidth - list.offsetWidth - 16))}px`;
      list.style.top = `${Math.max(46, Math.min(at.bottom + 4, window.innerHeight - list.offsetHeight - 8))}px`;
      list.scrollTop = 0;
    }

    function item(list, option, pick) {
      const { caption, note, current, tick } = option;
      const button = make('button', { type: 'button', className: tick ? 'is-tick' : '' }, [!tick && draws(option, 30), twoLines(caption, note)]);
      button.setAttribute('role', tick ? 'menuitemcheckbox' : 'menuitemradio');
      button.setAttribute('aria-checked', String(current === true));
      button.addEventListener('click', pick);
      list.append(button);
      return button;
    }

    function box(label, options, value, pick, disabled = false) {
      const now = options.find(option => option.id === value) || options[0];
      const button = make('button', { type: 'button', className: 'bd-print-box', disabled }, [draws(now, 32), twoLines(now.caption, now.note)]);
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
      const button = make('button', { type: 'button', className: 'bd-print-box' }, [draws(now, 32), twoLines(now.caption, now.note)]);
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
                    count: entry.count,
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
      boxes.replaceChildren(make('div', { className: 'bd-print-head' }, [make('h2', { text: 'Printer' }), infoButton()]));
      const known = looking ? [LOOKING] : [...printers, ADD_PRINTER];
      const pick = id => {
        if (id === ADD_PRINTER.id) {
          void addPrinter();
          return;
        }
        choices.printer = id;
        localStorage.setItem(PRINTER_KEY, id);
        void learnAbilities();
        void arrangeSheets();
      };
      box('Printer', known, choices.printer, pick, looking).setAttribute('aria-busy', String(looking));
      const system = make('button', {
        type: 'button',
        className: 'bd-print-link',
        text: 'Use the print window of this computer'
      });
      system.addEventListener('click', () => {
        if (!busy && sheets.length) void printWith(() => window.brightdesk.printWithSystem(currentChoices(), sheets.flat(), file.numPages));
      });
      boxes.append(system, make('h2', { text: 'Settings' }));
      const scopes = scopesNow();
      if (scopes.length) {
        box(
          'What to print',
          scopes.map(entry => ({ drawing: 'pages', ...entry })),
          scopeNow(),
          id => {
            scope = id;
            turnPaper();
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
          drawing: 'current'
        },
        {
          id: 'custom',
          caption: 'Custom print',
          note: `Type the ${word} numbers`,
          drawing: 'custom'
        },
        {
          id: 'odd',
          caption: `Only print odd ${word}s`,
          note: '1, 3, 5',
          drawing: 'odd'
        },
        {
          id: 'even',
          caption: `Only print even ${word}s`,
          note: '2, 4, 6',
          drawing: 'even'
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
      boxes.append(
        make('div', { className: 'bd-print-pages' }, [make('label', {}, [`${word[0].toUpperCase()}${word.slice(1)}s:`, pagesInput]), infoButton()])
      );
      if (layouts) layoutBox();
      const pdf = toPdf();
      box(
        'Sides',
        [
          {
            id: 'one',
            caption: 'Print one sided',
            note: abilities.twoSided === false ? 'This printer prints on one side only' : 'Only print on one side',
            drawing: 'onePage'
          },
          {
            id: 'long',
            caption: 'Print on both sides',
            note: 'Flip pages on the long edge',
            drawing: 'long'
          },
          {
            id: 'short',
            caption: 'Print on both sides',
            note: 'Flip pages on the short edge',
            drawing: 'short'
          }
        ],
        currentChoices().sides,
        id => {
          choices.sides = id;
        },
        pdf || abilities.twoSided === false
      );
      box(
        'Collate',
        [
          {
            id: true,
            caption: 'Collated',
            note: '1,2,3   1,2,3   1,2,3',
            drawing: 'collated'
          },
          {
            id: false,
            caption: 'Uncollated',
            note: '1,1,1   2,2,2   3,3,3',
            drawing: 'uncollated'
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
        else {
          Object.assign(choices, part);
          keepRoom();
        }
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
      const papers = product.paper?.papers || Object.keys(rules.PAPERS).filter(id => !rules.ENVELOPES.includes(id));
      box(
        'Paper size',
        papers.map(id => {
          const [caption, width, height] = rules.PAPERS[id];
          return {
            id,
            caption,
            note: `${width / 10} cm x ${height / 10} cm`,
            drawing: 'paper',
            size: [width, height],
            landscape: paper.landscape
          };
        }),
        paper.paper,
        id => change({ paper: id })
      );
      const cm = inches => `${(inches * 2.54).toFixed(2)} cm`;
      const margins = product.paper?.margins || Object.keys(rules.MARGINS);
      if (margins.length && !layoutNow()?.ownPages) {
        const named = margins.map(id => {
          const [caption, upright, sideways] = rules.MARGINS[id];
          return {
            id,
            caption,
            note: `Top and bottom ${cm(upright)}, sides ${cm(sideways)}`,
            drawing: 'margins',
            room: [upright * 3, sideways * 3]
          };
        });
        const own = product.paper ? [] : [{ id: 'custom', caption: 'Custom margins', note: 'Type your own margins', drawing: 'margins' }];
        box('Margins', [...named, ...own], paper.margins, id => {
          if (id === 'custom') chooseOwnMargins();
          else {
            namedMargins = id;
            change({ margins: id });
          }
        });
        if (paper.margins === 'custom') boxes.append(marginFields());
      }
      box(
        'Pages per sheet',
        rules.PER_SHEET.map(count => ({
          id: count,
          caption: `${count} ${count === 1 ? 'page' : 'pages'} per sheet`,
          drawing: 'perSheet',
          count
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
          {
            id: false,
            caption: 'Black and white',
            note: abilities.colour === false ? 'This printer prints in black and white only' : undefined,
            drawing: 'grey'
          }
        ],
        currentChoices().colour,
        id => {
          choices.colour = id;
          void draw();
        },
        pdf || abilities.colour === false
      );
      if (product.scalings) {
        box(
          'Print scaling',
          product.scalings.map(entry => ({ drawing: 'scale', ...entry })),
          scaling,
          id => {
            scaling = id;
            void refresh();
          }
        );
      }
      copies.disabled = pdf;
      go.lastElementChild.textContent = pdf ? 'Save PDF' : 'Print';
      if (focus) boxes.querySelector(`[data-choice="${focus}"]`)?.focus();
    }

    /* margins of your own, in centimetres */
    function chooseOwnMargins() {
      const [, upright, sideways] = rules.MARGINS[namedMargins];
      choices.ownMargins ||= { top: upright, bottom: upright, left: sideways, right: sideways };
      choices.margins = 'custom';
      keepRoom();
      void refresh();
    }
    // Margins that no longer fit, for example after choosing smaller paper, make way for the named ones.
    function keepRoom() {
      if (choices.margins !== 'custom' || rules.areMargins(choices.ownMargins, choices.paper, choices.landscape)) return;
      choices.margins = namedMargins;
      choices.ownMargins = null;
    }
    function marginFields() {
      const fields = [
        ['top', 'Top'],
        ['bottom', 'Bottom'],
        ['left', 'Left'],
        ['right', 'Right']
      ].map(([side, caption]) => {
        const field = make('input', { type: 'number', min: 0, step: 0.1, value: (choices.ownMargins[side] * 2.54).toFixed(2) });
        field.addEventListener('change', () => {
          const wanted = { ...choices.ownMargins, [side]: field.value.trim() === '' ? NaN : Number(field.value) / 2.54 };
          if (!rules.areMargins(wanted, choices.paper, choices.landscape)) {
            field.value = (choices.ownMargins[side] * 2.54).toFixed(2);
            say('The margins leave no room on the paper.', true);
            return;
          }
          choices.ownMargins = wanted;
          localStorage.setItem(MARGINS_KEY, JSON.stringify(wanted));
          void refresh();
        });
        return make('label', {}, [make('span', { text: caption }), field, 'cm']);
      });
      return make('div', { className: 'bd-print-own-margins' }, fields);
    }

    /* the printers of this computer */
    async function readPrinters() {
      const found = await window.brightdesk.listPrinters();
      return [
        ...found.map(({ name, displayName, isDefault, state }) => ({
          id: name,
          caption: displayName,
          note: isDefault && (state ?? 'ready') === 'ready' ? 'Ready, default printer' : STATES[state] || 'On this computer',
          drawing: 'print',
          state,
          isDefault: isDefault === true
        })),
        PDF_PRINTER
      ];
    }
    // The boxes are drawn again, except while the person is in a menu or types in one of them.
    function drawPrinterAgain() {
      const at = boxes.contains(document.activeElement) ? document.activeElement.dataset.choice : undefined;
      if (!document.querySelector('.bd-print-menu') && !root.querySelector('.bd-print-own-margins input:focus, .bd-print-pages input:focus')) drawChoices(at);
    }
    // A printer can pause or disappear while the page is open. The chosen one stays chosen, so nothing goes to another printer unasked.
    let nextLook;
    async function updateStates() {
      clearTimeout(nextLook);
      try {
        const now = await readPrinters();
        const chosen = printers.find(printer => printer.id === choices.printer);
        if (chosen && !now.some(printer => printer.id === chosen.id)) now.unshift({ ...chosen, note: GONE, state: 'offline', isDefault: false });
        printers = now;
        if (!isOpen) return;
        drawPrinterAgain();
        // "Printing now" goes away by itself when the paper is out.
        if (now.find(printer => printer.id === choices.printer)?.note === STATES.printing) nextLook = setTimeout(updateStates, 4000);
      } catch (error) {
        console.warn('The printers could not be listed.', error);
      }
    }
    async function findPrinters() {
      try {
        printers = await readPrinters();
      } catch (error) {
        console.warn('The printers could not be listed.', error);
      }
      // The last printer is used again while it is still there. Without one, the default printer of the computer is offered.
      const remembered = localStorage.getItem(PRINTER_KEY);
      choices.printer = (printers.find(printer => printer.id === remembered) || printers.find(printer => printer.isDefault) || printers[0]).id;
      // Print is allowed from the moment the person can see which printer it is, and never before.
      const show = () => {
        looking = false;
        drawChoices(boxes.contains(document.activeElement) ? document.activeElement.dataset.choice : undefined);
        if (file) void arrangeSheets({ keepAnswer: true });
      };
      const menu = document.querySelector('.bd-print-menu');
      // An open menu is left alone. The printer is shown as soon as it closes.
      if (menu) menu.addEventListener('toggle', event => event.newState === 'closed' && isOpen && show());
      else show();
      await learnAbilities();
    }
    async function learnAbilities() {
      const { printer } = choices;
      abilities = NOT_KNOWN;
      if (printer) {
        try {
          const found = await window.brightdesk.printerAbilities(printer);
          if (choices.printer !== printer) return;
          abilities = found;
        } catch (error) {
          console.warn('What this printer can do is not known.', error);
        }
      }
      drawPrinterAgain();
      if (file) void draw();
    }
    async function addPrinter() {
      // The person adds the printer in another window. Coming back here finds it.
      window.addEventListener('focus', () => isOpen && void findPrinters(), { once: true });
      try {
        await window.brightdesk.addPrinter();
      } catch (error) {
        console.error('The printer settings could not be opened.', error);
        say('The printer settings could not be opened.', true);
      }
    }

    async function printWith(action) {
      busy = true;
      go.disabled = true;
      say('Sending to the printer…');
      try {
        const { printed, cancelled, reason, waiting } = await action();
        if (printed) say(WAITING[waiting] || 'Sent to the printer.');
        else if (cancelled) say('Printing was cancelled.');
        else say(`The printer did not take it. ${reason}`.trim(), true);
      } catch (error) {
        console.error('Printing did not work.', error);
        say('Printing did not work. Check that the printer is on and connected.', true);
      } finally {
        busy = false;
        allowPrint();
        void updateStates();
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
        make('div', { className: 'bd-print-top' }, [go, make('div', { className: 'bd-print-side' }, [make('label', {}, ['Copies:', copies]), help])]),
        boxes,
        said
      ]),
      make('div', { className: 'bd-print-view' }, [
        desk,
        make('div', { className: 'bd-print-bar' }, [before, place, total, after, make('span', { className: 'is-space' }), percent, zoomStep('−', -1), slider, zoomStep('+', 1), fitWidth, fit])
      ])
    );
    return {
      root,
      async open() {
        isOpen = true;
        const { scaling: keptScaling, ...kept } = product.paperChoices?.() ?? {};
        Object.assign(choices, kept);
        if (kept.margins) namedMargins = kept.margins;
        turnPaper();
        if (product.scalings?.some(entry => entry.id === keptScaling)) scaling = keptScaling;
        drawChoices();
        void refresh();
        await findPrinters();
        offerPrint();
      },
      close() {
        isOpen = false;
        clearTimeout(nextLook);
        turn += 1;
        drawing += 1;
        void file?.loadingTask.destroy();
        file = null;
        sheets = [];
        desk.replaceChildren();
        layouts?.choose(null, []);
        product.chooseScope?.(null);
        product.chooseScaling?.(null);
      }
    };
  }

  window.BrightdeskPrintPage = Object.freeze({ create });
})();
