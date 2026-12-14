'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const sourcePath = path.join(root, 'src', 'vendor', 'brightdesk-design-system', 'font-picker.js');
const outputPath = path.join(root, 'src', 'vendor', 'brightdesk-design-system', 'font-picker.browser.js');
const expectedExports = ['normalizeFontFamilies', 'escapeFontFamily', 'createFontPicker'];

function buildBrowserSource(source) {
  if (typeof source !== 'string' || source.length === 0) throw new TypeError('The pinned shared font-picker source is empty.');
  const sourceLines = source.split('\n');
  const exports = sourceLines.filter(line => line.startsWith('export function ')).map(line => line.slice('export function '.length).split('(')[0]);
  if (JSON.stringify(exports) !== JSON.stringify(expectedExports)) throw new Error('The shared picker export list changed. Review the source before rebuilding.');
  const body = sourceLines.map(line => line.startsWith('export function ') ? line.slice('export '.length) : line).join('\n').replace(/\n$/, '');
  if (body.split('\n').some(line => line.startsWith('import ') || line.startsWith('export '))) throw new Error('The browser picker must not contain ESM imports or exports.');
  return [
    '(function attachBrightdeskFontPicker(root) {',
    "  'use strict';",
    '',
    body,
    '  root.BrightdeskFontPicker = Object.freeze({',
    '    normalizeFontFamilies,',
    '    escapeFontFamily,',
    '    createFontPicker',
    '  });',
    '})(typeof window === \'object\' ? window : globalThis);',
    ''
  ].join('\n');
}

const generated = buildBrowserSource(fs.readFileSync(sourcePath, 'utf8'));
if (process.argv.includes('--check')) {
  const current = fs.readFileSync(outputPath, 'utf8');
  if (current !== generated) {
    process.stderr.write('The committed font-picker browser build is stale. Run npm run build:font-picker-browser.\n');
    process.exitCode = 1;
  }
} else {
  fs.writeFileSync(outputPath, generated, 'utf8');
}
