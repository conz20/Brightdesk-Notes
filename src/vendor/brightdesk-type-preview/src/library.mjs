import { createPreviewModel, resolveFontFace } from './preview-model.mjs';

export const LIBRARY_CONTRACT = 'brightdesk-font-library';
export const LIBRARY_CONTRACT_VERSION = 1;

const STATUSES = new Set(['ready', 'download-required', 'get-from-publisher']);
const WEIGHT_NAMES = new Map([
  [100, 'Thin'], [200, 'Extra Light'], [300, 'Light'], [400, 'Regular'], [500, 'Medium'],
  [600, 'Semi Bold'], [700, 'Bold'], [800, 'Extra Bold'], [900, 'Black']
]);

/** First match wins, so scripts that fonts pair with Latin come first. */
const SAMPLES = [
  ['Latin', 'The quick brown fox jumps over the lazy dog'],
  ['Arabic', 'نص حكيم له سر قاطع وذو شأن عظيم'], ['Hebrew', 'דג סקרן שט בים מאוכזב ולפתע מצא חברה'],
  ['Devanagari', 'सभी मनुष्य जन्म से स्वतंत्र हैं'], ['Bengali', 'সমস্ত মানুষ স্বাধীনভাবে জন্মগ্রহণ করে'], ['Tamil', 'மனிதர் யாவரும் சுதந்திரமாகவே பிறக்கின்றனர்'],
  ['Thai', 'มนุษย์ทั้งหลายเกิดมามีอิสระ'], ['Hangul', '모든 인간은 태어날 때부터 자유롭다'], ['Hiragana', 'すべての人間は生まれながらにして自由である'],
  ['Han', '人人生而自由，在尊严和权利上一律平等'], ['Cyrillic', 'Съешь же ещё этих мягких французских булок'], ['Greek', 'Ξεσκεπάζω την ψυχοφθόρα βδελυγμία'],
  ['Georgian', 'ყველა ადამიანი იბადება თავისუფალი'], ['Armenian', 'Բոլոր մարդիկ ծնվում են ազատ'], ['Canadian Aboriginal', 'ᐃᓄᓕᒫᑦ ᐊᓂᖅᑎᕆᔪᓐᓇᖅᑐᑦ']
];

function fail(message) {
  throw new TypeError(`Type Preview: ${message}`);
}

/** Check the hand-off from Brightdesk-Fonts before the interface uses it. */
export function readFontLibrary(snapshot) {
  if (snapshot?.contract !== LIBRARY_CONTRACT || snapshot.contractVersion !== LIBRARY_CONTRACT_VERSION) {
    fail(`expected ${LIBRARY_CONTRACT} version ${LIBRARY_CONTRACT_VERSION} from Brightdesk-Fonts.`);
  }
  if (!Array.isArray(snapshot.families)) fail('the font library must contain a families array.');
  if (snapshot.languages !== undefined && !Array.isArray(snapshot.languages)) fail('the language list must be an array.');
  const ids = new Set();
  for (const family of snapshot.families) {
    if (typeof family?.id !== 'string' || !family.id || ids.has(family.id)) fail('every font family needs a unique ID.');
    ids.add(family.id);
    if (typeof family.family !== 'string' || !family.family.trim()) fail(`${family.id} has no family name.`);
    if (!STATUSES.has(family.status)) fail(`${family.id} has an unknown status.`);
    if (!Array.isArray(family.files) || !Array.isArray(family.systemFaces)) fail(`${family.id} has invalid face lists.`);
  }
  return snapshot;
}

/** Make search forgiving of capitals, accents, spaces and hyphens. */
function searchKey(value) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f\s\-_]/g, '').toLocaleLowerCase('en');
}

/** True when a font has the letters a language needs. */
export function suitsLanguage(family, language) {
  return language.writingSystems.every(system => family.scripts.includes(system));
}

/** The language a person typed, by its English name or its own name. */
function languageNamed(wanted, languages) {
  const named = test => languages.find(item => [item.name, item.nativeName].some(name => test(searchKey(name))));
  return named(name => name === wanted) ?? (wanted.length > 2 ? named(name => name.startsWith(wanted)) : undefined);
}

/**
 * Find families. `availability` is all, ready, installed or download. Names
 * that start with the query are listed first. Typing the name of a language
 * also finds the fonts that suit it. `language` is a language tag.
 */
export function searchFamilies(families, { query = '', availability = 'all', category = 'all', language = 'all', languages = [] } = {}) {
  const wanted = searchKey(query);
  const typed = wanted && languageNamed(wanted, languages);
  const chosen = languages.find(item => item.tag === language);
  const matches = families.filter(family =>
    (!wanted || searchKey(family.family).includes(wanted) || (typed && suitsLanguage(family, typed))) &&
    (!chosen || suitsLanguage(family, chosen)) &&
    (category === 'all' || family.category === category || family.collections.includes(category)) &&
    (availability === 'all' ||
      (availability === 'ready' && canPreview(family)) ||
      (availability === 'installed' && family.installedOnSystem) ||
      (availability === 'download' && family.status === 'download-required')));
  if (!wanted) return matches;
  const starts = family => {
    const name = searchKey(family.family);
    return name.startsWith(wanted) ? 0 : name.includes(wanted) ? 1 : 2;
  };
  return matches.sort((a, b) => starts(a) - starts(b));
}

