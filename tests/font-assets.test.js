'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root,p));
const text = p => read(p).toString('utf8');
test('loads Inter variable faces locally without a network font service',()=>{
 const html=text('src/index.html'),css=text('src/fonts.css');
 assert.match(html,/href="fonts\.css"/); assert.match(css,/font-family:\s*"Inter"/);
 assert.match(css,/font-weight:\s*100\s+900/); assert.match(css,/font-style:\s*normal/);
 assert.match(css,/font-style:\s*italic/); assert.match(css, /font-optical-sizing:\s*auto/);
 assert.match(css, /--brightdesk-font-family:\s*"Inter",\s*system-ui,\s*sans-serif/);
 assert.match(css, /body\s*\{[^}]*font-family:\s*var\(--brightdesk-font-family\)/s);
 assert.match(css, /button,\s*input,\s*select,\s*textarea\s*\{[^}]*font-family:\s*inherit/s);
 assert.match(css,/url\("\.\/assets\/fonts\/inter\/Inter\[opsz,wght\]\.ttf"\)/);
 assert.match(css,/url\("\.\/assets\/fonts\/inter\/Inter-Italic\[opsz,wght\]\.ttf"\)/);
 assert.doesNotMatch(css,/https?:\/\//);
});
test('includes valid Inter font binaries and the complete OFL licence',()=>{
 for(const p of ['src/assets/fonts/inter/Inter[opsz,wght].ttf','src/assets/fonts/inter/Inter-Italic[opsz,wght].ttf']){
  const b=read(p); assert.deepEqual([...b.subarray(0,4)],[0,1,0,0]); assert.ok(b.byteLength>800000);
 }
 assert.match(text('src/licenses/fonts/inter-OFL.txt'),/^Copyright 2020 The Inter Project Authors/);
 assert.match(text('src/licenses/fonts/inter-OFL.txt'),/SIL OPEN FONT LICENSE Version 1\.1/);
 assert.match(text('src/licenses/fonts/README.md'),/Inter 4\.1/);
});


test('registers Google Fonts and ArtCraft font assets with canonical checksums and licences', () => {
 const canonical = {
  "src/assets/fonts/roboto/Roboto[wdth,wght].ttf": [
    488584,
    "d7598e12c5dbef095ff8272cfc55da0250bd07fbdecbac8a530b9b277872a134"
  ],
  "src/assets/fonts/roboto/Roboto-Italic[wdth,wght].ttf": [
    530944,
    "9725a847af6b460ffca162ae66d20dad48b01876137947180b42d7dcd7887182"
  ],
  "src/assets/fonts/opensans/OpenSans[wdth,wght].ttf": [
    532636,
    "36643644f318a812aab2d2ed3bb98f8cf0872527f835fe9398d95fe6b9adb878"
  ],
  "src/assets/fonts/opensans/OpenSans-Italic[wdth,wght].ttf": [
    583992,
    "fe269381e992f32e135801740998544d6235061e37c93ec067ad2be3edd5b17b"
  ],
  "src/assets/fonts/ibmplexsans/IBMPlexSans[wdth,wght].ttf": [
    537244,
    "3b031aa4216174205bd8471f88a49b91f093169e9e87bd5262242bc5967fe2e3"
  ],
  "src/assets/fonts/ibmplexsans/IBMPlexSans-Italic[wdth,wght].ttf": [
    599624,
    "0b94c5e981993764db32bf9c610ecc60cbd34ad77ec2f10ba03c64ab75124d8e"
  ],
  "src/assets/fonts/playfairdisplay/PlayfairDisplay[wght].ttf": [
    300724,
    "c40f2293766a503bc70cce9e512ef844a4ccb7cbcde792fe2ea31d191917d8d6"
  ],
  "src/assets/fonts/playfairdisplay/PlayfairDisplay-Italic[wght].ttf": [
    278688,
    "a5e26dc5e2e77fb2803a0bf02fd4f81ee136ec8dea863ccdb0c59a263b21378b"
  ],
  "src/assets/fonts/archivo/Archivo-Variable.ttf": [
    658596,
    "0e094a7d3c7c4c25cf1310c4b30014f1dae9332220b1c2c88f4fa996f0b05053"
  ],
  "src/assets/fonts/geist-mono/GeistMono-Variable.ttf": [
    171948,
    "d00e590b8eb3a59acc329b2d044fd143ae935090b7da33199ebee27cc7de8196"
  ],
  "src/assets/fonts/carter-one/CarterOne.ttf": [
    66532,
    "9267b32e571924b5977a3bfb068726603a1eecf2af8dadbc4262e943b53959c8"
  ]
};
 for (const [file, expected] of Object.entries(canonical)) {
  const bytes = read(file);
  assert.deepEqual([...bytes.subarray(0,4)], [0,1,0,0], file + ' must be a TrueType font');
  assert.equal(bytes.byteLength, expected[0], file + ' must have the canonical size');
  assert.equal(createHash('sha256').update(bytes).digest('hex'), expected[1], file + ' must match the canonical Brightdesk-Fonts checksum');
 }
 const licences = ["roboto-OFL.txt","open-sans-OFL.txt","ibm-plex-sans-OFL.txt","playfair-display-OFL.txt","archivo-OFL.txt","geist-mono-OFL.txt","carter-one-OFL.txt"];
 for (const file of licences) {
  const notice = text('src/licenses/fonts/' + file);
  assert.ok(notice.startsWith('Copyright '), file + ' must retain its copyright line');
  assert.ok(notice.includes('SIL OPEN FONT LICENSE Version 1.1'), file + ' must include the complete OFL notice');
 }
 const css = text('src/fonts.css');
 for (const family of ["Roboto","Open Sans","IBM Plex Sans","Playfair Display","Archivo","Geist Mono","Carter One"]) {
  const slug = family.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  assert.ok(css.includes('font-family: "' + family + '"'), family + ' must be available offline');
  assert.ok(css.includes('--brightdesk-font-' + slug), family + ' must have a family variable');
  assert.ok(css.includes('.brightdesk-font--' + slug), family + ' must have a utility class');
 }
 for (const family of ["Aptos","Aptos Display","Aptos Mono","Aptos Narrow","Aptos Serif"]) {
  const slug = family.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  assert.ok(css.includes('--brightdesk-font-' + slug), family + ' must be available as a local-system family reference');
  assert.ok(css.includes('.brightdesk-font--' + slug), family + ' must have a utility class');
  assert.ok(!css.includes('font-family: "' + family + '"'), family + ' must not be bundled as a font face');
 }
 assert.ok(!css.includes('http://') && !css.includes('https://'), 'fonts must never be loaded from a remote service');
});
