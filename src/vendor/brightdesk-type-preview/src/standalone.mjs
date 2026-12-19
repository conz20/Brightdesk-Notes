import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const MODULES = ['src/preview-model.mjs', 'src/library.mjs', 'ui/styles.mjs', 'ui/shared.mjs', 'ui/font-preview.mjs'];

const base64 = value => Buffer.from(value).toString('base64');
/** JSON that is safe inside a script element. */
const inlineJson = value => JSON.stringify(value).replace(/</g, '\\u003c');

/**
 * Build one self-contained HTML file. It opens by double-clicking, needs no
 * server or internet, and can preview the fonts that fit in `maxFontBytes`.
 */
export async function createStandalonePage({ library, systemFonts = null, maxFontBytes = 24_000_000 }) {
  const snapshot = await library.snapshot({ systemFonts });
  const faces = {};
  let room = maxFontBytes;
  const packed = await Promise.all(snapshot.families.filter(family => family.status === 'ready' && family.files.length).map(async family => {
    const files = await Promise.all(family.files.map(async ({ face }) => [`${family.id}/${face.id}`, await library.readFace(family.id, face.id)]));
    return { family, files, bytes: files.reduce((sum, [, data]) => sum + data.length, 0) };
  }));
  // Fonts the person downloaded come first, then the smallest, so the page stays easy to open and send.
  packed.sort((a, b) => (a.family.distribution === 'bundled') - (b.family.distribution === 'bundled') || a.bytes - b.bytes);
  for (const { family, files, bytes } of packed) {
    if (bytes > room) {
      Object.assign(family, { status: 'download-required', downloadBytes: bytes });
      continue;
    }
    room -= bytes;
    for (const [key, data] of files) faces[key] = base64(data);
  }
  // Give each module a bare name, because files opened directly cannot import
  // one another by relative path.
  const imports = {};
  for (const module of MODULES) {
    const source = await fs.readFile(fileURLToPath(new URL(module, ROOT)), 'utf8');
    const linked = source.replace(/(from\s+')(\.{1,2}\/[^']+)(')/g, (_match, before, target, after) =>
      `${before}brightdesk/${new URL(target, new URL(module, 'file:///')).pathname.slice(1)}${after}`);
    imports[`brightdesk/${module}`] = `data:text/javascript;base64,${base64(linked)}`;
  }
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' data:">
<title>Brightdesk Fonts</title>
<script type="importmap">${inlineJson({ imports })}</script>
</head>
<body>
<div id="app"></div>
<script type="application/json" id="library">${inlineJson(snapshot)}</script>
<script type="application/json" id="faces">${inlineJson(faces)}</script>
<script type="module">
import { mountFontPreview } from 'brightdesk/ui/font-preview.mjs';
const read = id => JSON.parse(document.getElementById(id).textContent);
const library = read('library');
const faces = read('faces');
const root = document.getElementById('app');
for (const node of [document.documentElement, document.body, root]) node.style.height = '100%';
document.body.style.margin = '0';
mountFontPreview(root, { bridge: {
  getLibrary: async () => library,
  loadFace: async (id, faceId) => Uint8Array.from(atob(faces[id + '/' + faceId]), letter => letter.charCodeAt(0))
} });
</script>
</body>
</html>
`;
}
