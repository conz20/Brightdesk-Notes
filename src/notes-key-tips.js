// Key tips: Alt on its own, or F10, shows a letter on every tab. The letter opens the tab and shows a letter on every command.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.BrightdeskKeyTips = api;
    root.document.addEventListener('DOMContentLoaded', () => api.start(root));
  }
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

  // One letter for each name: the wished one first, such as B for Bold, then one from the name. With more names than letters,
  // the last letters of the alphabet begin a pair, so no tip is the beginning of another one.
  function letters(names, wishes = []) {
    let pairs = 0;
    while (ALPHABET.length - pairs + pairs * ALPHABET.length < names.length) pairs += 1;
    const single = ALPHABET.slice(0, ALPHABET.length - pairs);
    const free = new Set(single);
    const wished = names.map((_, index) => {
      const wish = wishes[index];
      return free.delete(wish) ? wish : null;
    });
    const tips = names.map((name, index) => {
      if (wished[index]) return wished[index];
      const words = name.toUpperCase().split(/[^A-Z]+/);
      // The first letter of each word first, then any other letter of the name.
      const letter = [...words.map(word => word[0]), ...words.join('')].find(one => free.has(one));
      if (letter) free.delete(letter);
      return letter || null;
    });
    const left = [...free, ...ALPHABET.slice(ALPHABET.length - pairs).flatMap(first => ALPHABET.map(second => first + second))];
    return tips.map(tip => tip || left.shift() || null);
  }

  function start(window) {
    const { document } = window;
    const $ = id => document.getElementById(id);
    let level = null;
    let layer = null;
    let marks = [];
    let typed = '';
    let aloneKey = null;

    const isShown = part => {
      const box = part.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && box.left >= 0 && box.right <= window.innerWidth + 1 && !part.disabled && part.checkVisibility();
    };
    // The English name, so that the letters stay the same in every language.
    const nameOf = part => {
      const words = (!part.getAttribute('aria-label') && part.querySelector('.bd-caption')) || part;
      return window.BrightdeskWindowWords ? window.BrightdeskWindowWords.nameOf(words) : (words.getAttribute('aria-label') || words.textContent).trim();
    };

    // The letter a command already has together with Ctrl, such as B for Bold.
    const wishOf = part => /^(?:Control|Meta)\+([A-Z])$/.exec(part.getAttribute('aria-keyshortcuts') || '')?.[1];

    // A tip never covers the words of its command. Beside words it stands on the picture, or before words without one.
    function placeOf(part, box) {
      const middle = box.top + box.height / 2;
      if (level === 'menu') return [box.right - 14, middle];
      if (!part.matches('.bd-tool-small, .bd-rows .bd-tool, .bd-stack .bd-tool')) return [box.left + box.width / 2, box.bottom + 3];
      const words = part.querySelector('.bd-caption')?.getBoundingClientRect();
      if (!words?.width) return [box.left + box.width / 2, box.bottom + 3];
      return [part.querySelector('svg') ? box.left + 11 : words.left - 10, middle];
    }

    function close() {
      layer?.remove();
      for (const { part } of marks) delete part.dataset.keyTip;
      layer = null;
      marks = [];
      typed = '';
      level = null;
    }

    function draw(next, parts, tips) {
      close();
      level = next;
      layer = document.createElement('div');
      layer.className = 'bd-key-tips';
      layer.popover = 'manual';
      layer.setAttribute('aria-hidden', 'true');
      parts.forEach((part, index) => {
        if (!tips[index]) return;
        const box = part.getBoundingClientRect();
        const mark = document.createElement('span');
        mark.textContent = tips[index];
        const [left, top] = placeOf(part, box);
        mark.style.left = `${left}px`;
        mark.style.top = `${top}px`;
        layer.append(mark);
        part.dataset.keyTip = tips[index];
        marks.push({ part, mark, tip: tips[index] });
      });
      document.body.append(layer);
      layer.showPopover();
    }

    function showTabs() {
      const tabs = [...document.querySelectorAll('.bd-file, #ribbon-tabs button')].filter(isShown);
      // The same letters that already work together with Alt.
      const names = tabs.map(tab => (tab.hasAttribute('aria-label') ? tab.textContent.trim() : nameOf(tab)));
      const known = window.BrightdeskShortcuts.tabKeys(names, [], false);
      draw(
        'tabs',
        tabs,
        names.map(name => known.find(entry => entry.tab === name)?.keys.at(-1))
      );
    }

    function showTools() {
      const tools = [...$('toolbar').querySelectorAll('button, select, input')].filter(isShown);
      if (tools.length) draw('tools', tools, letters(tools.map(nameOf), tools.map(wishOf)));
      else close();
    }

    function showMenu() {
      const lines = [...document.querySelectorAll('.bd-menu button')].filter(isShown);
      if (lines.length) draw('menu', lines, letters(lines.map(nameOf)));
      else close();
    }

    const afterDrawing = work => window.requestAnimationFrame(() => window.requestAnimationFrame(work));

    function choose({ part }) {
      const was = level;
      close();
      if (part.matches('select, input')) {
        part.focus();
        return;
      }
      part.click();
      // The File tab fills the window with pages of its own.
      if (was === 'tabs') {
        if (!part.matches('.bd-file')) afterDrawing(showTools);
        return;
      }
      if (part.hasAttribute('aria-haspopup')) afterDrawing(showMenu);
    }

    function press(letter) {
      const next = typed + letter;
      const possible = marks.filter(({ tip }) => tip.startsWith(next));
      // A letter that is not shown does nothing, so a slip does not close the tips.
      if (!possible.length) return;
      const found = possible.find(({ tip }) => tip === next);
      if (found) {
        choose(found);
        return;
      }
      typed = next;
      for (const { mark, tip } of marks) mark.hidden = !tip.startsWith(typed);
    }

    const canShow = () => !document.querySelector('dialog[open]') && !document.querySelector('.bd-file-area')?.getClientRects().length;

    function toggle() {
      if (level) close();
      else if (canShow()) showTabs();
    }

    window.addEventListener(
      'keydown',
      event => {
        const isPlainAlt = event.key === 'Alt' && !event.ctrlKey && !event.shiftKey && !event.metaKey && !event.getModifierState('AltGraph');
        if (isPlainAlt) {
          if (!event.repeat) aloneKey = event.code;
          return;
        }
        // Alt with another key is a shortcut or a typed sign, not a wish for the tips.
        aloneKey = null;
        if (event.isComposing) return;
        const isF10 = event.key === 'F10' && !event.ctrlKey && !event.shiftKey && !event.metaKey && !event.altKey;
        if (isF10) toggle();
        else if (!level) return;
        else if (event.ctrlKey || event.metaKey || event.altKey) {
          close();
          return;
        } else if (event.key === 'Escape') {
          if (level === 'menu') document.querySelector('.bd-menu')?.hidePopover();
          if (level === 'tools') showTabs();
          else close();
        } else {
          // A keyboard for another script still has its Latin letters in the same places.
          const letter = /^[a-z]$/i.test(event.key) ? event.key.toUpperCase() : /^Key([A-Z])$/.exec(event.code)?.[1];
          if (letter) press(letter);
          else if (level === 'menu' && /^(?:Arrow|Tab|Enter| )/.test(event.key)) {
            // The arrows and Enter go on working in the menu itself.
            close();
            return;
          }
        }
        event.preventDefault();
        event.stopImmediatePropagation();
      },
      true
    );
    window.addEventListener(
      'keyup',
      event => {
        if (event.key !== 'Alt') return;
        const isAlone = aloneKey === event.code;
        aloneKey = null;
        if (!isAlone) return;
        event.preventDefault();
        toggle();
      },
      true
    );
    for (const name of ['pointerdown', 'wheel', 'blur', 'resize'])
      window.addEventListener(
        name,
        event => {
          if (name === 'blur' && event.target !== window) return;
          aloneKey = null;
          if (level) close();
        },
        { capture: true, passive: true }
      );
  }

  return Object.freeze({ letters, start });
});
