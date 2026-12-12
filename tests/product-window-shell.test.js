'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', 'src');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'product-window.css'), 'utf8');

test('standalone Notes launch activates the individual product window shell', () => {
  assert.match(app, /const launchAppId = window\.brightdesk\.launchAppId \|\| null/);
  assert.match(app, /classList\.add\('is-product-window'\)/);
  assert.ok(html.includes('href="product-window.css"'));
  assert.ok(html.includes('<aside class="sidebar" id="sidebar-nav">'));
});

test('product window has an accessible collapse control', () => {
  assert.match(html, /class="sidebar-toggle" id="sidebar-toggle" aria-controls="sidebar-nav"/);
  assert.match(app, /setAttribute\('aria-expanded', String\(!compact\)\)/);
  assert.match(app, /setAttribute\('aria-label', label\)/);
  assert.match(app, /window\.innerWidth <= 1007 \? 'compact' : 'expanded'/);
  assert.match(app, /window\.addEventListener\('resize', syncSidebarDensity\)/);
  assert.match(css, /--bd-product-navigation-expanded-width, 232px/);
  assert.match(css, /--bd-product-navigation-compact-width, 76px/);
});

test('long contextual work areas remain vertically reachable in product windows', () => {
  const panels = ['todo-content', 'lists-main', 'forms-main', 'planner-main', 'database-main', 'workspace-main'];
  const start = css.indexOf('html.is-product-window .todo-content,');
  assert.ok(start >= 0);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  const selectors = css.slice(start, open);
  const declarations = css.slice(open + 1, close);
  for (const panel of panels) assert.ok(selectors.includes(`html.is-product-window .${panel}`), panel);
  assert.ok(declarations.includes('min-height: 0'));
  assert.ok(declarations.includes('overflow-y: auto'));
});

test('compact sidebar preserves Help as an icon-only footer link', () => {
  assert.ok(css.includes('html.is-product-window .sidebar.is-compact .sidebar-bottom {'));
  assert.ok(css.includes('html.is-product-window .sidebar.is-compact .sidebar-bottom > :not(.help-nav) {'));
  assert.ok(css.includes('html.is-product-window .sidebar.is-compact .sidebar-bottom .help-nav {'));
});
