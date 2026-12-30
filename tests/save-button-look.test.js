"use strict";

// The Save button on the Save as and Export pages belongs to the File area. The Print page has the same button, but
// that page is only made when someone opens it, so the File area must have the button's look itself.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("the File area has the look of its Save button itself", () => {
  const area = fs.readFileSync(
    path.join(__dirname, "..", "src", "frame", "file-area.js"),
    "utf8",
  );
  assert.match(
    area,
    /className: 'bd-print-go'/,
    "the button is still made here",
  );
  const styles = area.slice(
    area.indexOf("const STYLES = `"),
    area.indexOf("function make("),
  );
  const rule = /^\.bd-print-go \{([^}]*)\}/m.exec(styles)?.[1];
  assert.ok(rule, "the button has a rule of its own");
  for (const part of [
    "display: grid",
    "width: 84px",
    "height: 84px",
    "background: var(--fa-field)",
    "border: 1px solid",
  ])
    assert.ok(rule.includes(part), part);
  assert.match(
    styles,
    /^\.bd-print-go:hover/m,
    "and answers when the mouse is over it",
  );
});

test('every button in a pop-up of the page has a look of its own', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  const buttons = (page.match(/<dialog[\s\S]*?<\/dialog>/g) || []).flatMap(dialog => dialog.match(/<button[^>]*>/g) || []);
  assert.ok(buttons.length > 5, 'the pop-ups are still in the page');
  assert.deepEqual(buttons.filter(button => !/class="[^"]+"/.test(button)), []);
});
