const cssString = value => `"${value.replace(/[\\"]/g, '\\$&').replace(/[\n\r\f]/g, ' ')}"`;

// Fonts that documents often name but a computer may not have, and the built-in font drawn in their place.
// The catalogue names an exact-width match for some. These have none, or are not in it. Only the drawing is
// replaced: the document keeps the name it asked for, and nobody's font file is supplied.
const STAND_INS = {
  'Calibri Light': 'Carlito', Georgia: 'Gelasio',
  Aptos: 'Roboto', 'Aptos Display': 'Roboto', 'Aptos Narrow': 'Carlito', 'Aptos Serif': 'Gelasio', 'Aptos Mono': 'Cousine',
  // Other Windows and Office fonts, each drawn with the closest built-in free font in shape and width.
  Verdana: 'Open Sans', Tahoma: 'Noto Sans', 'Segoe UI': 'Open Sans', 'Trebuchet MS': 'PT Sans',
  'Century Gothic': 'Poppins', 'Franklin Gothic Book': 'Libre Franklin', 'Franklin Gothic Medium': 'Libre Franklin',
  'Arial Narrow': 'Archivo Narrow', Impact: 'Anton', 'Comic Sans MS': 'Comic Neue',
  Garamond: 'EB Garamond', 'Book Antiqua': 'Crimson Pro', 'Palatino Linotype': 'Crimson Pro',
  Consolas: 'Cascadia Mono', 'Lucida Console': 'Cousine',
  // East Asian Windows fonts, drawn with the Noto font for the same writing.
  'MS Gothic': 'Noto Sans JP', 'MS PGothic': 'Noto Sans JP', 'Yu Gothic': 'Noto Sans JP', Meiryo: 'Noto Sans JP',
  'Microsoft YaHei': 'Noto Sans SC', SimHei: 'Noto Sans SC', DengXian: 'Noto Sans SC',
  'Microsoft JhengHei': 'Noto Sans TC', 'Malgun Gothic': 'Noto Sans KR', Gulim: 'Noto Sans KR', Dotum: 'Noto Sans KR',
  'Segoe UI Emoji': 'Noto Emoji', 'Segoe UI Symbol': 'Noto Sans Symbols 2'
};

/** The missing families, each as a copy of the built-in family that stands in for it. */
function standIns(families) {
  const ready = new Map(families.filter(family => family.status === 'ready').map(family => [family.family, family]));
  const wanted = { ...STAND_INS };
  for (const { family, alternative } of families) if (alternative) wanted[family] = alternative;
  return Object.entries(wanted)
    .filter(([name, other]) => !ready.has(name) && ready.get(other)?.files.length)
    .map(([name, other]) => ({ ...ready.get(other), family: name, standIn: true }));
}

// The real font still comes first, in case it was installed after the list of fonts was read.
const faceName = (family, { style, weight }) => [family, weight >= 600 && 'Bold', style !== 'normal' && 'Italic'].filter(Boolean).join(' ');

/**
 * One @font-face rule for each file of each font. A browser asks for a file only
 * when text uses it, so an online font costs nothing until then. A copy already
 * installed on the computer is used before anything is loaded.
 */
export function createFontStyles(snapshot, scheme) {
  const rules = [];
  for (const family of [...snapshot.families, ...standIns(snapshot.families)]) {
    const online = family.status === 'download-required';
    if (family.status !== 'ready' && !online) continue;
    for (const [index, { face, format }] of family.files.entries()) {
      const local = family.standIn ? faceName(family.family, face) : online && family.fullNames?.[index];
      const weight = face.axes.find(axis => axis.tag === 'wght');
      const width = face.axes.find(axis => axis.tag === 'wdth');
      const address = `${scheme}://files/${encodeURIComponent(family.id)}/${encodeURIComponent(face.id)}`;
      rules.push(`@font-face{font-family:${cssString(family.family)};font-style:${face.style};` +
        `font-weight:${weight ? `${weight.min} ${weight.max}` : face.weight};` +
        (width ? `font-stretch:${width.min}% ${width.max}%;` : '') +
        `font-display:swap;src:${local ? `local(${cssString(local)}),` : ''}url("${address}") format("${format === 'otf' ? 'opentype' : 'truetype'}");}`);
    }
  }
  return rules.join('\n');
}

const WEIGHTS = [
  [/thin|hairline/, 100], [/(extra|ultra)[ -]?light/, 200], [/(semi|demi)[ -]?light/, 350], [/light/, 300], [/medium/, 500],
  [/(semi|demi)[ -]?bold|demi/, 600], [/(extra|ultra)[ -]?bold/, 800], [/black|heavy/, 900], [/bold/, 700]
];
const PLATFORMS = { win32: 'windows', darwin: 'macos', linux: 'linux' };

/** Turn Chromium's list of installed fonts into the shape Brightdesk-Fonts expects. */
export function systemFontCollection(fonts, platform) {
  const families = new Map();
  for (const { family, fullName, style } of fonts) {
    if (!family || family.startsWith('.')) continue; // macOS keeps private interface fonts behind a dot.
    const words = `${style ?? ''}`.toLowerCase();
    const slope = words.includes('oblique') ? 'oblique' : words.includes('italic') ? 'italic' : 'normal';
    if (!families.has(family)) families.set(family, []);
    families.get(family).push({
      faceName: fullName || family, style: slope, weight: WEIGHTS.find(([pattern]) => pattern.test(words))?.[1] ?? 400,
      italic: slope === 'italic', oblique: slope === 'oblique', axes: []
    });
  }
  return {
    source: 'system', platform: PLATFORMS[platform] ?? platform, provider: 'chromium-local-fonts',
    families: [...families].map(([familyName, faces]) => ({ familyName, faces }))
  };
}
