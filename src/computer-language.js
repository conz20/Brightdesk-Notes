'use strict';

const { normaliseTag, normaliseRegion } = require('./language-detection');
const CATALOGUE = require('./language-catalogue.json');

// What this computer says about its own languages and region. Electron reads these from the operating
// system's settings. Nothing here uses the network, an internet address or any online service.
function readComputerLanguages(app) {
  const ask = read => { try { return read(); } catch { return null; } };
  const listed = ask(() => app.getPreferredSystemLanguages()) || [];
  const extra = [ask(() => app.getSystemLocale()), ask(() => app.getLocale())];
  const languages = [...new Set([...listed, ...extra].map(normaliseTag).filter(Boolean))].slice(0, 12);
  const region = normaliseRegion(ask(() => app.getLocaleCountryCode()) || '');
  return { languages, region };
}

// The list Brightdesk knows about, without the notes on where it came from.
function languageCatalogue() {
  return CATALOGUE.languages.map(({ tag, name, nativeName, direction, writingSystems }) => ({ tag, name, nativeName, direction, writingSystems: [...writingSystems] }));
}

module.exports = { readComputerLanguages, languageCatalogue };
