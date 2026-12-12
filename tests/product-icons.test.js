'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { PRODUCT_ICON_PATHS, getProductIconPath } = require('../src/app-icons.js');

const PRODUCT_IDS = ['pages', 'sheets', 'slides', 'notes', 'database', 'forms', 'lists', 'planner', 'todo', 'loop'];

test('maps exactly the ten Brightdesk products to local SVG assets', () => {
  assert.deepEqual(Object.keys(PRODUCT_ICON_PATHS), PRODUCT_IDS);
  for (const id of PRODUCT_IDS) {
    const relativePath = getProductIconPath(id);
    assert.ok(relativePath.startsWith('assets/product-icons/'), `Unexpected icon path for ${id}`);
    assert.ok(relativePath.endsWith('.svg'), `Icon path must be SVG for ${id}`);
    const filePath = path.join(__dirname, '..', 'src', relativePath);
    assert.ok(fs.existsSync(filePath), `Missing packaged icon for ${id}`);
    const svg = fs.readFileSync(filePath, 'utf8');
    assert.ok(svg.includes('<svg'), `Invalid SVG for ${id}`);
    const externalAssetReference = ['href="http://', 'href="https://', "href='http://", "href='https://", 'src="http://', 'src="https://', "src='http://", "src='https://"].some(reference => svg.includes(reference));
    assert.equal(externalAssetReference, false, `Icon must not reference remote resources: ${id}`);
  }
});

test('maps internal product IDs to the original Decks and Workspace SVGs', () => {
  assert.equal(getProductIconPath('slides'), 'assets/product-icons/decks.svg');
  assert.equal(getProductIconPath('loop'), 'assets/product-icons/workspace.svg');
});

test('rejects IDs outside the approved ten-product catalogue', () => {
  assert.throws(() => getProductIconPath('brightdesk-ai'), RangeError);
  assert.throws(() => getProductIconPath(''), RangeError);
});

test('App Centre cards and dynamic navigation use local SVGs rather than text glyphs', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
  const managerStart = app.indexOf('function renderAppManager');
  const managerEnd = app.indexOf('function toggleAppInstall', managerStart);
  const navStart = app.indexOf('function syncAppNavigation');
  const navEnd = app.indexOf('async function refreshLanguageData', navStart);
  assert.ok(managerStart >= 0 && managerEnd > managerStart, 'App Centre renderer must exist');
  assert.ok(navStart >= 0 && navEnd > navStart, 'Dynamic product navigation must exist');
  const manager = app.slice(managerStart, managerEnd);
  const nav = app.slice(navStart, navEnd);
  assert.ok(manager.includes("createProductIcon(item.id, 'card')"));
  assert.ok(!manager.includes('item.icon'));
  assert.ok(nav.includes("createProductIcon(item.id, 'navigation')"));
  assert.ok(!nav.includes('icon.textContent = item.icon'));
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  assert.ok(html.indexOf('app-icons.js') < html.indexOf('app.js'), 'icon registry must load before app.js');
  assert.ok(html.includes('assets/product-icons/notes.svg'), 'static Notes navigation must use its product SVG');
  const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.ok(packageJson.build.files.includes('src/**/*'), 'product SVGs must be included in the packaged source tree');
});
