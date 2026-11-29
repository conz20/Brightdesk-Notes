(function installBrightdeskPlaceholder(global, document) {
  'use strict';

  const ASSET_FILES = Object.freeze({
    image: 'image.svg',
    document: 'document.svg',
    spreadsheet: 'spreadsheet.svg',
    presentation: 'presentation.svg',
    avatar: 'avatar.svg',
    video: 'video.svg',
    audio: 'audio.svg',
    file: 'file.svg'
  });
  const SIZES = Object.freeze(['compact', 'regular', 'large']);
  const KINDS = Object.freeze(Object.keys(ASSET_FILES));

  if (!document || typeof document.createElement !== 'function') {
    throw new Error('Brightdesk Placeholder requires a browser document.');
  }

  const scriptUrl = document.currentScript && document.currentScript.src
    ? document.currentScript.src
    : document.baseURI;
  const assetBase = new URL('assets/placeholders/', new URL('.', scriptUrl));

  function textOption(value, name) {
    if (value === undefined || value === null) return '';
    if (typeof value !== 'string') throw new TypeError(name + ' must be a string.');
    return value.trim();
  }

  function assertClassName(value) {
    if (value === undefined || value === null || value === '') return '';
    if (typeof value !== 'string' ||
        !/^[A-Za-z_][A-Za-z0-9_-]*(?:\s+[A-Za-z_][A-Za-z0-9_-]*)*$/.test(value)) {
      throw new TypeError('className must contain space-separated CSS class names.');
    }
    return value.trim();
  }

  function createPlaceholder(options) {
    options = options === undefined ? {} : options;
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new TypeError('options must be an object.');
    }

    const doc = options.document || document;
    if (!doc || typeof doc.createElement !== 'function') {
      throw new TypeError('document with createElement() is required.');
    }

    const kind = options.kind === undefined ? 'image' : options.kind;
    if (!Object.prototype.hasOwnProperty.call(ASSET_FILES, kind)) {
      throw new TypeError('Unsupported placeholder kind: ' + String(kind));
    }

    const size = options.size === undefined ? 'regular' : options.size;
    if (!SIZES.includes(size)) {
      throw new TypeError('Unsupported placeholder size: ' + String(size));
    }

    const title = textOption(options.title, 'title');
    const description = textOption(options.description, 'description');
    const explicitLabel = textOption(options.ariaLabel, 'ariaLabel');
    const className = assertClassName(options.className);
    const accessibleName = explicitLabel || [title, description].filter(Boolean).join('. ');
    const decorative = options.decorative === undefined
      ? accessibleName.length === 0
      : options.decorative;

    if (typeof decorative !== 'boolean') {
      throw new TypeError('decorative must be a boolean.');
    }
    if (!decorative && !accessibleName) {
      throw new TypeError('A non-decorative placeholder requires an accessible name.');
    }

    const root = doc.createElement('div');
    root.className = [
      'bd-placeholder',
      'bd-placeholder--' + kind,
      'bd-placeholder--' + size,
      className
    ].filter(Boolean).join(' ');
    root.setAttribute('data-placeholder-kind', kind);
    root.setAttribute('data-placeholder-size', size);

    if (decorative) {
      root.setAttribute('aria-hidden', 'true');
    } else {
      root.setAttribute('role', 'img');
      root.setAttribute('aria-label', accessibleName);
    }

    const image = doc.createElement('img');
    image.src = new URL(ASSET_FILES[kind], assetBase).href;
    image.alt = '';
    image.draggable = false;
    image.setAttribute('loading', 'lazy');
    image.setAttribute('decoding', 'async');
    image.setAttribute('aria-hidden', 'true');
    root.append(image);

    if (title) {
      const titleElement = doc.createElement('span');
      titleElement.className = 'bd-placeholder__title';
      titleElement.textContent = title;
      root.append(titleElement);
    }

    if (description) {
      const descriptionElement = doc.createElement('span');
      descriptionElement.className = 'bd-placeholder__description';
      descriptionElement.textContent = description;
      root.append(descriptionElement);
    }

    return root;
  }

  Object.defineProperty(global, 'BrightdeskPlaceholder', {
    configurable: true,
    enumerable: false,
    writable: false,
    value: Object.freeze({
      createPlaceholder,
      kinds: KINDS
    })
  });
})(globalThis, globalThis.document);
