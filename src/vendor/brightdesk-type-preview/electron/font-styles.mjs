const cssString = value => `"${value.replace(/[\\"]/g, '\\$&').replace(/[\n\r\f]/g, ' ')}"`;

/**
 * One @font-face rule for each file of each font. A browser asks for a file only
 * when text uses it, so an online font costs nothing until then. A copy already
 * installed on the computer is used before anything is loaded.
 */
export function createFontStyles(snapshot, scheme) {
  const rules = [];
  for (const family of snapshot.families) {
    const online = family.status === 'download-required';
    if (family.status !== 'ready' && !online) continue;
    for (const [index, { face, format }] of family.files.entries()) {
      const fullName = family.fullNames?.[index];
      const weight = face.axes.find(axis => axis.tag === 'wght');
      const width = face.axes.find(axis => axis.tag === 'wdth');
      const address = `${scheme}://files/${encodeURIComponent(family.id)}/${encodeURIComponent(face.id)}`;
      rules.push(`@font-face{font-family:${cssString(family.family)};font-style:${face.style};` +
        `font-weight:${weight ? `${weight.min} ${weight.max}` : face.weight};` +
        (width ? `font-stretch:${width.min}% ${width.max}%;` : '') +
        `font-display:swap;src:${online && fullName ? `local(${cssString(fullName)}),` : ''}url("${address}") format("${format === 'otf' ? 'opentype' : 'truetype'}");}`);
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
