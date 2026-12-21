// What to photograph for the New page of Brightdesk Notes.
'use strict';

// Gives the usual name when one is asked for, like a person would.
const answer = "await new Promise(done => setTimeout(done, 400)); document.querySelector('dialog[open] form')?.requestSubmit(); await new Promise(done => setTimeout(done, 500));";

module.exports = {
  items: require('../src/notes-ready-pages').items,
  starts: [
    { id: 'new-section', shot: { x: 0, y: 172, width: 1005, height: 871 }, steps: `(async () => { ${answer} return 1; })()` },
    { id: 'new-notebook', shot: { x: 0, y: 172, width: 1005, height: 871 }, steps: `(async () => { ${answer} return 1; })()` }
  ],
  themes: ['light', 'dark'],
  theme: () => "localStorage.setItem('brightdesk-window-theme', 'system'); 1",
  width: 1440,
  height: 1100,
  size: 900,
  prepare: 'document.activeElement.blur(); getSelection().removeAllRanges(); 1',
  shots: number => (number > 1 ? null : { x: 421, y: 206, width: 900, height: 780 })
};
