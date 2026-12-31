'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8');

const frame = read('frame/frame-window.css');
const styles = read('notes-window.css');

// The part between the braces of the last rule with this selector.
const rule = (sheet, selector) => {
  const start = `\n${sheet}`.lastIndexOf(`\n${selector} {`);
  assert.ok(start >= 0, `no rule for ${selector}`);
  return sheet.slice(sheet.indexOf('{', start) + 1, sheet.indexOf('}', start));
};
const colours = body => Object.fromEntries([...body.matchAll(/(--bd-[a-z0-9]+):\s*(#[0-9a-f]{3,6})/gi)].map(([, name, value]) => [name, value]));
const light = colours(rule(frame, 'html.bd-window'));
const dark = { ...light, ...colours(rule(frame, 'html.bd-window.bd-dark')) };

const parts = hex => {
  const full = hex.length === 4 ? [...hex.slice(1)].map(x => x + x).join('') : hex.slice(1);
  return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16));
};
const luminance = colour => {
  const [r, g, b] = colour.map(x => x / 255).map(x => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const readable = (text, behind, what) => {
  const [high, low] = [luminance(text), luminance(behind)].sort((a, b) => b - a);
  const contrast = (high + 0.05) / (low + 0.05);
  assert.ok(contrast >= 4.5, `${what} has a contrast of only ${contrast.toFixed(2)}`);
};

test('the hint in an empty box can be read in light and dark mode', () => {
  const body = rule(styles, 'html.bd-notes :is(input, textarea)::placeholder');
  const text = /(?:^|[;\s])color:\s*var\((--bd-[a-z0-9]+)\)/.exec(body)?.[1];
  assert.ok(text, 'the hint does not follow the window');
  assert.match(body, /opacity:\s*1/);
  for (const [mode, set] of [['light', light], ['dark', dark]]) readable(parts(set[text]), parts(set['--bd-field']), `the hint in ${mode} mode`);
});

test('the name on a section tab can be read for every section colour, in light and dark mode', () => {
  const tabs = read('notes-section-tabs.js');
  const service = read('notes-service.js');
  const older = service.slice(service.indexOf('const SECTION_COLOURS'), service.indexOf(']', service.indexOf('const SECTION_COLOURS')));
  const sections = [...new Set(`${tabs.slice(0, tabs.indexOf('const STYLES'))}${older}`.match(/#[0-9a-f]{6}/gi).map(x => x.toLowerCase()))];
  assert.ok(sections.length >= 14, `only ${sections.length} section colours found`);
  const tab = 'html.bd-notes .notes-top-tab';
  for (const [mode, set] of [['light', light], ['dark', dark]]) {
    const value = colour => parts(colour.startsWith('var(') ? set[colour.slice(4, -1)] : colour);
    for (const state of ['', ':hover', '[aria-current="page"]']) {
      const body = rule(tabs, `${tab}${state}`);
      const [, share, base] = /background:\s*color-mix\(in srgb, var\(--section\) (\d+)%, (var\(--bd-[a-z0-9]+\)|#[0-9a-f]{3,6})\)/i.exec(body);
      const ink = /(?:^|[;\s])color:\s*(var\(--bd-[a-z0-9]+\)|#[0-9a-f]{3,6})/i.exec(body) || /(?:^|[;\s])color:\s*(var\(--bd-[a-z0-9]+\))/.exec(rule(tabs, tab));
      for (const section of sections) {
        const behind = parts(section).map((x, i) => (x * share + value(base)[i] * (100 - share)) / 100);
        readable(value(ink[1]), behind, `a ${section} tab${state} in ${mode} mode`);
      }
    }
  }
});

test('the number in the recycle bin can be read in light and dark mode', () => {
  const body = rule(styles, 'html.bd-notes .notes-recycle-count');
  const variable = property => new RegExp(`(?:^|[;\\s])${property}:\\s*var\\((--bd-[a-z0-9]+)\\)`).exec(body)?.[1];
  assert.ok(variable('color') && variable('background'), 'the number does not follow the window');
  for (const [mode, set] of [['light', light], ['dark', dark]]) readable(parts(set[variable('color')]), parts(set[variable('background')]), `the number in ${mode} mode`);
});

test('the hint on an empty page can be read on every page colour, in light and dark mode', () => {
  const page = 'html.bd-notes .notes-window .notes-rich-editor';
  const plain = /(?:^|[;\s])color:\s*var\((--bd-[a-z0-9]+)\)/.exec(rule(styles, `${page}.is-plain:empty::before`))?.[1];
  assert.ok(plain, 'the hint on a plain page does not follow the window');
  for (const [mode, set] of [['light', light], ['dark', dark]]) {
    for (const behind of ['--bd-field', '--bd-panel', '--bd-ribbon'].filter(x => set[x])) readable(parts(set[plain]), parts(set[behind]), `the hint on a plain page in ${mode} mode`);
  }
  // A coloured page keeps its light paper in dark mode, so its hint stays dark.
  const ink = /(?:^|[;\s])color:\s*(#[0-9a-f]{6})/i.exec(rule(styles, `${page}:empty::before`))?.[1];
  assert.ok(ink, 'the hint on a coloured page has no colour of its own');
  const html = read('index.html');
  const start = html.indexOf('id="notes-page-background"');
  const papers = [...html.slice(start, html.indexOf('</select>', start)).matchAll(/value="(#[0-9a-f]{6})"/gi)].map(([, colour]) => colour);
  assert.ok(papers.length >= 3, `only ${papers.length} page colours found`);
  for (const paper of papers) readable(parts(ink), parts(paper), `the hint on ${paper} paper`);
});
