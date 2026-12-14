(function attachBrightdeskNotesFontPicker(root) {
  'use strict';

  const required = ['BrightdeskFontPicker', 'BrightdeskTypePreview', 'BrightdeskFontsCatalogue'];
  for (const name of required) {
    if (!root[name]) throw new Error('Brightdesk Notes font foundation was not loaded: ' + name);
  }

  const APTOS_FONT_FAMILIES = Object.freeze([
    'Aptos',
    'Aptos Display',
    'Aptos Mono',
    'Aptos Narrow',
    'Aptos Serif'
  ]);
  const SYSTEM_FONT_PROVIDERS = Object.freeze({
    windows: 'windows-directwrite',
    macos: 'macos-coretext',
    linux: 'linux-fontconfig'
  });
  const installedPackageIds = Object.freeze([
    'inter',
    'roboto',
    'opensans',
    'ibmplexsans',
    'playfairdisplay',
    'archivo',
    'geist-mono',
    'carter-one'
  ]);

  let normalizedSystemFonts = null;

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function normalizeDiscoveredSystemFonts(discovery) {
    if (!isRecord(discovery)
      || Object.keys(discovery).sort().join(',') !== 'available,families,platform,provider,source,status'
      || discovery.available !== true
      || discovery.status !== 'available'
      || discovery.source !== 'system'
      || typeof discovery.platform !== 'string'
      || discovery.provider !== SYSTEM_FONT_PROVIDERS[discovery.platform]
      || !Array.isArray(discovery.families)) {
      return null;
    }

    return {
      source: 'system',
      platform: discovery.platform,
      provider: discovery.provider,
      families: discovery.families
    };
  }

  function createCollection() {
    const base = root.BrightdeskTypePreview.createFontCatalogueCollection({
      catalogue: root.BrightdeskFontsCatalogue.catalogue,
      details: root.BrightdeskFontsCatalogue.details,
      installedPackageIds,
      ...(normalizedSystemFonts ? { systemFonts: normalizedSystemFonts } : {})
    });

    const systemFamilyNames = new Set((normalizedSystemFonts?.families || []).map(family => family.familyName));
    const catalogueFamilies = base.families.map(family => {
      if (!systemFamilyNames.has(family.familyName)) return family;
      return {
        ...family,
        category: family.category || 'System Fonts',
        collections: [...new Set([...(family.collections || []), 'System Fonts'])]
      };
    });

    // Microsoft Aptos is only a publisher-source entry until the operating
    // system reports a real installed face. No Aptos binary is bundled.
    const publisherEntries = APTOS_FONT_FAMILIES.map(familyName => ({
      familyName,
      category: 'System Fonts',
      collections: ['Microsoft Compatibility', 'System Fonts'],
      availability: 'publisher-source-required',
      publisherName: 'Microsoft',
      publisherSourceId: 'microsoft-aptos',
      faces: []
    }));

    const combined = { ...base, families: [...catalogueFamilies, ...publisherEntries] };
    return {
      ...combined,
      families: root.BrightdeskFontPicker.normalizeFontFamilies(combined)
    };
  }

  let collection = createCollection();

  const api = {
    get collection() {
      return collection;
    },

    setSystemFonts(discovery) {
      normalizedSystemFonts = normalizeDiscoveredSystemFonts(discovery);
      collection = createCollection();
      return collection;
    },

    create(options = {}) {
      return root.BrightdeskFontPicker.createFontPicker({
        document: options.document || root.document,
        collection,
        initialValue: options.initialValue || {},
        onChange: options.onChange,
        onOpenSource: options.onOpenSource,
        connectionMode: options.connectionMode === 'offline' ? 'offline' : 'online'
      });
    }
  };

  root.BrightdeskNotesFontPicker = Object.freeze(api);
})(typeof window === 'object' ? window : globalThis);
