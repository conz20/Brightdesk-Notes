// Picks the menu, spelling, dictation and typing-font languages from this computer's own settings.
// It only reads what the computer says (its preferred languages and its region). It never uses the
// internet, an address or any online service, and it never sends anything anywhere.
// Once a person chooses one of these settings, that choice is kept and detection never changes it again.
(function attachBrightdeskLanguageDetection(root) {
  'use strict';

  const SETTINGS = Object.freeze(['menu', 'spelling', 'dictation', 'font']);
  const CHOSEN_KEY = 'brightdesk-language-chosen';
  const DETECTED_KEY = 'brightdesk-language-detected';

  // Old codes that some computers still report.
  const OLD_CODES = { iw: 'he', in: 'id', ji: 'yi', tl: 'fil', no: 'nb', mo: 'ro' };
  // Places where Portuguese is written as in Portugal, and Spanish as in Latin America.
  const EUROPEAN_PORTUGUESE = new Set(['PT', 'AO', 'MZ', 'CV', 'GW', 'ST', 'TL', 'MO', 'LU', 'CH']);
  const LATIN_AMERICAN_SPANISH = new Set(['419', 'MX', 'AR', 'BO', 'CL', 'CO', 'CR', 'CU', 'DO', 'EC', 'GT', 'HN', 'NI', 'PA', 'PE', 'PR', 'PY', 'SV', 'US', 'UY', 'VE']);
  const TRADITIONAL_CHINESE = new Set(['TW', 'HK', 'MO']);

  /** A tag in one shape: 'en_GB.UTF-8' becomes 'en-GB', 'zh-hant-tw' becomes 'zh-Hant-TW'. Null when it is not a language. */
  function normaliseTag(value) {
    if (typeof value !== 'string') return null;
    const raw = value.trim().replace(/[.@].*$/, '').replace(/_/g, '-');
    if (!raw || /^(c|posix)$/i.test(raw) || raw.length > 35) return null;
    const parts = raw.split('-');
    if (!/^[a-z]{2,3}$/i.test(parts[0])) return null;
    const base = parts[0].toLowerCase();
    const shaped = [OLD_CODES[base] || base];
    for (const part of parts.slice(1)) {
      if (!/^[a-z0-9]{1,8}$/i.test(part)) return null;
      if (/^[a-z]{4}$/i.test(part)) shaped.push(part[0].toUpperCase() + part.slice(1).toLowerCase());
      else if (/^([a-z]{2}|\d{3})$/i.test(part)) shaped.push(part.toUpperCase());
      else shaped.push(part.toLowerCase());
    }
    return shaped.join('-');
  }

  /** The country or area code of the computer, such as 'GB', or '' when it is not one. */
  function normaliseRegion(value) {
    const text = typeof value === 'string' ? value.trim().toUpperCase() : '';
    return /^([A-Z]{2}|\d{3})$/.test(text) ? text : '';
  }

  function parse(tag) {
    const parts = tag.split('-');
    const out = { language: parts[0], script: '', region: '', rest: [] };
    for (const part of parts.slice(1)) {
      if (!out.script && /^[A-Z][a-z]{3}$/.test(part) && !out.region) out.script = part;
      else if (!out.region && /^([A-Z]{2}|\d{3})$/.test(part)) out.region = part;
      else out.rest.push(part);
    }
    return out;
  }

  /** The script a tag means even when it does not say so, for the languages written in two ways. */
  function impliedScript(wanted) {
    if (wanted.script) return wanted.script;
    if (wanted.language === 'zh') return TRADITIONAL_CHINESE.has(wanted.region) ? 'Hant' : 'Hans';
    if (wanted.language === 'sr') return wanted.region === 'ME' ? 'Latn' : 'Cyrl';
    return '';
  }

  // How well an offered code suits a wanted tag, or 0 when it does not suit it at all.
  function score(wanted, offered) {
    if (wanted.language !== offered.language && !(wanted.language === 'nb' && offered.language === 'nn')) return 0;
    let points = wanted.language === offered.language ? 100 : 10;
    const wantedScript = impliedScript(wanted);
    // A bare code such as 'zh' suits both ways of writing.
    const offeredScript = offered.script || (offered.region ? impliedScript(offered) : '');
    if (wantedScript && offeredScript && wantedScript !== offeredScript) return 0;
    if (wantedScript && wantedScript === offeredScript) points += 30;
    if (wanted.region && wanted.region === offered.region) points += 40;
    if (wanted.rest.join('-') === offered.rest.join('-')) points += 5;
    else if (offered.rest.length) points -= 5;
    if (!offered.region && !offered.rest.length) points += 2;
    // Without the same place, pick the way of writing used where the computer is.
    if (wanted.language === 'pt' && offered.region) points += (EUROPEAN_PORTUGUESE.has(wanted.region) === (offered.region === 'PT')) ? 20 : 0;
    if (wanted.language === 'es' && offered.region) points += (LATIN_AMERICAN_SPANISH.has(wanted.region) === LATIN_AMERICAN_SPANISH.has(offered.region)) ? 20 : 0;
    if (wanted.language === 'es' && offered.region === '419' && LATIN_AMERICAN_SPANISH.has(wanted.region)) points += 3;
    if (wanted.language === 'en' && offered.region) points += (wanted.region === 'US') === (offered.region === 'US') ? 10 : 0;
    return points;
  }

  /** The tags to look for, in order: each language of the computer, refined by its region when it has none. */
  function wantedTags(systemLanguages, region) {
    const place = normaliseRegion(region);
    const list = [];
    for (const value of Array.isArray(systemLanguages) ? systemLanguages : []) {
      const tag = normaliseTag(value);
      if (!tag) continue;
      const parsed = parse(tag);
      if (place && !parsed.region) list.push(normaliseTag(`${tag}-${place}`));
      list.push(tag);
    }
    return [...new Set(list)];
  }

  /** The offered code that best suits the first wanted language that has any match, or null. */
  function matchTag(wanted, offered) {
    const codes = (Array.isArray(offered) ? offered : []).filter(code => typeof code === 'string' && normaliseTag(code));
    for (const tag of wanted) {
      const target = parse(tag);
      let best = null;
      let bestPoints = 0;
      for (const code of codes) {
        const points = score(target, parse(normaliseTag(code)));
        if (points > bestPoints) { best = code; bestPoints = points; }
      }
      if (best) return best;
    }
    return null;
  }

  /** Families that can be used straight away for a language, and one free family to suggest when none can. */
  function fontFor(writingSystems, families, tag = '') {
    if (!writingSystems.length || writingSystems.every(system => /^Latin/.test(system))) return { family: null, suggestion: null };
    const suits = family => Array.isArray(family?.scripts) && writingSystems.every(system => family.scripts.includes(system));
    // Noto families made for one writing system come first, and for Chinese, Japanese and Korean the one made for that language.
    const wanted = tag ? parse(normaliseTag(tag) || 'und') : { language: '' };
    const eastAsian = { ja: 'JP', ko: 'KR' }[wanted.language] || (wanted.language === 'zh' ? (impliedScript(wanted) === 'Hant' ? 'TC' : 'SC') : '');
    const rank = ({ family }) => (eastAsian && family === `Noto Sans ${eastAsian}` ? 0 : /^Noto Sans \S/.test(family) ? 1 : /^Noto\b/.test(family) ? 2 : 3);
    const order = (left, right) => rank(left) - rank(right) || left.family.localeCompare(right.family, 'en');
    const all = (Array.isArray(families) ? families : []).filter(family => typeof family?.family === 'string' && suits(family)).sort(order);
    // A font that needs a download is only ever suggested. It is downloaded when the person chooses it.
    const ready = all.find(family => family.status === 'ready');
    const later = all.find(family => family.status === 'download-required');
    return { family: ready ? ready.family : null, suggestion: ready ? null : (later ? later.family : null) };
  }

  /**
   * Works out the four choices from the computer's languages and region.
   * catalogue: [{ tag, writingSystems }] — every language Brightdesk knows about.
   * menuLanguages, spellingLanguages, dictationLanguages: the codes this copy can use now, offline.
   * fontFamilies: [{ family, scripts, status }] from the local font library.
   */
  function detectLanguageChoices({ systemLanguages = [], region = '', catalogue = [], menuLanguages = [], spellingLanguages = [], dictationLanguages = [], fontFamilies = [], menuFallback = 'en-AU', dictationFallback = 'en' } = {}) {
    // Only the computer's first language counts. Where Brightdesk lacks something for it, menus fall back
    // to English and dictation to English, and the product says so, rather than switching to a second language.
    const first = (Array.isArray(systemLanguages) ? systemLanguages : []).find(value => normaliseTag(value));
    const wanted = first ? wantedTags([first], region) : [];
    const tags = catalogue.map(item => item.tag);
    const languageTag = matchTag(wanted, tags);
    const language = catalogue.find(item => item.tag === languageTag) || null;
    const menu = matchTag(wanted, menuLanguages);
    const spelling = matchTag(wanted, spellingLanguages);
    const dictation = matchTag(wanted, dictationLanguages);
    const writingSystems = language ? [...language.writingSystems] : [];
    return {
      detected: wanted[0] || null,
      language: languageTag,
      menu: { code: menu || menuFallback, fallback: !menu },
      spelling: { code: spelling, available: Boolean(spelling) },
      dictation: { code: dictation || dictationFallback, available: Boolean(dictation) },
      font: { writingSystems, ...fontFor(writingSystems, fontFamilies, languageTag) }
    };
  }

  function readChosen(storage) {
    try {
      const saved = JSON.parse(storage.getItem(CHOSEN_KEY) || '{}');
      return Object.fromEntries(SETTINGS.map(name => [name, saved?.[name] === true]));
    } catch {
      return Object.fromEntries(SETTINGS.map(name => [name, false]));
    }
  }

  /** Remember that the person chose this setting, so detection leaves it alone from now on. */
  function markChosen(storage, setting) {
    if (!SETTINGS.includes(setting)) throw new Error('That is not a language setting.');
    const chosen = readChosen(storage);
    chosen[setting] = true;
    try { storage.setItem(CHOSEN_KEY, JSON.stringify(chosen)); } catch { /* The choice still works until the window closes. */ }
    return chosen;
  }

  /** Detection runs once, the first time the product opens, or again when the person asks for it. */
  function needsDetection(storage) {
    try { return !storage.getItem(DETECTED_KEY); } catch { return false; }
  }

  function markDetected(storage, result) {
    try { storage.setItem(DETECTED_KEY, JSON.stringify({ language: result?.language || null })); } catch { /* Nothing to keep. */ }
  }

  /** The person asked to follow the computer again: forget their choices and detect once more. */
  function followComputerAgain(storage) {
    try { storage.removeItem(CHOSEN_KEY); storage.removeItem(DETECTED_KEY); } catch { /* Nothing to forget. */ }
  }

  /** Only the settings the person has not chosen themselves are changed. */
  function applyDetected(result, chosen) {
    const changes = {};
    if (!chosen?.menu) changes.menu = result.menu.code;
    if (!chosen?.spelling && result.spelling.available) changes.spelling = result.spelling.code;
    if (!chosen?.dictation && result.dictation.available) changes.dictation = result.dictation.code;
    if (!chosen?.font && result.font.family) changes.font = result.font.family;
    return changes;
  }

  const api = Object.freeze({
    SETTINGS, CHOSEN_KEY, DETECTED_KEY,
    normaliseTag, normaliseRegion, wantedTags, matchTag, fontFor, detectLanguageChoices,
    readChosen, markChosen, needsDetection, markDetected, followComputerAgain, applyDetected
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BrightdeskLanguageDetection = api;
})(typeof window !== 'undefined' ? window : null);