export function listCategories(families) {
  return [...new Set(families.map(family => family.category))].sort((a, b) => a.localeCompare(b, 'en'));
}

/** True when the family can be shown right now, without a download. */
export function canPreview(family) {
  return (family.status === 'ready' && family.files.length > 0) || family.systemFaces.length > 0;
}

/**
 * Faces in one shape, whichever source they came from. A Brightdesk file is
 * preferred to a same-named system font because its exact version is known.
 */
function previewFaces(family) {
  if (family.status === 'ready' && family.files.length > 0) {
    return { source: 'brightdesk', faces: family.files.map(file => ({ ...file.face, label: '' })) };
  }
  return {
    source: 'system',
    faces: family.systemFaces.map((face, index) => ({
      id: `system-face-${index}`, style: face.style, weight: face.weight, italic: face.italic, oblique: face.oblique, axes: face.axes, label: face.faceName
    }))
  };
}

function styleLabel(weight, style) {
  const name = WEIGHT_NAMES.get(weight) ?? `Weight ${weight}`;
  if (style === 'normal') return name;
  const slope = style === 'italic' ? 'Italic' : 'Oblique';
  return weight === 400 ? slope : `${name} ${slope}`;
}

/** Every style a person can pick, including the named weights of variable fonts. */
export function listStyles(family) {
  const { faces } = previewFaces(family);
  const styles = faces.flatMap(face => {
    const axis = face.axes.find(item => item.tag === 'wght');
    const weights = axis ? [...WEIGHT_NAMES.keys()].filter(weight => weight >= axis.min && weight <= axis.max) : [face.weight];
    return (weights.length ? weights : [face.weight]).map(weight => ({
      key: `${face.id}@${weight}`, faceId: face.id, style: face.style, weight, label: styleLabel(weight, face.style), detail: face.label
    }));
  });
  const order = { normal: 0, italic: 1, oblique: 2 };
  styles.sort((a, b) => order[a.style] - order[b.style] || a.weight - b.weight || a.faceId.localeCompare(b.faceId));
  // Widths such as Condensed can share a weight; number them when unnamed.
  const seen = new Map();
  for (const item of styles) seen.set(item.label, (seen.get(item.label) ?? 0) + 1);
  const used = new Map();
  return styles.map(item => {
    if (seen.get(item.label) === 1) return item;
    const number = (used.get(item.label) ?? 0) + 1;
    used.set(item.label, number);
    return { ...item, label: item.detail ? `${item.label} (${item.detail})` : `${item.label} ${number}` };
  });
}

/** Adjustable variable-font axes for one face, leaving weight to its own control. */
export function listAxes(family, faceId) {
  return previewFaces(family).faces.find(face => face.id === faceId)?.axes.filter(axis => axis.tag !== 'wght') ?? [];
}

/**
 * Text that the family can actually draw: in the chosen language when there is
 * one, then in a common script, then the name of a language it supports.
 */
export function sampleTextFor(family, { language = 'all', languages = [] } = {}) {
  const chosen = languages.find(item => item.tag === language);
  if (chosen && suitsLanguage(family, chosen)) return chosen.nativeName;
  return SAMPLES.find(([script]) => family.scripts.includes(script))?.[1] ??
    languages.find(item => suitsLanguage(family, item))?.nativeName ?? SAMPLES[0][1];
}

/** The private CSS name a Brightdesk font file is loaded under. */
export const faceCssName = faceId => `Brightdesk ${faceId}`;

/**
 * Build a preview for any family in the library. `faceToLoad` names the font
 * file the renderer must load first, and is null for system fonts.
 */
export function createFamilyPreview({ family, text, sizePx, faceId, style = 'normal', weight = 400, axes = {} } = {}) {
  if (!family || !canPreview(family)) fail('this font has to be downloaded or installed before it can be previewed.');
  const { source, faces } = previewFaces(family);
  const chosen = faceId === undefined ? faces : faces.filter(face => face.id === faceId);
  if (chosen.length === 0) fail('that font style is not available.');
  // Give system faces the same validated file shape so one resolver serves both.
  const font = {
    id: family.id,
    family: family.family,
    files: chosen.map(({ label, ...face }) => family.files.find(file => source === 'brightdesk' && file.face.id === face.id) ?? {
      path: `assets/fonts/system/${face.id}.ttf`, format: 'ttf', sha256: '0'.repeat(64), face
    })
  };
  const wantedStyle = faceId === undefined ? style : chosen[0].style;
  const declared = new Set(resolveFontFace(font, { style: wantedStyle, weight }).face.axes.map(axis => axis.tag));
  const usableAxes = Object.fromEntries(Object.entries(axes).filter(([tag]) => tag !== 'wght' && declared.has(tag)));
  const model = createPreviewModel({ font, text, sizePx, style: wantedStyle, weight, axes: usableAxes });
  const { file, ...identity } = model.font;
  return {
    apiVersion: 1,
    source,
    font: identity,
    faceToLoad: source === 'brightdesk' ? model.font.faceId : null,
    specimen: model.specimen,
    css: source === 'brightdesk' ? { ...model.css, fontFamily: `"${faceCssName(model.font.faceId)}", sans-serif` } : model.css,
    axes: model.axes,
    warnings: model.warnings
  };
}
