// Small choices of the Options window that are the same in every Brightdesk product:
//   the small toolbar by the text that is selected, keyboard shortcuts in the tips of buttons, animations, and the ribbon.
// Each one is kept on this computer. A product only gets the ones that it has something for.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    const choices = api.create({
      storage: () => root.localStorage,
      classes: root.document.documentElement.classList
    });
    root.document.addEventListener('DOMContentLoaded', () => api.addStyles(root.document));
    api.hideTips(root.document, () => choices.isOn('tips'));
    api.playSounds(root, () => !choices.isOn('quiet'));
    root.BrightdeskEverydayOptions = Object.freeze({
      isOn: choices.isOn,
      sections: () => api.sections(choices, root),
      recent: () => api.recent(root)
    });
  }
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const readRecent = window => {
    try {
      return window.localStorage.getItem(RECENT_KEY);
    } catch {
      return null;
    }
  };

  // Everything is on until somebody turns it off. The name is the class of the window while it is off.
  const CHOICES = {
    toolbar: 'bd-no-small-toolbar',
    keys: 'bd-no-keys-in-tips',
    motion: 'bd-no-motion',
    tips: 'bd-no-tips',
    quiet: 'bd-with-sounds'
  };
  const KEY = 'brightdesk-everyday-options';
  // The same as for somebody whose computer is set to show less motion. Slides keep their own transitions.
  const STYLES = `
html.bd-no-small-toolbar :is(.bd-mini-toolbar, .pages-mini-toolbar) { display: none !important; }
html.bd-no-motion :is(*, *::before, *::after) { scroll-behavior: auto !important; transition: none !important; animation: none !important; }`;

  function readOff(raw) {
    try {
      const saved = JSON.parse(raw);
      return Array.isArray(saved) ? Object.keys(CHOICES).filter(id => saved.includes(id)) : [];
    } catch {
      return [];
    }
  }

  // `storage` is asked for each time, as a window that may not keep anything throws when it is read.
  function create({ storage, classes }) {
    let off = [];
    try {
      off = readOff(storage().getItem(KEY));
    } catch {
      // Everything stays on.
    }
    const show = () => Object.entries(CHOICES).forEach(([id, name]) => classes.toggle(name, off.includes(id)));
    show();
    return Object.freeze({
      isOn: id => !off.includes(id),
      set(id, on) {
        off = Object.keys(CHOICES).filter(one => (one === id ? !on : off.includes(one)));
        show();
        try {
          storage().setItem(KEY, JSON.stringify(off));
        } catch {
          // The choice still holds until the window closes.
        }
      }
    });
  }

  // How many recent documents File shows. The others stay where they are.
  const RECENT_KEY = 'brightdesk-recent-shown';
  const RECENT = ['10', '25', '50'];
  const recentShown = raw => Number(RECENT.includes(raw) ? raw : RECENT.at(-1));

  // The tip of a button is its title, which is put away while the pointer is on it.
  function hideTips(document, isShown) {
    let button = null;
    let tip = '';
    const giveBack = () => {
      if (button && !button.getAttribute('title')) button.setAttribute('title', tip);
      button = null;
    };
    document.addEventListener(
      'pointerover',
      event => {
        giveBack();
        const found = isShown() ? null : event.target.closest?.('[title]');
        if (!found) return;
        button = found;
        tip = found.getAttribute('title');
        found.removeAttribute('title');
      },
      true
    );
    document.addEventListener('pointerout', giveBack, true);
  }

  // One short, quiet sound that is made here, so there is no sound file.
  function playSounds(window, isOn) {
    let audio = null;
    window.document.addEventListener(
      'click',
      event => {
        if (!isOn() || !event.target.closest?.('button, [role="tab"], input[type="checkbox"]')) return;
        audio ||= new window.AudioContext();
        const tone = audio.createOscillator();
        const volume = audio.createGain();
        const now = audio.currentTime;
        tone.frequency.value = 620;
        volume.gain.setValueAtTime(0.06, now);
        volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
        tone.connect(volume).connect(audio.destination);
        tone.start(now);
        tone.stop(now + 0.06);
      },
      true
    );
  }

  function addStyles(document) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }

  // What the Options window shows, page by page.
  function sections(choices, window) {
    const shortcuts = window.BrightdeskShortcuts;
    // The button at the end of the tabs, which does the same.
    const ribbon = window.document.querySelector('.bd-ribbon-display, #pages-ribbon-toggle');
    const isCollapsed = () =>
      ribbon.hasAttribute('aria-pressed') ? ribbon.getAttribute('aria-pressed') === 'true' : ribbon.getAttribute('aria-expanded') === 'false';
    const item = (caption, id, then) => ({
      caption,
      current: () => choices.isOn(id),
      pick() {
        choices.set(id, !choices.isOn(id));
        then?.();
      }
    });
    return [
      {
        page: 'general',
        title: 'Appearance',
        items: [
          (window.BrightdeskMiniToolbar || window.BrightdeskPagesMiniToolbar) && item('Show the small toolbar when text is selected', 'toolbar'),
          item('Show tips for buttons', 'tips')
        ].filter(Boolean)
      },
      ribbon && {
        page: 'ribbon',
        title: '',
        items: [
          {
            caption: 'Collapse the ribbon',
            current: isCollapsed,
            pick: () => ribbon.click()
          }
        ]
      },
      {
        page: 'accessibility',
        title: 'Display',
        items: [shortcuts?.showKeys && item('Show keyboard shortcuts in tips', 'keys', shortcuts.showKeys), item('Show animations', 'motion')].filter(Boolean)
      },
      {
        page: 'accessibility',
        title: 'Display',
        items: [
          {
            caption: 'Play a sound when a button is pressed',
            current: () => !choices.isOn('quiet'),
            pick: () => choices.set('quiet', !choices.isOn('quiet'))
          }
        ]
      },
      window.BrightdeskDocumentShelf && {
        page: 'save',
        title: 'Recent',
        items: [
          {
            caption: 'Recent documents shown',
            options: RECENT.map(number => [number, number]),
            value: () => String(recentShown(readRecent(window))),
            set(number) {
              try {
                window.localStorage.setItem(RECENT_KEY, number);
              } catch {
                // Every recent document stays in the list.
              }
            }
          }
        ]
      }
    ].filter(Boolean);
  }

  return Object.freeze({
    CHOICES,
    KEY,
    readOff,
    create,
    addStyles,
    sections,
    recentShown,
    recent: window => recentShown(readRecent(window)),
    hideTips,
    playSounds
  });
});
