// A ruler on the drawing area. A pen that starts beside it follows its edge, so the line is straight at any angle.
(() => {
  'use strict';

  const THICK = 44;
  const LONGEST = 480;
  const TURN = 15;
  const $ = id => document.getElementById(id);
  const rules = () => window.BrightdeskNotesPageTools;
  let ruler = null;
  let stage = null;
  let side = 0;

  const isOpen = () => Boolean(ruler);

  function keepInside(canvas) {
    ruler.length = Math.min(LONGEST, Math.round(canvas.clientWidth * 0.7));
    ruler.x = Math.max(0, Math.min(canvas.clientWidth, ruler.x));
    ruler.y = Math.max(0, Math.min(canvas.clientHeight, ruler.y));
  }

  // Lays the ruler over the drawing area. It is called each time the drawing area is drawn.
  function place() {
    const canvas = $('notes-ink-canvas');
    if (!stage) return;
    stage.hidden = canvas.hidden;
    if (canvas.hidden || !canvas.clientWidth) return;
    keepInside(canvas);
    Object.assign(stage.style, {
      left: `${canvas.offsetLeft + canvas.clientLeft}px`,
      top: `${canvas.offsetTop + canvas.clientTop}px`,
      width: `${canvas.clientWidth}px`,
      height: `${canvas.clientHeight}px`
    });
    const bar = stage.firstChild;
    Object.assign(bar.style, {
      left: `${ruler.x - ruler.length / 2}px`,
      top: `${ruler.y - THICK / 2}px`,
      width: `${ruler.length}px`,
      height: `${THICK}px`,
      transform: `rotate(${ruler.angle}deg)`
    });
    bar.querySelector('output').textContent = `${ruler.angle}°`;
  }

  function turn(degrees) {
    // The same line comes back after half a turn.
    ruler.angle = (((ruler.angle + degrees) % 180) + 180) % 180;
    place();
  }

  function build(canvas) {
    const { make } = window.BrightdeskFrame;
    const turner = make('button', { type: 'button', text: 'Rotate' });
    const bar = make('div', { className: 'notes-ruler', tabIndex: 0 }, [make('output'), turner]);
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Ruler');
    turner.addEventListener('pointerdown', event => event.stopPropagation());
    turner.addEventListener('click', () => turn(TURN));
    let from = null;
    bar.addEventListener('pointerdown', event => {
      from = { x: event.clientX - ruler.x, y: event.clientY - ruler.y };
      bar.setPointerCapture(event.pointerId);
    });
    bar.addEventListener('pointermove', event => {
      if (!from) return;
      ruler.x = event.clientX - from.x;
      ruler.y = event.clientY - from.y;
      place();
    });
    for (const end of ['pointerup', 'pointercancel']) bar.addEventListener(end, () => (from = null));
    bar.addEventListener(
      'wheel',
      event => {
        event.preventDefault();
        turn(event.deltaY > 0 ? 1 : -1);
      },
      { passive: false }
    );
    // The arrows move the ruler, and with Shift the left and right ones turn it.
    bar.addEventListener('keydown', event => {
      const [x, y] =
        {
          ArrowLeft: [-1, 0],
          ArrowRight: [1, 0],
          ArrowUp: [0, -1],
          ArrowDown: [0, 1]
        }[event.key] || [];
      if (x === undefined) return;
      event.preventDefault();
      if (event.shiftKey) return turn(x || y);
      ruler.x += x * 5;
      ruler.y += y * 5;
      place();
    });
    stage = make('div', { className: 'notes-ruler-stage' }, [bar]);
    canvas.after(stage);
  }

  function toggle() {
    const canvas = $('notes-ink-canvas');
    if (ruler) {
      stage.remove();
      stage = null;
      ruler = null;
    } else {
      // The ruler belongs to drawing, so it opens the drawing area too.
      if (!state.notesInkOpen) selectNotesInkTool('pen');
      if (!state.notesInkOpen) return;
      ruler = {
        x: canvas.clientWidth / 2,
        y: canvas.clientHeight / 2,
        angle: 0,
        length: LONGEST,
        thick: THICK
      };
      build(canvas);
      place();
    }
    renderToolbar();
  }

  // Where a stroke goes: along the edge when it began there, otherwise exactly where the pen is.
  // Null means that the edge has left the drawing area, so there is nothing to draw.
  function follow(point, canvas, width) {
    if (!ruler || !side) return point;
    const box = canvas.getBoundingClientRect();
    const spot = rules().alongRuler([point[0] * box.width, point[1] * box.height], ruler, side, width / 2);
    const next = [spot[0] / box.width, spot[1] / box.height];
    return next.every(value => value >= 0 && value <= 1) ? next : null;
  }

  function begin(point, canvas, width) {
    const box = canvas.getBoundingClientRect();
    side = ruler ? rules().rulerSide([point[0] * box.width, point[1] * box.height], ruler) : 0;
    const first = follow(point, canvas, width);
    if (!first) side = 0;
    return first || point;
  }

  window.BrightdeskNotesRuler = Object.freeze({
    isOpen,
    toggle,
    place,
    begin,
    follow
  });
})();
