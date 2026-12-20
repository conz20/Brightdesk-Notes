// Read aloud and the Immersive Reader. The voice is one of this computer's own, and the page itself is never changed.
(() => {
  'use strict';

  const rules = window.BrightdeskNotesReader;
  const KEEP = 'brightdesk-notes-reader';
  const SKIP = '.notes-part-view, pre.notes-part, [data-notes-canvas-ui], [data-notes-diagram-render], .notes-diagram-source';
  const BLOCK = 'p, li, h1, h2, h3, h4, h5, h6, td, th, blockquote, pre, div';
  const LOOK_NAMES = {
    page: 'Like the window',
    white: 'White',
    cream: 'Cream',
    blue: 'Pale blue',
    green: 'Pale green',
    dark: 'Dark'
  };
  const say = words => window.BrightdeskFrame.showMessage(words);

  let choices = null;
  let speaker = null;

  function readChoices() {
    if (!choices) {
      let kept = null;
      try {
        kept = JSON.parse(localStorage.getItem(KEEP));
      } catch {
        kept = null;
      }
      choices = rules.soundChoices(kept);
    }
    return choices;
  }

  function choose(name, value) {
    choices = rules.soundChoices({ ...readChoices(), [name]: value });
    try {
      localStorage.setItem(KEEP, JSON.stringify(choices));
    } catch (error) {
      console.warn('The reading choices could not be kept.', error);
    }
  }

  const language = () => state.proofingLanguage || 'en';

  /* ---------- the text on the screen ---------- */
  // Joins the pieces of text in one paragraph, and remembers where each piece is.
  function readText(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const blocks = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (parent.closest(SKIP) || !node.data) continue;
      const home = parent.closest(BLOCK) || root;
      let block = blocks.at(-1);
      if (block?.home !== home) {
        block = { home, text: '', pieces: [] };
        blocks.push(block);
      }
      block.pieces.push({ node, start: block.text.length });
      block.text += node.data;
    }
    return blocks;
  }

  function rangeOf(block, start, end) {
    const spot = at => {
      const piece = block.pieces.findLast(({ start: from }) => from <= at);
      return [piece.node, Math.min(at - piece.start, piece.node.length)];
    };
    const range = document.createRange();
    range.setStart(...spot(start));
    range.setEnd(...spot(end - 1));
    const last = range.endContainer;
    range.setEnd(last, Math.min(range.endOffset + 1, last.length));
    return range;
  }

  const place = (block, node, offset) => {
    const piece = block.pieces.find(item => item.node === node);
    return piece ? piece.start + offset : -1;
  };

  /* ---------- the voice ---------- */
  const mark = (name, range) => {
    if (range) CSS.highlights.set(name, new Highlight(range));
    else CSS.highlights.delete(name);
  };

  const localVoices = () => rules.voicesFor(window.speechSynthesis?.getVoices(), language());

  // Some computers give the list of voices a moment after it is asked for.
  async function findVoices() {
    const speech = window.speechSynthesis;
    if (!speech || localVoices().length) return localVoices();
    await new Promise(resolve => {
      const done = () => {
        clearTimeout(late);
        speech.removeEventListener('voiceschanged', done);
        resolve();
      };
      const late = setTimeout(done, 1500);
      speech.addEventListener('voiceschanged', done);
    });
    return localVoices();
  }

  function createSpeaker({ root, from, only, follow, onState }) {
    const speech = window.speechSynthesis;
    const list = readText(root).flatMap(block => {
      const [low, high] = only ? [only(block, 'start'), only(block, 'end')] : [0, Infinity];
      return rules
        .sentences(block.text, language())
        .filter(part => part.start < high && part.start + part.text.length > low)
        .map(part => ({ block, ...part }));
    });
    let at = Math.max(0, from ? list.findIndex(part => from(part)) : 0);
    let playing = false;
    let turn = 0;

    function show(part, word) {
      const range = rangeOf(part.block, part.start, part.start + part.text.length);
      mark('notes-sentence', range);
      mark('notes-word', word ? rangeOf(part.block, part.start + word[0], part.start + word[1]) : null);
      follow(word ? rangeOf(part.block, part.start + word[0], part.start + word[1]) : range);
    }

    function speak() {
      const part = list[at];
      const mine = ++turn;
      speech.cancel();
      if (!part) {
        stop();
        return;
      }
      const voices = localVoices();
      const voice = voices.find(item => item.voiceURI === readChoices().voice) || voices[0];
      if (!voice) {
        stop();
        return;
      }
      const words = new SpeechSynthesisUtterance(part.text);
      words.voice = voice;
      words.lang = voice.lang;
      words.rate = readChoices().speed;
      show(part, null);
      words.addEventListener('boundary', event => {
        if (mine === turn && event.name !== 'sentence') show(part, rules.wordAt(part.text, event.charIndex, language()));
      });
      words.addEventListener('end', () => {
        if (mine !== turn) return;
        at++;
        speak();
      });
      words.addEventListener('error', event => {
        if (mine !== turn || ['canceled', 'interrupted'].includes(event.error)) return;
        stop();
        say('The voice stopped. Try another voice.');
      });
      speech.speak(words);
    }

    function setPlaying(on) {
      playing = on;
      if (on) speak();
      else {
        turn++;
        speech.cancel();
      }
      onState(playing);
    }

    function stop() {
      turn++;
      playing = false;
      speech.cancel();
      mark('notes-sentence', null);
      mark('notes-word', null);
      speaker = null;
      onState(null);
    }

    return {
      empty: !list.length,
      play: () => setPlaying(true),
      toggle: () => setPlaying(!playing),
      // A new speed or voice starts with the sentence that is being read.
      again: () => playing && speak(),
      step(by) {
        at = Math.max(0, Math.min(list.length - 1, at + by));
        if (playing) speak();
        else show(list[at], null);
      },
      stop
    };
  }

  async function ready() {
    if ((await findVoices()).length) return true;
    say('This computer has no voice yet. Add one in the speech settings of the computer, then try again.');
    return false;
  }

  /* ---------- the buttons for the voice ---------- */
  function voiceButtons(onPlay) {
    const { make, icon } = window.BrightdeskFrame;
    const button = (caption, drawing, action) => {
      const made = make('button', { type: 'button', title: caption }, [icon(drawing, 18)]);
      made.setAttribute('aria-label', caption);
      made.addEventListener('click', action);
      return made;
    };
    const back = button('Previous sentence', 'readBack', () => speaker?.step(-1));
    const play = button('Play', 'play', onPlay);
    const next = button('Next sentence', 'readNext', () => speaker?.step(1));
    const speed = make(
      'select',
      {},
      rules.SPEEDS.map(value =>
        make('option', {
          value: String(value),
          text: `${value}×`,
          selected: value === readChoices().speed
        })
      )
    );
    speed.setAttribute('aria-label', 'Speed');
    speed.addEventListener('change', () => {
      choose('speed', Number(speed.value));
      speaker?.again();
    });
    const voice = make('select', { className: 'notes-voice' });
    voice.setAttribute('aria-label', 'Voice');
    voice.addEventListener('change', () => {
      choose('voice', voice.value);
      speaker?.again();
    });
    const fill = () =>
      voice.replaceChildren(
        ...localVoices().map(item =>
          make('option', {
            value: item.voiceURI,
            text: `${item.name} (${item.lang})`,
            selected: item.voiceURI === readChoices().voice
          })
        )
      );
    fill();
    return {
      parts: [back, play, next, speed, voice],
      fill,
      show(playing) {
        const caption = playing ? 'Pause' : 'Play';
        play.replaceChildren(icon(playing ? 'pause' : 'play', 18));
        play.title = caption;
        play.setAttribute('aria-label', caption);
      }
    };
  }

  /* ---------- Read aloud, on the page ---------- */
  // The page itself scrolls when it is long, and the panel around it when the window is low.
  function followOnPage(range) {
    const editor = $('notes-editor');
    const box = editor.scrollHeight > editor.clientHeight + 1 ? editor : document.querySelector('.notes-editor-panel');
    const { top, bottom } = range.getBoundingClientRect();
    const edge = box.getBoundingClientRect();
    if (top < edge.top + 20 || bottom > edge.bottom - 90) box.scrollBy({ top: top - edge.top - edge.height / 3, behavior: 'smooth' });
  }

  let bar = null;

  function closeBar() {
    speaker?.stop();
    bar?.remove();
    bar = null;
  }

  async function readAloud() {
    if (bar) {
      closeBar();
      return;
    }
    if (window.BrightdeskNotesLock.refuse()) return;
    const { make, icon } = window.BrightdeskFrame;
    const editor = $('notes-editor');
    const selection = window.getSelection();
    const range = selection.rangeCount && editor.contains(selection.anchorNode) ? selection.getRangeAt(0).cloneRange() : null;
    if (!(await ready()) || bar) return;

    const options = {
      root: editor,
      follow: followOnPage
    };
    if (range && !range.collapsed) {
      options.only = (block, side) => {
        const whole = document.createRange();
        whole.setStart(block.pieces[0].node, 0);
        whole.setEnd(block.pieces.at(-1).node, block.pieces.at(-1).node.length);
        if (!range.intersectsNode(block.home) || whole.compareBoundaryPoints(Range.START_TO_END, range) <= 0) return side === 'start' ? Infinity : -1;
        const at = side === 'start' ? place(block, range.startContainer, range.startOffset) : place(block, range.endContainer, range.endOffset);
        if (at >= 0) return at;
        return side === 'start' ? 0 : range.comparePoint(whole.startContainer, 0) === 1 ? -1 : Infinity;
      };
    } else if (range) {
      options.from = part => {
        const at = place(part.block, range.startContainer, range.startOffset);
        return at >= 0 && part.start + part.text.length > at;
      };
    }
    const buttons = voiceButtons(() => (speaker ? speaker.toggle() : begin()));
    const begin = () => {
      const made = createSpeaker({
        ...options,
        onState: playing => {
          if (playing === null) closeBar();
          else buttons.show(playing);
        }
      });
      if (made.empty) {
        closeBar();
        say('There are no words here to read.');
        return;
      }
      speaker = made;
      made.play();
    };
    const close = make('button', { type: 'button', title: 'Stop reading' }, [icon('close', 17)]);
    close.setAttribute('aria-label', 'Stop reading');
    close.addEventListener('click', closeBar);
    bar = make('div', { className: 'notes-speaker' }, [...buttons.parts, close]);
    bar.dataset.page = activeNotesPage().id;
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Read aloud');
    document.body.append(bar);
    begin();
  }

  /* ---------- Immersive Reader ---------- */
  // A copy of the page with its words, lists, tables and pictures, but without colours and fonts.
  function copyPage() {
    const copy = $('notes-editor').cloneNode(true);
    copy.querySelectorAll('.notes-part-tools, [data-notes-canvas-ui], pre.notes-part, .notes-diagram-source, video').forEach(node => node.remove());
    copy.querySelectorAll('*').forEach(node => {
      if (node.closest('svg')) return;
      [...node.attributes].filter(({ name }) => !['src', 'alt', 'colspan', 'rowspan'].includes(name)).forEach(({ name }) => node.removeAttribute(name));
    });
    const paper = window.BrightdeskFrame.make('article', {}, [window.BrightdeskFrame.make('h1', { text: $('notes-page-title').value })]);
    paper.append(...copy.childNodes);
    return paper;
  }

  // The dots between syllables are drawn, not typed, so the words stay whole for the voice and for copying.
  function addSyllables(paper) {
    for (const block of readText(paper)) {
      for (const { node } of block.pieces) {
        const cuts = rules.words(node.data, 'en').flatMap(([start, end]) => {
          let at = start;
          return rules
            .syllables(node.data.slice(start, end))
            .slice(0, -1)
            .map(part => (at += part.length));
        });
        cuts.reverse().forEach(at => node.splitText(at).before(window.BrightdeskFrame.make('i', { className: 'notes-dot' })));
      }
    }
  }

  async function openReader() {
    if (window.BrightdeskNotesLock.refuse()) return;
    closeBar();
    const { make, icon } = window.BrightdeskFrame;
    const box = make('dialog', { className: 'notes-reader' });
    box.setAttribute('aria-label', 'Immersive Reader');
    const stage = make('div', { className: 'notes-reader-stage', tabIndex: 0 });
    const shades = [make('i', { className: 'notes-shade' }), make('i', { className: 'notes-shade' })];
    let paper = null;

    function look() {
      const { look: colour, wide, size, lines } = readChoices();
      box.dataset.look = colour;
      box.classList.toggle('is-wide', wide);
      stage.style.fontSize = `${size}px`;
      const height = size * (wide ? 2.2 : 1.7) * lines;
      box.classList.toggle('has-focus-line', lines > 0);
      box.style.setProperty('--open', `${height}px`);
    }
    function draw() {
      speaker?.stop();
      paper = copyPage();
      if (readChoices().syllables) addSyllables(paper);
      stage.replaceChildren(paper);
      look();
    }

    const follow = range => {
      const { top, height } = range.getBoundingClientRect();
      const edge = stage.getBoundingClientRect();
      const middle = edge.top + edge.height / 2;
      const far = top + height / 2 - middle;
      if (readChoices().lines ? Math.abs(far) > 8 : Math.abs(far) > edge.height / 3) stage.scrollBy({ top: far, behavior: 'smooth' });
    };
    const buttons = voiceButtons(async () => {
      if (speaker) {
        speaker.toggle();
        return;
      }
      if (!(await ready()) || !box.open) {
        note.hidden = false;
        return;
      }
      buttons.fill();
      const made = createSpeaker({
        root: paper,
        follow,
        onState: playing => buttons.show(playing === true)
      });
      if (made.empty) return;
      speaker = made;
      made.play();
    });
    const note = make('span', {
      className: 'notes-reader-note',
      text: 'This computer has no voice yet. Add one in its speech settings.',
      hidden: true
    });

    const setting = (caption, field) => make('label', {}, [make('span', { text: caption }), field]);
    const list = (name, caption, options, after = look) => {
      const field = make(
        'select',
        {},
        options.map(([value, text]) =>
          make('option', {
            value: String(value),
            text,
            selected: value === readChoices()[name]
          })
        )
      );
      field.addEventListener('change', () => {
        choose(name, options[field.selectedIndex][0]);
        after();
      });
      return setting(caption, field);
    };
    const size = make('input', {
      type: 'range',
      min: 14,
      max: 72,
      step: 2,
      value: readChoices().size
    });
    size.addEventListener('input', () => {
      choose('size', Number(size.value));
      look();
    });
    const tick = (name, caption, after) => {
      const field = make('input', {
        type: 'checkbox',
        checked: readChoices()[name]
      });
      field.addEventListener('change', () => {
        choose(name, field.checked);
        after();
      });
      return make('label', { className: 'is-tick' }, [field, make('span', { text: caption })]);
    };
    const close = make('button', { type: 'button', className: 'notes-reader-close' }, [icon('close', 17), 'Close']);
    close.addEventListener('click', () => box.close());
    box.append(
      make('header', {}, [
        close,
        setting('Text size', size),
        tick('wide', 'Wide spacing', look),
        tick('syllables', 'Syllables', draw),
        list(
          'look',
          'Colours',
          rules.LOOKS.map(name => [name, LOOK_NAMES[name]])
        ),
        list(
          'lines',
          'Line focus',
          rules.LINES.map(count => [count, count === 0 ? 'Off' : count === 1 ? 'One line' : `${count} lines`])
        )
      ]),
      stage,
      ...shades,
      make('footer', {}, [...buttons.parts, note])
    );
    box.addEventListener('close', () => {
      speaker?.stop();
      box.remove();
    });
    document.body.append(box);
    draw();
    box.showModal();
    stage.focus();
    await findVoices();
    buttons.fill();
  }

  // Reading stops when another page is opened or the page is changed.
  function check() {
    if (bar && bar.dataset.page !== activeNotesPage()?.id) closeBar();
  }

  function start() {
    $('notes-editor').addEventListener('input', () => bar && closeBar());
    window.addEventListener('pagehide', () => window.speechSynthesis?.cancel());
  }

  window.BrightdeskNotesReaderWindow = Object.freeze({
    start,
    check,
    readAloud,
    openReader
  });
})();
