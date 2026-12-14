(function attachBrightdeskNotesFontPicker(root) {
  'use strict';
  const required = ['BrightdeskFontPicker', 'BrightdeskTypePreview', 'BrightdeskFontsCatalogue'];
  for (const name of required) {
    if (!root[name]) throw new Error('Brightdesk Notes font foundation was not loaded: ' + name);
  }
  const installedPackageIds = ['inter', 'roboto', 'opensans', 'ibmplexsans', 'playfairdisplay', 'archivo', 'geist-mono', 'carter-one'];
  const collection = root.BrightdeskTypePreview.createFontCatalogueCollection({
    catalogue: root.BrightdeskFontsCatalogue.catalogue,
    details: root.BrightdeskFontsCatalogue.details,
    installedPackageIds
  });
  root.BrightdeskNotesFontPicker = Object.freeze({
    collection,
    create(options = {}) {
      return root.BrightdeskFontPicker.createFontPicker({
        document: options.document || root.document,
        collection,
        initialValue: options.initialValue || {},
        onChange: options.onChange
      });
    }
  });
})(typeof window === 'object' ? window : globalThis);
