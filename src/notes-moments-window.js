// Notes linked to a moment in a recording. What a person writes while they record gets a small time at its end,
// and clicking that time plays the recording from there.
(() => {
  'use strict';

  const CHOICE = 'brightdesk-notes-link-sound';
  const BLOCKS = 'p, h1, h2, h3, h4, h5, h6, blockquote, li, div';
  // People write a little after they hear something, so the sound starts a little earlier.
  const EARLIER = 3;
  const $ = id => document.getElementById(id);
  const editor = () => $('notes-editor');
  const rules = () => window.BrightdeskNotesPageTools;
  const isWanted = () => localStorage.getItem(CHOICE) !== 'no';
  let current = null;
  let bar = null;

  // The words of a block without the marks that Notes itself puts at its end.
  function plain(block) {
    const copy = block.cloneNode(true);
    for (const link of copy.querySelectorAll('a[href]')) if (/^[↗▶] /.test(link.textContent)) link.remove();
    return copy.textContent.replace(/\s+/g, ' ').trim();
  }
  const blocksIn = root =>
    [...root.querySelectorAll(BLOCKS)].filter(block => !block.querySelector(BLOCKS) && !block.closest('table, pre, [contenteditable="false"]') && plain(block));

  function begin(pageId, secondsNow) {
    current = {
      pageId,
      secondsNow,
      before: new Set(blocksIn(editor()).map(plain)),
      notes: []
    };
  }

  // Remembers when each new paragraph was begun, and keeps its newest words.
  function hear() {
    if (!current || activeNotesPage()?.id !== current.pageId) return;
    const node = document.getSelection()?.anchorNode;
    const near = node instanceof Element ? node : node?.parentElement;
    const block = near && editor().contains(near) && near !== editor() ? near.closest(BLOCKS) : null;
    // The first line of an empty page can stand there without a paragraph around it.
    const words = block && block !== editor() ? plain(block) : node?.nodeType === Node.TEXT_NODE && editor().contains(node) ? node.textContent.trim() : '';
    if (!words) return;
    const holder = block && block !== editor() ? block : node;
    const known = current.notes.find(note => note.holder === holder) || current.notes.find(note => !note.holder.isConnected && words.startsWith(note.words));
    if (known) Object.assign(known, { holder, words });
    else if (!current.before.has(words))
      current.notes.push({
        holder,
        words,
        seconds: Math.max(0, Math.floor(current.secondsNow()) - EARLIER)
      });
  }

  // Puts the times into the kept page. The page need not be the open one, because recording goes on while other pages are read.
  function finish(page, file) {
    const { notes = [] } = current || {};
    current = null;
    if (!isWanted() || !notes.length || !page || page.locked || page.format !== 'html') return false;
    const holder = document.createElement('template');
    holder.innerHTML = page.content;
    for (const node of [...holder.content.childNodes]) {
      if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
      const paragraph = document.createElement('p');
      node.replaceWith(paragraph);
      paragraph.append(node);
    }
    const open = blocksIn(holder.content);
    let count = 0;
    for (const { words, seconds } of notes) {
      const at = open.findIndex(block => plain(block) === words);
      if (at < 0) continue;
      const [block] = open.splice(at, 1);
      const link = document.createElement('a');
      link.href = rules().momentAddress(file.id, seconds);
      link.textContent = `▶ ${rules().clockTime(seconds)}`;
      block.append(' ', link);
      count += 1;
    }
    if (!count) return false;
    const box = document.createElement('div');
    box.append(holder.content);
    page.content = box.innerHTML;
    return true;
  }

  // A recording says how long it is only after it was looked through once. Until then it cannot jump.
  async function untilReady(sound) {
    for (let tries = 0; tries < 200; tries += 1) {
      if (sound.error) throw new Error('This file is not a sound that Notes can play.');
      if (Number.isFinite(sound.duration) && sound.readyState >= 1 && !sound.seeking && sound.currentTime < 1) return;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  }

  function close() {
    bar?.remove();
    bar = null;
  }

  // True when the address was a moment, whether or not its recording is still there.
  function play(address) {
    const moment = rules().readMoment(address);
    if (!moment) return false;
    void (async () => {
      const { make, showMessage } = window.BrightdeskFrame;
      const file = (activeNotesPage()?.attachments || []).find(item => item.id === moment.id);
      if (!file) return showMessage('The recording is no longer on this page');
      try {
        const sound = await window.BrightdeskNotesRecorder.open(file);
        close();
        const shut = make('button', { type: 'button', text: 'Close' });
        shut.addEventListener('click', close);
        bar = make('div', { className: 'notes-moment-bar' }, [sound, shut]);
        bar.dataset.pageId = activeNotesPage().id;
        document.body.append(bar);
        await untilReady(sound);
        sound.currentTime = Math.min(moment.seconds, Math.max(0, sound.duration - 0.1));
        await sound.play();
      } catch (error) {
        // Closing the bar while it starts is not a problem to report.
        if (error.name !== 'AbortError') showMessage(error.message);
      }
    })();
    return true;
  }

  // Called each time the window draws a page: the sound belongs to the page it came from.
  function follow() {
    if (bar && bar.dataset.pageId !== activeNotesPage()?.id) close();
  }

  // Stands on the recording panel, so it can be changed until the recording stops.
  function choice() {
    const { make } = window.BrightdeskFrame;
    const box = make('input', { type: 'checkbox', checked: isWanted() });
    box.addEventListener('change', () => localStorage.setItem(CHOICE, box.checked ? 'yes' : 'no'));
    return make('label', { className: 'notes-recorder-choice', title: 'What you write while recording gets a time you can click to hear that moment' }, [
      box,
      'Link notes to sound'
    ]);
  }

  editor().addEventListener('input', hear);
  window.BrightdeskNotesMoments = Object.freeze({
    begin,
    finish,
    play,
    follow,
    choice
  });
})();
