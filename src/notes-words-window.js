// Finds the words inside pictures, so search can find them, and turns handwriting into typed text and equations.
// The reading happens in the desktop process on this computer.
(() => {
  'use strict';

  const LONGEST_SIDE = 2400;
  const MOST_LETTERS = 20_000;
  const unreadable = new Set();
  let running = null;

  const isPicture = file => /\.(?:png|jpe?g|gif|webp)$/i.test(String(file?.fileName || ''));
  const say = words => window.BrightdeskFrame.showMessage(words);

  function pixels(canvas) {
    const { width, height } = canvas;
    return {
      data: new Uint8Array(canvas.getContext('2d').getImageData(0, 0, width, height).data.buffer),
      width,
      height
    };
  }

  async function drawPicture(file) {
    const { mimeType, dataBase64 } = await window.brightdesk.previewNoteAttachment(file);
    const picture = new Image();
    picture.src = `data:${mimeType};base64,${dataBase64}`;
    await picture.decode();
    const scale = Math.min(1, LONGEST_SIDE / Math.max(picture.naturalWidth, picture.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(picture.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(picture.naturalHeight * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.imageSmoothingQuality = 'high';
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  // The words are kept with the file, so each picture is read only once.
  async function wordsOf(file) {
    if (typeof file.words === 'string') return file.words;
    const words = await window.brightdesk.readPictureWords(pixels(await drawPicture(file)));
    file.words = words.slice(0, MOST_LETTERS);
    return file.words;
  }

  const waitingPictures = () =>
    getNotesWorkspace()
      .notebooks.flatMap(notebook => notebook.sections.flatMap(section => section.pages.flatMap(page => page.attachments || [])))
      .filter(file => isPicture(file) && typeof file.words !== 'string' && !unreadable.has(file.id));

  // Reads every picture that was not read yet, one after another, then shows the search results again.
  function readAll() {
    running ||= (async () => {
      let read = 0;
      for (let file = waitingPictures()[0]; file; file = waitingPictures()[0]) {
        try {
          await wordsOf(file);
          read++;
        } catch (error) {
          unreadable.add(file.id);
          console.warn('The words in a picture could not be read.', error);
        }
      }
      if (read) persist();
      if (read && state.notesSearchQuery) renderNotesSearchResults(state.notesSearchQuery);
    })().finally(() => {
      running = null;
    });
    return running;
  }

  async function copyWords(file) {
    say('Reading the picture…');
    try {
      const words = await wordsOf(file);
      persist();
      if (!words) {
        say('No words were found in this picture.');
        return;
      }
      const area = window.BrightdeskFrame.make('textarea', {
        className: 'notes-copy-words',
        value: words
      });
      document.body.append(area);
      area.select();
      await window.brightdesk.useClipboard('copy');
      area.remove();
      say('The words in the picture are copied');
    } catch (error) {
      console.warn(error);
      say('The words in this picture could not be read.');
    }
  }

  /* ---------- handwriting ---------- */
  // Pen lines only. Highlighting and shapes that Notes made tidy are not writing.
  function writtenStrokes(page) {
    const strokes = page.inkStrokes || [];
    const chosen = state.notesInkSelectionPageId === page.id ? state.notesInkSelectedStrokeIndices : [];
    const isWriting = index => strokes[index] && strokes[index].tool !== 'highlighter' && !strokes[index].recognition;
    return (chosen.length ? chosen : strokes.map((_, index) => index)).filter(isWriting);
  }

  // Draws the lines again as dark ink on white paper, big enough to read, with the shape they had on the screen.
  function drawStrokes(strokes, paper) {
    const points = strokes.flatMap(stroke => stroke.points.map(([x, y]) => [x * paper.width, y * paper.height]));
    const edge = (pick, part) => points.reduce((found, point) => pick(found, point[part]), points[0][part]);
    const left = edge(Math.min, 0);
    const top = edge(Math.min, 1);
    const width = edge(Math.max, 0) - left;
    const height = edge(Math.max, 1) - top;
    const border = 24;
    const scale = Math.min(2, (LONGEST_SIDE - border * 2) / Math.max(width, height, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width * scale) + border * 2;
    canvas.height = Math.ceil(height * scale) + border * 2;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = '#1c1c24';
    context.lineCap = 'round';
    context.lineJoin = 'round';
    strokes.forEach(stroke => {
      context.lineWidth = Math.max(2, Math.min(4, stroke.width) * scale);
      context.beginPath();
      stroke.points.forEach(([x, y], index) => {
        const place = [(x * paper.width - left) * scale + border, (y * paper.height - top) * scale + border];
        if (index) context.lineTo(...place);
        else context.moveTo(...place);
      });
      context.stroke();
    });
    return canvas;
  }

  // The pen lines to read, or null when there is nothing to read.
  function chosenInk() {
    if (window.BrightdeskNotesPage.refuse()) return null;
    const page = activeNotesPage();
    if (!state.notesInkOpen) {
      state.notesInkOpen = true;
      renderNotesInk();
      renderToolbar();
    }
    const indexes = writtenStrokes(page);
    if (!indexes.length) {
      say('Write something with the pen first.');
      return null;
    }
    return { page, strokes: indexes.map(index => page.inkStrokes[index]), paper: $('notes-ink-canvas').getBoundingClientRect() };
  }

  async function readInk(page, read) {
    say('Reading your handwriting…');
    let text;
    try {
      text = await read();
    } catch (error) {
      console.warn(error);
      say('The handwriting could not be read.');
      return '';
    }
    if (activeNotesPage()?.id !== page.id) return '';
    if (!text) say('No words were found in this handwriting. The drawing stays as it is.');
    return text;
  }

  function removeInk(page, strokes) {
    const used = new Set(strokes);
    page.inkStrokes = page.inkStrokes.filter(stroke => !used.has(stroke));
    state.notesInkSelectedStrokeIndices = [];
    state.notesInkSelectionPageId = null;
    renderNotesInk();
  }

  async function inkToText() {
    const ink = chosenInk();
    if (!ink) return;
    const text = await readInk(ink.page, () => window.brightdesk.readPictureWords(pixels(drawStrokes(ink.strokes, ink.paper))));
    if (!text) return;
    removeInk(ink.page, ink.strokes);
    window.BrightdeskProductWindow.addLine(text);
    say('Your handwriting is now text. Undo brings the drawing back');
  }

  // The equation opens in the equation editor first. The drawing goes only when the equation is put on the page.
  async function inkToEquation() {
    const ink = chosenInk();
    if (!ink) return;
    const lines = ink.strokes.map(stroke => stroke.points.map(([x, y]) => [x * ink.paper.width, y * ink.paper.height]));
    const equation = await readInk(ink.page, () => window.brightdesk.readInkEquation(lines));
    if (equation) openNotesEquationEditor(equation, () => removeInk(ink.page, ink.strokes));
  }

  function addTools(toolbar) {
    const { group, large } = window.BrightdeskFrame;
    const tools = group(toolbar, 'Convert');
    large(tools, 'inkText', 'Ink to text', () => void inkToText(), {
      hint: 'Turn handwriting into typed text. Select some of it first to turn only that'
    });
    large(tools, 'inkEquation', 'Ink to equation', () => void inkToEquation(), { hint: 'Turn handwriting into an equation' });
  }

  window.BrightdeskNotesWords = Object.freeze({
    isPicture,
    readAll,
    copyWords,
    inkToText,
    inkToEquation,
    addTools,
    start: () => setTimeout(() => void readAll(), 4000)
  });
})();
