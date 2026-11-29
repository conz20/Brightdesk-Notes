'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'styles.css'), 'utf8');

test('desktop navigation uses a 192 px rail and keeps labels and captions visible', () => {
  const railStart = css.lastIndexOf('.sidebar{');
  const captionStart = css.lastIndexOf('.nav small{');
  assert.ok(railStart >= 0, 'desktop sidebar override must exist');
  assert.ok(captionStart > railStart, 'caption visibility rule must follow the rail override');
  const rail = css.slice(railStart, css.indexOf('}', railStart) + 1);
  const captions = css.slice(captionStart, css.indexOf('}', captionStart) + 1);
  assert.match(rail, /width:192px/);
  assert.match(rail, /min-width:192px/);
  assert.match(captions, /display:block/);
  assert.match(captions, /white-space:normal/);
  assert.match(captions, /overflow-wrap:anywhere/);
});

test('embedded product navigation sidebars use the same 192 px desktop width', () => {
  for (const name of ['todo', 'lists', 'forms', 'planner', 'database', 'workspace']) {
    assert.ok(css.includes(`.${name}-app{grid-template-columns:192px minmax(0,1fr)}`), `${name} content grid must match its 192 px sidebar`);
    assert.ok(css.includes(`.${name}-sidebar{width:192px;min-width:192px}`), `${name} sidebar must be 192 px`);
  }
  assert.ok(css.includes('.todo-sidebar h2{display:block'), 'To Do navigation heading must remain visible');
});
