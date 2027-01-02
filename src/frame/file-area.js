// The File area: a full page with its own list at the side, and a place for the shared Print page of Brightdesk-Printing.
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
.bd-file-area input:is([type="number"], [type="text"]) { box-sizing: border-box; height: 30px; padding: 0 8px; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 3px; }
.bd-file-area :is(button, input):focus-visible, .bd-print-menu button:focus-visible { outline: 2px solid var(--fa-accent); outline-offset: 1px; }
.bd-file-area .bd-file-rail button:focus-visible { outline-color: #fff; }
.bd-file-export { display: grid; grid-template-columns: minmax(250px, 340px) minmax(0, 1fr); gap: 30px; max-width: 900px; }
.bd-file-export .bd-file-row { grid-template-columns: 30px minmax(0, 1fr); border-bottom: 0; }
.bd-file-export .bd-file-row[aria-pressed="true"] { background: var(--fa-tint); box-shadow: inset 0 0 0 1px var(--fa-accent); }
.bd-file-export h2 { margin-top: 0; }
.bd-print-go { display: grid; place-items: center; gap: 4px; width: 84px; height: 84px; padding: 8px; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 3px; cursor: pointer; }
.bd-print-go:hover:not(:disabled) { background: var(--fa-tint); border-color: var(--fa-accent); }
@media (max-width: 1000px) { .bd-file-area { grid-template-columns: 148px minmax(0, 1fr); } .bd-file-rail button { padding: 0 13px; } .bd-file-rail .is-plain { padding-left: 42px; } }
@media print { .bd-file-area { display: none !important; } }`;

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
      window.BrightdeskTemplateGallery.create(
        {
          ...product.templates,
          open: (id, choice) => then(() => product.templates.open(id, choice))(),
          own: product.templates.own && { ...product.templates.own, open: id => then(() => product.templates.own.open(id))() }
        },
        { area }
      );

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
                  const found = row('file', name, 'On this computer', then(() => product.recent.open(id)), when);
                  found.dataset.recentId = String(id);
                  return found;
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

    // Word's start screen has a greeting, a New section that folds away, Recent and Favourites and a way to all
    // documents. Home keeps everything it shows and gains those (frame/file-home.js).
    const extendHome = section =>
      window.BrightdeskFileHome
        ? window.BrightdeskFileHome.extend(section, { product: product.name, storage: localStorage, showOpen: product.open ? () => show('open') : null })
        : section;

    const pages = {
      home: () =>
        extendHome(
          page(
            product.name,
            product.create && newTiles(),
            gallery?.few(() => show('new'), undefined, starts),
            product.recent && make('h2', { text: 'Recent' }),
            product.recent && recentRows()
          )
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
      if (id === 'print') printPage ||= window.BrightdeskPrintPage.create(product, { make, icon, twoLines });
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
      chooseScope: product.chooseScope,
      scalings: product.scalings,
      chooseScaling: product.chooseScaling
    });
  }

  window.BrightdeskFileArea = Object.freeze({ create, forWindow });
})();
