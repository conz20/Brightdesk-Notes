// The templates on the File page: cards with a real picture of each one, a larger look before it opens, groups and a search.
// Every picture is taken from the product itself by scripts/take-template-pictures.js, so it shows what opens.
(() => {
  'use strict';

  const FOLDER = 'template-pictures/';
  const STYLES = `
.bd-tpl-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 26px 0 16px; }
.bd-tpl-tools h2 { margin: 0 10px 0 0; }
.bd-file-area .bd-tpl-tools input[type="search"] { box-sizing: border-box; width: min(300px, 100%); height: 32px; padding: 0 11px; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 4px; }
.bd-tpl-tools button { height: 30px; padding: 0 13px; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 15px; cursor: pointer; }
.bd-tpl-tools button:hover { border-color: var(--fa-accent); }
.bd-tpl-tools button[aria-pressed="true"] { color: #fff; background: var(--fa-fill); border-color: var(--fa-fill); }
.bd-tpl-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--tpl-width, 176px), 1fr)); gap: 24px 20px; max-width: 1240px; }
.bd-tpl-card { display: grid; align-content: start; gap: 9px; min-width: 0; padding: 0; color: var(--fa-ink); background: none; border: 0; text-align: left; cursor: pointer; }
.bd-tpl-card .bd-tpl-frame { display: block; overflow: hidden; aspect-ratio: var(--tpl-shape, 210 / 297); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 5px; box-shadow: 0 1px 3px rgba(0, 0, 0, .12); transition: box-shadow .12s; }
.bd-tpl-card img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: top left; }
.bd-tpl-card:hover .bd-tpl-frame { border-color: var(--fa-accent); box-shadow: 0 0 0 1px var(--fa-accent), 0 6px 16px rgba(0, 0, 0, .2); }
.bd-file-area .bd-tpl-card:focus-visible { outline: 0; }
.bd-tpl-card:focus-visible .bd-tpl-frame { outline: 2px solid var(--fa-accent); outline-offset: 2px; }
.bd-tpl-card b { display: block; overflow: hidden; font-size: 13.5px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.bd-tpl-card small { display: block; margin-top: 1px; color: var(--fa-quiet); font-size: 12px; }
.bd-tpl-none { margin: 6px 0; }
/* Like Word's Home page, the empty file has its own row above the templates, and it is drawn large. */
.bd-tpl-new { margin: 26px 0 6px; }
.bd-tpl-new h2 { margin: 0 0 14px; }
.bd-tpl-new .bd-tpl-cards { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 24px 28px; }
.bd-tpl-new .bd-tpl-card { width: var(--tpl-width, 176px); }
.bd-tpl-new .bd-tpl-card:first-child { width: calc(var(--tpl-width, 176px) * 1.6); }
.bd-tpl-new .bd-tpl-card b { font-size: 15px; }
.bd-tpl-more { margin-left: auto; }
.bd-tpl-look { box-sizing: border-box; width: min(1040px, 94vw); max-width: none; height: min(720px, 90vh); max-height: none; padding: 0; overflow: hidden; color: var(--fa-ink); background: var(--fa-back); border: 1px solid var(--fa-rule); border-radius: 9px; box-shadow: 0 22px 60px rgba(0, 0, 0, .4); }
.bd-tpl-look::backdrop { background: rgba(0, 0, 0, .5); }
.bd-tpl-look[open] { display: grid; grid-template-columns: minmax(0, 1fr) 340px; }
.bd-tpl-stage { display: grid; grid-template-columns: 52px minmax(0, 1fr) 52px; grid-template-rows: minmax(0, 1fr) auto; align-items: center; min-height: 0; background: var(--fa-desk); }
.bd-tpl-stage > img { grid-column: 2; justify-self: center; max-width: 100%; max-height: 100%; min-height: 0; box-sizing: border-box; padding: 22px 0; object-fit: contain; filter: drop-shadow(0 2px 8px rgba(0, 0, 0, .3)); }
.bd-tpl-step { display: grid; place-items: center; width: 38px; height: 38px; margin: auto; padding: 0; color: var(--fa-ink); background: var(--fa-field); border: 1px solid var(--fa-rule); border-radius: 50%; cursor: pointer; }
.bd-tpl-step:hover { border-color: var(--fa-accent); }
.bd-tpl-strip { display: flex; grid-column: 1 / -1; justify-content: center; gap: 8px; padding: 0 12px 14px; overflow-x: auto; }
.bd-tpl-strip button { flex: 0 0 auto; width: 76px; padding: 0; overflow: hidden; background: var(--fa-field); border: 2px solid transparent; border-radius: 4px; cursor: pointer; }
.bd-tpl-strip button[aria-pressed="true"] { border-color: var(--fa-accent); }
.bd-tpl-strip img { display: block; width: 100%; }
.bd-tpl-words { display: flex; flex-direction: column; min-height: 0; padding: 20px 26px 24px; overflow-y: auto; }
.bd-tpl-words .bd-tpl-close { display: grid; place-items: center; align-self: flex-end; width: 32px; height: 32px; margin: -6px -10px 4px 0; padding: 0; color: var(--fa-ink); background: none; border: 0; border-radius: 4px; cursor: pointer; }
.bd-tpl-words .bd-tpl-close:hover { background: var(--fa-tint); }
.bd-tpl-words h2 { margin: 0 0 4px; color: var(--fa-ink); font-size: 23px; font-weight: 500; line-height: 1.25; }
.bd-tpl-words .bd-tpl-group { margin: 0 0 14px; color: var(--fa-quiet); font-size: 12.5px; }
.bd-tpl-words p { margin: 0 0 14px; line-height: 1.5; }
.bd-tpl-words h3 { margin: 4px 0 7px; font-size: 13px; font-weight: 600; }
.bd-tpl-words ul { margin: 0 0 18px; padding-left: 18px; line-height: 1.6; }
.bd-tpl-words .bd-tpl-go { height: 40px; margin-top: 4px; color: #fff; background: var(--fa-fill); border: 0; border-radius: 4px; font-weight: 600; cursor: pointer; }
.bd-tpl-words .bd-tpl-go:hover { filter: brightness(1.08); }
.bd-tpl-words .bd-tpl-go:disabled { opacity: .6; cursor: default; }
.bd-tpl-words .bd-tpl-tick { display: flex; align-items: center; gap: 8px; margin: 0 0 14px; cursor: pointer; }
.bd-tpl-words .bd-tpl-tick input { width: 16px; height: 16px; margin: 0; accent-color: var(--fa-accent); }
.bd-tpl-words .bd-tpl-note { margin: 12px 0 0; color: var(--fa-quiet); font-size: 12.5px; }
.bd-tpl-look button:focus-visible { outline: 2px solid var(--fa-accent); outline-offset: 2px; }
/* Templates someone imported. Their picture is the template itself, drawn small without running anything in it. */
.bd-tpl-own { margin: 26px 0 6px; }
.bd-tpl-own .bd-tpl-tools { margin-top: 0; }
.bd-tpl-own > p { margin: 0 0 14px; color: var(--fa-quiet); }
.bd-tpl-page { position: relative; display: block; width: 100%; height: 100%; overflow: hidden; background: #fff; }
.bd-tpl-page iframe { position: absolute; top: 0; left: 0; width: 400%; height: 400%; border: 0; transform: scale(.25); transform-origin: 0 0; pointer-events: none; }
.bd-tpl-page i { position: absolute; right: 6px; bottom: 6px; padding: 1px 6px; color: #fff; background: var(--fa-fill); border-radius: 3px; font-size: 11px; font-style: normal; font-weight: 600; }
.bd-tpl-stage > iframe { grid-column: 2; justify-self: center; align-self: stretch; width: min(100%, 720px); height: calc(100% - 44px); margin: 22px 0; background: #fff; border: 0; box-shadow: 0 2px 8px rgba(0, 0, 0, .3); }
.bd-tpl-words .bd-tpl-remove { height: 36px; margin-top: 10px; color: var(--fa-ink); background: none; border: 1px solid var(--fa-rule); border-radius: 4px; cursor: pointer; }
.bd-tpl-words .bd-tpl-remove:hover { border-color: var(--fa-accent); }
@media (max-width: 860px) { .bd-tpl-look[open] { grid-template-columns: minmax(0, 1fr) 270px; } .bd-tpl-words { padding: 16px 18px; } }
@media (prefers-reduced-motion: reduce) { .bd-tpl-card .bd-tpl-frame { transition: none; } }`;

  const DRAWN = {
    close: 'M6 6l12 12M18 6L6 18',
    before: 'M14 6l-6 6 6 6',
    after: 'M10 6l6 6-6 6'
  };

  function make(tag, { text, ...properties } = {}, children = []) {
    const element = Object.assign(document.createElement(tag), properties);
    if (text !== undefined) element.textContent = text;
    element.append(...children.filter(Boolean));
    return element;
  }
  function icon(name) {
    const space = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(space, 'svg');
    const path = document.createElementNS(space, 'path');
    path.setAttribute('d', DRAWN[name]);
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    svg.setAttribute('aria-hidden', 'true');
    svg.append(path);
    return svg;
  }
  const iconButton = (name, caption, className) => {
    const button = make('button', { type: 'button', className, title: caption }, [icon(name)]);
    button.setAttribute('aria-label', caption);
    return button;
  };

  const plain = words => String(words).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss');
  const shownWords = words => {
    const say = globalThis.BrightdeskWindowWords?.say;
    return words && typeof say === 'function' ? say(words) : words;
  };
  // Every word typed has to be somewhere in the name, the description, the group or the extra search words.
  function search(items, { words = '', group = '' } = {}) {
    const wanted = plain(words).split(/\s+/).filter(Boolean);
    return items.filter(item => {
      if (group && item.group !== group) return false;
      const fields = [item.name, item.about, item.group, ...(item.inside || [])];
      // The words are shown in the chosen language, so they are searched in it too, and in English.
      const all = plain([...fields, ...fields.map(shownWords), item.words || ''].join(' '));
      return wanted.every(word => all.includes(word));
    });
  }
  // An imported template is shown from its own contents, inside a frame that runs nothing and fetches nothing.
  const QUIET_PAGE = "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:\">";
  const quietFrame = (html, title) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', '');
    frame.setAttribute('referrerpolicy', 'no-referrer');
    frame.title = title;
    frame.srcdoc = `<!doctype html><html><head>${QUIET_PAGE}<style>body{margin:48px 56px;font:15px/1.5 Calibri,Carlito,'Segoe UI',sans-serif;color:#222;background:#fff}img{max-width:100%}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:3px 6px}</style></head><body>${html || ''}</body></html>`;
    return frame;
  };
  const FAMILY_MARK = { word: 'W', sheet: 'X', slides: 'P' };
  const pictureName = (item, { number = 1, dark = false } = {}) => `${item.id}${number > 1 ? `-${number}` : ''}${dark ? '-dark' : ''}.webp`;

  // `templates` holds { items, shape, width, open, own }. `open(id)` makes the new work from a template.
  // `own`, when a product gives it, holds { list, import, open, preview, remove, findOnline } for templates someone imported.
  // The pictures you click on are always the light version, in light and dark mode alike; the template itself
  // opens dark in dark mode. Each template still has its -dark.webp picture of how it looks in dark mode.
  function create(templates, { area }) {
    const { items } = templates;
    const styles = new CSSStyleSheet();
    styles.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, styles];
    const picture = (item, number) =>
      make('img', {
        src: FOLDER + pictureName(item, { number }),
        alt: `Picture of the ${item.name} template${(item.pictures || 1) > 1 ? `, part ${number}` : ''}`,
        draggable: false
      });

    let withExamples = true;

    /* ---------- the larger look ---------- */
    function look(list, start) {
      let at = list.indexOf(start);
      const stage = make('div', { className: 'bd-tpl-stage' });
      const words = make('div', { className: 'bd-tpl-words' });
      const box = make('dialog', { className: 'bd-tpl-look' }, [stage, words]);
      const step = by => {
        at = (at + by + list.length) % list.length;
        draw();
      };
      function draw(focus) {
        const item = list[at];
        box.setAttribute('aria-label', `${item.name} template`);
        const large = picture(item, 1);
        const before = iconButton('before', 'Template before', 'bd-tpl-step');
        const after = iconButton('after', 'Next template', 'bd-tpl-step');
        before.addEventListener('click', () => step(-1));
        after.addEventListener('click', () => step(1));
        before.hidden = after.hidden = list.length < 2;
        const parts = Array.from({ length: item.pictures || 1 }, (_, index) => index + 1);
        const strip = make(
          'div',
          { className: 'bd-tpl-strip', hidden: parts.length < 2 },
          parts.length < 2
            ? []
            : parts.map(number => {
                const button = make('button', { type: 'button', title: `Part ${number}` }, [picture(item, number)]);
                button.setAttribute('aria-pressed', String(number === 1));
                button.addEventListener('click', () => {
                  const next = picture(item, number);
                  large.src = next.src;
                  large.alt = next.alt;
                  strip.querySelectorAll('button').forEach(other => other.setAttribute('aria-pressed', String(other === button)));
                });
                return button;
              })
        );
        stage.replaceChildren(before, large, after, strip);
        const close = iconButton('close', 'Close', 'bd-tpl-close');
        close.addEventListener('click', () => box.close());
        const go = make('button', {
          type: 'button',
          className: 'bd-tpl-go',
          text: 'Create'
        });
        go.addEventListener('click', async () => {
          go.disabled = true;
          box.close();
          await templates.open(item.id, { examples: withExamples });
        });
        // Some products come with example rows. Whoever wants to start empty takes the tick away.
        const tick = make('input', { type: 'checkbox', checked: withExamples });
        tick.addEventListener('change', () => {
          withExamples = tick.checked;
        });

        words.replaceChildren(
          close,
          make('h2', { text: item.name }),
          make('p', { className: 'bd-tpl-group', text: item.group }),
          make('p', { text: item.about }),
          ...(item.inside?.length
            ? [
                make('h3', { text: 'What is inside' }),
                make(
                  'ul',
                  {},
                  item.inside.map(text => make('li', { text }))
                )
              ]
            : []),
                    ...(templates.examples ? [make('label', { className: 'bd-tpl-tick' }, [tick, templates.examples])] : []),
          go,
          make('p', { className: 'bd-tpl-note', text: templates.note || 'The picture shows exactly what opens. You can change every word and colour.' })
        );
        (focus || go).focus?.();
      }
      box.addEventListener('keydown', event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        step(event.key === 'ArrowLeft' ? -1 : 1);
      });
      // A press beside the window closes it.
      box.addEventListener('click', event => event.target === box && box.close());
      const from = document.activeElement;
      box.addEventListener('close', () => {
        box.remove();
        if (from?.isConnected) from.focus();
      });
      area.append(box);
      draw();
      box.showModal();
      box.querySelector('.bd-tpl-go').focus();
      return box;
    }

    /* ---------- templates someone imported ---------- */
    const own = templates.own;
    const previews = new Map();
    const previewOf = item => {
      if (!previews.has(item.id)) previews.set(item.id, Promise.resolve(own.preview(item.id)).then(made => ({ html: made?.html || '', warnings: (made?.importWarnings || []).filter(text => typeof text === 'string') })).catch(() => ({ html: '', warnings: [] })));
      return previews.get(item.id);
    };
    const checkedWords = item => item.checks?.virusScan === 'clean'
      ? `Checked for safety when it was imported, including by ${item.checks.scanner}.`
      : 'Checked for safety when it was imported. No virus scanner on this computer could check it as well.';
    function ownLook(item, refresh) {
      const stage = make('div', { className: 'bd-tpl-stage' }, [make('p', { text: 'Getting the preview ready…' })]);
      const differences = make('div');
      previewOf(item).then(({ html, warnings }) => {
        stage.replaceChildren(quietFrame(html, `Preview of ${item.name}`));
        if (warnings.length) differences.replaceChildren(make('h3', { text: 'What may look different' }), make('ul', {}, warnings.map(text => make('li', { text }))));
      });
      const close = iconButton('close', 'Close', 'bd-tpl-close');
      const go = make('button', { type: 'button', className: 'bd-tpl-go', text: 'Create' });
      const removeButton = make('button', { type: 'button', className: 'bd-tpl-remove', text: 'Remove from your templates' });
      const notes = (item.notes || []).map(note => note.message).filter(Boolean);
      const words = make('div', { className: 'bd-tpl-words' }, [
        close,
        make('h2', { text: item.name }),
        make('p', { className: 'bd-tpl-group', text: `Imported from ${item.originalFileName}` }),
        make('p', { text: checkedWords(item) }),
        ...(notes.length ? [make('h3', { text: 'What Brightdesk changed' }), make('ul', {}, notes.map(text => make('li', { text })))] : []),
        differences,
        go,
        removeButton,
        make('p', { className: 'bd-tpl-note', text: 'Your templates are kept on this device and work without the internet.' })
      ]);
      const box = make('dialog', { className: 'bd-tpl-look' }, [stage, words]);
      box.setAttribute('aria-label', `${item.name} template`);
      close.addEventListener('click', () => box.close());
      go.addEventListener('click', async () => {
        go.disabled = true;
        box.close();
        await own.open(item.id);
      });
      removeButton.addEventListener('click', async () => {
        if (!confirm('Remove this template? The file you downloaded is not changed.')) return;
        await own.remove(item.id);
        previews.delete(item.id);
        box.close();
        refresh();
      });
      box.addEventListener('click', event => event.target === box && box.close());
      box.addEventListener('close', () => box.remove());
      area.append(box);
      box.showModal();
      go.focus();
      return box;
    }
    const ownCard = (item, refresh) => {
      const page = make('span', { className: 'bd-tpl-page' }, [make('i', { text: FAMILY_MARK[item.family] || '' })]);
      previewOf(item).then(({ html }) => page.prepend(quietFrame(html, `Picture of ${item.name}`)));
      const button = make('button', { type: 'button', className: 'bd-tpl-card', title: item.name }, [
        make('span', { className: 'bd-tpl-frame' }, [page]),
        make('span', {}, [make('b', { text: item.name }), make('small', { text: 'Your template' })])
      ]);
      button.dataset.ownTemplate = item.id;
      button.addEventListener('click', () => ownLook(item, refresh));
      return button;
    };
    // The section with the templates someone imported, and the ways to add more.
    function ownSection() {
      if (!own) return null;
      const grid = cards();
      const empty = make('p', { text: 'Templates you import appear here. They are kept on this device and work without the internet.' });
      const status = make('p', { className: 'bd-tpl-none', hidden: true });
      status.setAttribute('role', 'status');
      const refresh = async () => {
        const listed = await own.list().catch(() => []);
        grid.replaceChildren(...listed.map(item => ownCard(item, refresh)));
        empty.hidden = listed.length > 0;
      };
      const add = make('button', { type: 'button', text: 'Import a template…' });
      add.addEventListener('click', async () => {
        add.disabled = true;
        try {
          const result = await own.import();
          if (result?.canceled) return;
          status.hidden = false;
          if (result?.ok) status.replaceChildren(make('span', { text: 'Template imported' }));
          else status.replaceChildren(make('b', { text: 'This file was not imported.' }), ' ', make('span', { text: result?.message || '' }));
          await refresh();
        } finally {
          add.disabled = false;
        }
      });
      const online = make('button', { type: 'button', text: 'Find templates online' });
      online.title = 'Opens template websites in your web browser. Download one there, then import it here.';
      online.addEventListener('click', () => own.findOnline());
      refresh();
      return make('section', { className: 'bd-tpl-own' }, [
        make('div', { className: 'bd-tpl-tools' }, [make('h2', { text: 'Your templates' }), add, online]),
        empty,
        status,
        grid
      ]);
    }

    const card = (item, list) => {
      const button = make('button', { type: 'button', className: 'bd-tpl-card', title: item.about }, [
        make('span', { className: 'bd-tpl-frame' }, [picture(item, 1)]),
        make('span', {}, [make('b', { text: item.name }), make('small', { text: item.group })])
      ]);
      button.dataset.template = item.id;
      button.addEventListener('click', () => look(list(), item));
      return button;
    };
    // A card that starts something new, such as the empty file. Its picture is taken from the product like the templates' pictures.
    const startCard = start => {
      const button = make('button', { type: 'button', className: 'bd-tpl-card bd-tpl-blank' }, [
        make('span', { className: 'bd-tpl-frame' }, [
          make('img', { src: FOLDER + pictureName(start), alt: `Picture of ${start.caption}`, draggable: false })
        ]),
        make('span', {}, [make('b', { text: start.caption }), make('small', { text: start.about || 'Start from nothing' })])
      ]);
      button.dataset.template = start.id;
      button.addEventListener('click', start.pick);
      return button;
    };
    const cards = () => {
      const grid = make('div', { className: 'bd-tpl-cards' });
      if (templates.shape) grid.style.setProperty('--tpl-shape', templates.shape);
      if (templates.width) grid.style.setProperty('--tpl-width', `${templates.width}px`);
      return grid;
    };

    // The row above the templates with the empty file first, as large cards.
    const startRow = starts => {
      if (!starts.length) return null;
      const grid = cards();
      grid.append(...starts.map(startCard));
      return make('section', { className: 'bd-tpl-new' }, [make('h2', { text: 'Start new' }), grid]);
    };

    // Everything, with groups and a search. It belongs on the New page.
    function full(starts = []) {
      const chosen = { words: '', group: '' };
      const grid = cards();
      const none = make('p', { className: 'bd-tpl-none', hidden: true });
      none.setAttribute('role', 'status');
      let found = items;
      const draw = () => {
        found = search(items, chosen);
        grid.replaceChildren(...found.map(item => card(item, () => found)));
        none.hidden = found.length > 0;
        none.textContent = found.length ? '' : 'No template matches this search. Try another word, or start with an empty one above.';
      };
      const field = make('input', {
        type: 'search',
        placeholder: 'Search for templates'
      });
      field.setAttribute('aria-label', 'Search for templates');
      field.addEventListener('input', () => {
        chosen.words = field.value;
        draw();
      });
      const groups = [...new Set(items.map(item => item.group))];
      const buttons = ['', ...groups].map(group => {
        const button = make('button', { type: 'button', text: group || 'All' });
        button.setAttribute('aria-pressed', String(group === ''));
        button.addEventListener('click', () => {
          chosen.group = group;
          buttons.forEach(other => other.setAttribute('aria-pressed', String(other === button)));
          draw();
        });
        return button;
      });
      draw();
      return make('div', { className: 'bd-tpl' }, [
        startRow(starts),
        ownSection(),
        make('div', { className: 'bd-tpl-tools' }, [make('h2', { text: 'Templates' }), field, ...buttons]),
        grid,
        none
      ]);
    }

    // The first few. They belong on the Home page, with a way to all of them.
    function few(showAll, count = templates.first || 5, starts = []) {
      const grid = cards();
      const first = items.slice(0, count);
      grid.append(...first.map(item => card(item, () => first)));
      const more = make('button', {
        type: 'button',
        className: 'bd-tpl-more',
        text: 'More templates'
      });
      more.addEventListener('click', showAll);
      return make('div', { className: 'bd-tpl' }, [startRow(starts), ownSection(), make('div', { className: 'bd-tpl-tools' }, [make('h2', { text: 'Templates' }), more]), grid]);
    }

    return Object.freeze({
      full,
      few,
      look: id =>
        look(
          items,
          items.find(item => item.id === id)
        )
    });
  }

  // The same picture for the product's own windows.
  const small = id => make('img', { src: FOLDER + pictureName({ id }), alt: '', draggable: false });

  const api = Object.freeze({ create, search, small, pictureName });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else window.BrightdeskTemplateGallery = api;
})();
