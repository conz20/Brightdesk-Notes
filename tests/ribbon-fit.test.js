"use strict";

// The ribbon gets smaller instead of scrolling sideways when the window is narrow.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  applyUntilFits,
  fitToWidth,
  watch,
} = require("../src/frame/ribbon-fit");

const read = (file) =>
  fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8");

test("steps are applied in order only until the ribbon fits", () => {
  let width = 1000;
  const applied = [];
  const steps = [300, 200, 400, 100].map((saves, index) => () => {
    applied.push(index);
    width -= saves;
  });
  assert.equal(
    applyUntilFits(() => width > 520, steps),
    2,
  );
  assert.deepEqual(applied, [0, 1]);
});

test("nothing changes when the ribbon already fits, and it never loops past its last step", () => {
  let called = false;
  assert.equal(
    applyUntilFits(() => false, [() => (called = true)]),
    0,
  );
  assert.equal(called, false);
  let used = 0;
  assert.equal(
    applyUntilFits(() => true, [() => used++, () => used++]),
    2,
  );
});

test("a missing ribbon is ignored", () => {
  assert.equal(fitToWidth(null), 0);
  assert.doesNotThrow(() => watch(null));
});

test("small buttons lose their words first, then groups fold from the right, never the first one", () => {
  const source = read("frame/ribbon-fit.js");
  const icons = source.search(/classList\.add\(["']bd-ribbon-fit-icons["']\)/);
  const folds = source.search(
    /index >= 1; index -= 1\)\s*steps\.push\(\(\) => fold\(/,
  );
  assert.ok(icons > 0 && folds > icons, "steps in order");
});

test("the window loads the ribbon fit and its styles after the frame", () => {
  const page = read("index.html");
  const frameScript = page.indexOf('src="frame/frame-window.js"');
  const fitScript = page.indexOf('src="frame/ribbon-fit.js"');
  assert.ok(frameScript > 0 && fitScript > frameScript);
  assert.ok(
    page.indexOf('href="frame/ribbon-fit.css"') >
      page.indexOf('href="frame/frame-window.css"'),
  );
});

test("hidden button names stay readable to screen readers, and an opened group floats over the page", () => {
  const style = read("frame/ribbon-fit.css");
  assert.match(
    style,
    /bd-ribbon-fit-icons \.bd-tool-small:has\(svg\) \.bd-caption \{\s*position: absolute;[^}]*clip-path: inset\(50%\)/,
  );
  assert.match(
    style,
    /\.bd-group\.is-folded > \.bd-group-tools \{ display: none; \}/,
  );
  assert.match(
    style,
    /\.bd-group\.is-folded\.is-open > \.bd-group-tools \{\s*position: fixed;/,
  );
  const source = read("frame/ribbon-fit.js");
  assert.match(source, /setAttribute\(["']aria-expanded["'], ["']true["']\)/);
  assert.match(source, /event\.key === ["']Escape["']/);
});

test("after folding, folded groups open again wherever they now fit, so no space is left empty", () => {
  const source = read("frame/ribbon-fit.js");
  assert.match(source, /const used = applyUntilFits\(overflows, stepsFor\(toolbar\)\);\s*refill\(toolbar, overflows\);/);
  assert.match(source, /unfold\(group\);\s*if \(overflows\(\)\) fold\(group\);/);
});

test("a small button without an icon keeps its name when the ribbon is tight", () => {
  const style = read("frame/ribbon-fit.css");
  const hiding = [
    ...style.matchAll(/([^{}]*bd-ribbon-fit-icons[^{}]*\.bd-caption)\s*\{/g),
  ].map(([, selector]) => selector.trim());
  assert.ok(hiding.length > 0, "nothing hides the names");
  for (const selector of hiding)
    assert.match(
      selector,
      /\.bd-tool-small:has\(svg\)/,
      `${selector} also empties buttons that have no icon`,
    );
});
