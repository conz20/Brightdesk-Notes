const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');
const read = name => (fs.existsSync(path.join(root, 'src', name)) ? fs.readFileSync(path.join(root, 'src', name), 'utf8') : '');
const accent = (/accent:\s*['"](#[0-9a-f]{6})['"]/i.exec(read('main.js')) || /--pl-fill:\s*(#[0-9a-f]{6})/i.exec(read('pages-look.css')))?.[1].toUpperCase();

function logos(folder, found = []) {
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const place = path.join(folder, entry.name);
    if (entry.isDirectory()) logos(place, found);
    else if (entry.name.endsWith('.svg') && /<title id="title">Brightdesk \w+( Do)? application icon<\/title>/.test(fs.readFileSync(place, 'utf8')))
      found.push(place);
  }
  return found;
}
const own = [...logos(path.join(root, 'src')), ...(fs.existsSync(path.join(root, 'assets')) ? logos(path.join(root, 'assets')) : [])];

test('the window colour is set in one place', () => {
  assert.match(accent || '', /^#[0-9A-F]{6}$/);
});

test('every copy of the product logo is the same file and is painted in the window colour', () => {
  assert.ok(own.length >= 2, 'the window and the installer each have a logo');
  const pictures = new Set(own.map(place => fs.readFileSync(place, 'utf8')));
  assert.equal(pictures.size, 1, own.join('\n'));
  const [picture] = pictures;
  assert.match(picture, new RegExp(`<linearGradient id="bg"[^]*stop-color="${accent}"[^]*</linearGradient>`));
});

test('white words on the window colour are easy to read', () => {
  const light = [1, 3, 5]
    .map(at => parseInt(accent.slice(at, at + 2), 16) / 255)
    .map(part => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
  const brightness = 0.2126 * light[0] + 0.7152 * light[1] + 0.0722 * light[2];
  assert.ok(1.05 / (brightness + 0.05) >= 4.5);
});
