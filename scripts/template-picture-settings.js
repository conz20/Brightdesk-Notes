// What to photograph for the New page of Brightdesk Notes.
'use strict';

module.exports = {
  items: require('../src/notes-ready-pages').items,
  themes: ['light', 'dark'],
  theme: () => "localStorage.setItem('brightdesk-window-theme', 'system'); 1",
  width: 1440,
  height: 1100,
  size: 900,
  prepare: 'document.activeElement.blur(); getSelection().removeAllRanges(); 1',
  shots: number => (number > 1 ? null : { x: 421, y: 206, width: 900, height: 780 })
};
