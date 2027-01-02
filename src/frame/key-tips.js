// Letters over the ribbon when Alt is pressed, so every button can be used without a mouse.
// Press and let go of Alt, then the letters shown. Esc goes back a step and Alt puts them away.
// The tab letters come from shortcuts.js, so Alt+H and the H shown over Home are always the same.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskKeyTips = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const range = (first, count) => Array.from({ length: count }, (_, at) => String.fromCharCode(first.charCodeAt(0) + at));
  const SECONDS = [...range('A', 26), ...range('1', 9)];

  // One letter for a name that starts with a letter of its own, and two for names that share a first letter.
  // No code is the start of another one, so it is always clear when a code is complete.
  // Letters in reserved already belong to something else in view.
  function codesFor(names, reserved = []) {
    const plain = names.map(name =>
      name
        .normalize('NFD')
        .toUpperCase()
        .replaceAll(/[^A-Z0-9 ]/g, '')
    );
    const first = plain.map(name => [...name, ...SECONDS].find(one => /[A-Z]/.test(one) && !reserved.includes(one)) || '');
    const used = new Map();
    return plain.map((name, at) => {
      const letter = first[at];
      if (!letter) return '';
      if (first.filter(one => one === letter).length === 1) return letter;
      if (!used.has(letter)) used.set(letter, new Set());
      const taken = used.get(letter);
      const rest = name.slice(name.indexOf(letter) + 1);
      // The first letters of the next words are easiest to remember, then the other letters of the name.
      const starts = [...rest.matchAll(/ ([A-Z1-9])/g)].map(found => found[1]);
      const second = [...starts, ...rest, ...SECONDS].find(one => SECONDS.includes(one) && !taken.has(one));
      if (!second) return '';
      taken.add(second);
      return letter + second;
    });
  }

  // What was typed, as a letter or number. Keyboards without Latin letters use the place of the key.
  function typedBy(event) {
    if (/^[a-z1-9]$/i.test(event.key)) return event.key.toUpperCase();
    const place = /^(?:Key([A-Z])|(?:Digit|Numpad)([1-9]))$/.exec(event.code || '');
    return place ? place[1] || place[2] : '';
  }

  const STYLES = `
.bd-key-tips { position: fixed; inset: 0; z-index: 2147483000; pointer-events: none; }
.bd-key-tips span { position: absolute; box-sizing: border-box; min-width: 18px; height: 18px; padding: 0 4px; color: #fff; background: #26262b; border: 1px solid #fff; border-radius: 3px; box-shadow: 0 1px 3px rgb(0 0 0 / 35%); font: 600 11px/16px Inter, system-ui, sans-serif; text-align: center; white-space: nowrap; transform: translateX(-50%); }
@media print { .bd-key-tips { display: none; } }`;

  const seen = part => part.getClientRects().length > 0;
  const usable = part => seen(part) && !part.disabled && part.getAttribute('aria-disabled') !== 'true';

  // tabs() gives the letter and button of each tab, and caption() the English name of a button.
  function start({ tabs, caption }) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    let layer = null;
    let tips = [];
    let typed = '';
    let inTab = false;
    let altAlone = false;

    function hide() {
      layer?.remove();
      layer = null;
      tips = [];
      typed = '';
      inTab = false;
    }

    function draw() {
      layer.replaceChildren(
        ...tips
          .filter(tip => tip.code.startsWith(typed))
          .map(tip => {
            const mark = document.createElement('span');
            const place = tip.part.getBoundingClientRect();
            mark.textContent = tip.code;
            // Over the icon of a button with its name beside it, so the names can still be read.
            const beside = tip.control && place.width > 44 && place.height < 40;
            const left = beside ? place.left + 13 : place.left + place.width / 2;
            const top = beside ? place.top + place.height / 2 - 7 : place.bottom - 7;
            mark.style.left = `${Math.min(Math.max(left, 14), window.innerWidth - 14)}px`;
            mark.style.top = `${Math.min(top, window.innerHeight - 20)}px`;
            return mark;
          })
      );
    }

    function show(next, tabOpen) {
      hide();
      if (!next.length) return;
      tips = next;
      inTab = tabOpen;
      layer = document.createElement('div');
      layer.className = 'bd-key-tips';
      // They are for the eyes only: screen readers already say the name and keys of each button.
      layer.setAttribute('aria-hidden', 'true');
      layer.setAttribute('translate', 'no');
      document.body.append(layer);
      draw();
    }

    const busy = () => document.querySelector('dialog[open], .bd-menu') || [...document.querySelectorAll('.bd-file-area')].some(seen);

    function showTabs() {
      const all = tabs().map(({ letter, button }) => ({
        code: letter,
        part: button,
        tab: true
      }));
      const letters = new Set(all.map(tip => tip.code));
      const add = (code, part) => {
        if (part && !letters.has(code[0]) && usable(part)) all.push({ code, part });
      };
      [...document.querySelectorAll('.bd-quick button, .pages-quick-access button')].slice(0, 9).forEach((button, at) => add(String(at + 1), button));
      add('Q', document.querySelector('.bd-search, #pages-command-input'));
      add('ZS', document.querySelector('.bd-share, #pages-share'));
      add('ZK', document.querySelector('.bd-keys-button'));
      // A window with one bar and no tabs shows the letters of its buttons straight away.
      if (!all.some(tip => tip.tab && tip.part.closest('#ribbon-tabs'))) all.push(...controls([...letters, 'Q', 'Z']));
      show(
        all.filter(tip => seen(tip.part)),
        false
      );
    }

    // A font box has no name of its own: it stands in for the plain list before it, which has one.
    const nameOf = part => {
      const list = part.matches('.bd-picker input') && part.closest('.bd-picker').previousElementSibling;
      return caption(part) || (list && caption(list)) || part.title || '';
    };

    function controls(reserved) {
      // Hidden controls count too, so a letter stays the same when the window is made smaller.
      const parts = [...document.querySelectorAll('#toolbar :is(button, select:not([data-brightdesk-fonts="on"]), input:not([type="hidden"]))')];
      const codes = codesFor(parts.map(nameOf), reserved);
      return parts.map((part, at) => ({ code: codes[at], part, control: true })).filter(tip => tip.code && usable(tip.part));
    }

    // The tab draws its buttons first.
    const openedTab = () =>
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (!busy()) show(controls(), true);
        })
      );

    function use(tip) {
      hide();
      if (tip.part.matches('select, input:not([type="checkbox"], [type="radio"], [type="button"])')) {
        tip.part.focus();
        tip.part.select?.();
        return;
      }
      tip.part.click();
      if (tip.tab) openedTab();
    }

    function onKey(event) {
      if (event.key === 'Alt') {
        if (!event.repeat) altAlone = !(event.ctrlKey || event.shiftKey || event.metaKey);
        if (layer) event.preventDefault();
        return;
      }
      altAlone = false;
      if (!layer || ['Shift', 'Control', 'Meta', 'AltGraph', 'CapsLock', 'NumLock'].includes(event.key)) return;
      // Another shortcut, or moving with the arrows, ends the letters and still does its own work.
      if (event.altKey || event.ctrlKey || event.metaKey || /^(Arrow|Tab$|F\d|Page|Home$|End$)/.test(event.key)) {
        hide();
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.key === 'Escape') {
        if (typed) {
          typed = '';
          draw();
        } else if (inTab) showTabs();
        else hide();
        return;
      }
      const next = typed + typedBy(event);
      if (next === typed) return;
      const exact = tips.find(tip => tip.code === next);
      if (exact) use(exact);
      else if (tips.some(tip => tip.code.startsWith(next))) {
        typed = next;
        draw();
      }
    }

    function onKeyUp(event) {
      if (event.key !== 'Alt' || !altAlone) return;
      altAlone = false;
      event.preventDefault();
      if (layer) hide();
      else if (!busy()) showTabs();
    }

    const stop = () => {
      altAlone = false;
      if (layer) hide();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKeyUp, true);
    for (const name of ['pointerdown', 'wheel']) window.addEventListener(name, stop, { capture: true, passive: true });
    for (const name of ['blur', 'resize']) window.addEventListener(name, stop);

    return Object.freeze({ openedTab });
  }

  return Object.freeze({ start, codesFor, typedBy });
});
