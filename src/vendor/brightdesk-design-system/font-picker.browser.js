(function attachBrightdeskFontPicker(root) {
  'use strict';

const VALID_STYLES = new Set(['normal', 'italic', 'oblique']);
const MIN_FONT_SIZE = 8;
const MAX_FONT_SIZE = 96;
const DEFAULT_SPECIMEN = 'The quick brown fox jumps over the lazy dog.';
const VALID_CONNECTION_MODES = new Set(['online', 'offline']);

function fail(message) {
  throw new TypeError('Brightdesk Design System: ' + message);
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireText(value, label) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    fail(label + ' must be a non-empty string.');
  }
  return value;
}

function normalizeConnectionMode(value) {
  if (!VALID_CONNECTION_MODES.has(value)) fail('connectionMode must be online or offline.');
  return value;
}

function requireAllowedKeys(value, allowed, label) {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) fail(label + ' contains unsupported property: ' + key + '.');
  }
}

function normalizeStringList(value, label) {
  if (!Array.isArray(value)) fail(label + ' must be an array of strings.');
  const seen = new Set();
  return value.map((item, index) => {
    const exact = requireText(item, label + '[' + index + ']');
    if (seen.has(exact)) fail('duplicate values in ' + label + '.');
    seen.add(exact);
    return exact;
  });
}

function faceKey(face) {
  return JSON.stringify([
    face.faceName,
    face.postScriptName || '',
    face.style,
    face.weight,
    face.italic,
    face.oblique,
    face.axes || [],
    face.scripts || [],
    face.languages || []
  ]);
}

/**
 * Convert Brightdesk-Type-Preview's normalized local system-font collection
 * into the stable family list consumed by shared typography controls.
 * Exact OS-reported family and face names are preserved. Repeated family
 * records are coalesced without discarding their distinct installed faces.
 */
function normalizePackageIdentity(value, label, pattern) {
  const exact = requireText(value, label);
  if (!pattern.test(exact)) fail(label + ' contains unsupported characters.');
  return exact;
}

/**
 * Normalize local system, bundled and Brightdesk catalogue font records.
 * Catalogue-only families remain visible but carry no usable face until their
 * Brightdesk package has been downloaded, verified and installed locally.
 */
function normalizeFontFamilies(collection) {
  if (!isRecord(collection) || !['system', 'bundled', 'catalogue', 'combined'].includes(collection.source) || !Array.isArray(collection.families)) {
    fail('collection must be a normalized system, bundled, catalogue or combined font collection.');
  }
  requireAllowedKeys(collection, ['source', 'platform', 'provider', 'families'], 'collection');

  const byName = new Map();
  for (const [familyIndex, family] of collection.families.entries()) {
    if (!isRecord(family)) fail('families[' + familyIndex + '] must be an object.');
    requireAllowedKeys(family, ['familyName', 'category', 'collections', 'faces', 'availability', 'packageId', 'version', 'publisherName', 'publisherSourceId'], 'families[' + familyIndex + ']');
    const familyName = requireText(family.familyName, 'families[' + familyIndex + '].familyName');
    const category = family.category === undefined
      ? undefined
      : requireText(family.category, 'families[' + familyIndex + '].category');
    const suppliedCollections = family.collections === undefined
      ? []
      : normalizeStringList(family.collections, 'families[' + familyIndex + '].collections');
    const collections = [...new Set([...(category ? [category] : []), ...suppliedCollections])];
    const availability = family.availability || (collection.source === 'catalogue' ? 'download-required' : 'ready');
    if (!['ready', 'download-required', 'publisher-source-required'].includes(availability)) {
      fail('families[' + familyIndex + '].availability must be ready, download-required or publisher-source-required.');
    }
    if (['system', 'bundled'].includes(collection.source) && availability !== 'ready') {
      fail('local system and bundled fonts cannot require an external source or download.');
    }
    let packageId;
    let version;
    let publisherName;
    let publisherSourceId;
    if (availability === 'download-required') {
      packageId = normalizePackageIdentity(family.packageId, 'families[' + familyIndex + '].packageId', /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/);
      version = normalizePackageIdentity(family.version, 'families[' + familyIndex + '].version', /^[A-Za-z0-9][A-Za-z0-9._+-]{0,79}$/);
      if (family.publisherName !== undefined || family.publisherSourceId !== undefined) {
        fail('Brightdesk-downloadable fonts cannot also declare a publisher source.');
      }
    } else if (availability === 'publisher-source-required') {
      if (!['catalogue', 'combined'].includes(collection.source)) {
        fail('publisher-source fonts must come from a catalogue or combined collection.');
      }
      publisherName = requireText(family.publisherName, 'families[' + familyIndex + '].publisherName');
      publisherSourceId = normalizePackageIdentity(
        family.publisherSourceId,
        'families[' + familyIndex + '].publisherSourceId',
        /^[a-z0-9][a-z0-9._-]{0,127}$/
      );
      if (family.packageId !== undefined || family.version !== undefined) {
        fail('publisher-source fonts cannot declare a Brightdesk package identity.');
      }
    } else if (
      family.packageId !== undefined || family.version !== undefined ||
      family.publisherName !== undefined || family.publisherSourceId !== undefined
    ) {
      fail('ready fonts cannot declare download or publisher-source metadata.');
    }
    if (!Array.isArray(family.faces) ||
      (availability === 'publisher-source-required' ? family.faces.length !== 0 : family.faces.length === 0)) {
      fail(availability === 'publisher-source-required'
        ? 'publisher-source fonts must not claim local font faces.'
        : 'families[' + familyIndex + '].faces must contain at least one face record.');
    }

    const key = familyName.toLocaleLowerCase('en-US');
    let normalized = byName.get(key);
    let includeFaces = true;
    if (!normalized) {
      normalized = {
        familyName,
        ...(category ? { category } : {}),
        _collections: new Set(collections),
        faces: [],
        availability,
        packageId,
        version,
        publisherName,
        publisherSourceId,
        _faceKeys: new Set()
      };
      byName.set(key, normalized);
    } else {
      for (const item of collections) normalized._collections.add(item);
      if (category && normalized.category && category !== normalized.category) {
        const existingIsGeneric = normalized.category === 'Other' || normalized.category === 'System Fonts';
        const incomingIsGeneric = category === 'Other' || category === 'System Fonts';
        if (!existingIsGeneric && !incomingIsGeneric) {
          fail('duplicate family records have conflicting primary categories: ' + familyName + '.');
        }
        if (existingIsGeneric && !incomingIsGeneric) normalized.category = category;
      } else if (!normalized.category && category) {
        normalized.category = category;
      }
      if (availability === 'ready' && normalized.availability !== 'ready') {
        normalized.faces = [];
        normalized._faceKeys.clear();
      }
      if (availability === 'ready') {
        normalized.availability = 'ready';
        delete normalized.packageId;
        delete normalized.version;
        delete normalized.publisherName;
        delete normalized.publisherSourceId;
      } else if (normalized.availability === 'ready') {
        includeFaces = false;
      } else if (normalized.availability !== availability) {
        fail('duplicate catalogue family records have conflicting availability types.');
      } else if (availability === 'download-required' && (normalized.packageId !== packageId || normalized.version !== version)) {
        fail('duplicate catalogue family records have conflicting Brightdesk package identities.');
      } else if (availability === 'publisher-source-required' &&
        (normalized.publisherName !== publisherName || normalized.publisherSourceId !== publisherSourceId)) {
        fail('duplicate catalogue family records have conflicting publisher-source identities.');
      }
    }

    for (const [faceIndex, face] of family.faces.entries()) {
      if (!includeFaces) continue;
      const label = 'families[' + familyIndex + '].faces[' + faceIndex + ']';
      if (!isRecord(face)) fail(label + ' must be an object.');
      requireAllowedKeys(
        face,
        ['faceName', 'postScriptName', 'style', 'weight', 'italic', 'oblique', 'axes', 'scripts', 'languages'],
        label
      );
      const faceName = requireText(face.faceName, label + '.faceName');
      if (
        !VALID_STYLES.has(face.style) ||
        !Number.isInteger(face.weight) ||
        face.weight < 1 ||
        face.weight > 1000 ||
        typeof face.italic !== 'boolean' ||
        typeof face.oblique !== 'boolean'
      ) {
        fail(label + ' has invalid style or weight metadata.');
      }
      if (
        (face.style === 'normal' && (face.italic || face.oblique)) ||
        (face.style === 'italic' && (!face.italic || face.oblique)) ||
        (face.style === 'oblique' && (face.italic || !face.oblique))
      ) {
        fail(label + ' has contradictory style flags.');
      }

      const axes = face.axes === undefined ? [] : face.axes;
      if (!Array.isArray(axes)) fail(label + '.axes must be an array.');
      const seenAxisTags = new Set();
      const normalizedAxes = axes.map(axis => {
        if (!isRecord(axis)) fail(label + '.axes contains invalid OpenType axis metadata.');
        requireAllowedKeys(axis, ['tag', 'min', 'default', 'max'], label + '.axes item');
        if (
          typeof axis.tag !== 'string' ||
          !/^[A-Za-z0-9]{4}$/.test(axis.tag) ||
          ![axis.min, axis.default, axis.max].every(Number.isFinite) ||
          axis.min > axis.default ||
          axis.default > axis.max
        ) {
          fail(label + '.axes contains invalid OpenType axis metadata.');
        }
        if (seenAxisTags.has(axis.tag)) fail(label + '.axes contains duplicate OpenType axis tag: ' + axis.tag + '.');
        seenAxisTags.add(axis.tag);
        if (axis.tag === 'wght' && Math.round(axis.default) !== face.weight) {
          fail(label + '.wght axis default must match the face weight when rounded.');
        }
        return { tag: axis.tag, min: axis.min, default: axis.default, max: axis.max };
      });
      const normalizedFace = {
        faceName,
        style: face.style,
        weight: face.weight,
        italic: face.italic,
        oblique: face.oblique,
        axes: normalizedAxes
      };
      if (face.postScriptName !== undefined) {
        normalizedFace.postScriptName = requireText(face.postScriptName, label + '.postScriptName');
      }
      if (face.scripts !== undefined) {
        normalizedFace.scripts = normalizeStringList(face.scripts, label + '.scripts');
      }
      if (face.languages !== undefined) {
        normalizedFace.languages = normalizeStringList(face.languages, label + '.languages');
      }

      const signature = faceKey(normalizedFace);
      if (!normalized._faceKeys.has(signature)) {
        normalized._faceKeys.add(signature);
        normalized.faces.push(normalizedFace);
      }
    }
  }

  return [...byName.values()]
    .map(({ familyName, category, _collections, faces, availability, packageId, version, publisherName, publisherSourceId }) => ({
      familyName,
      ...(category ? { category } : {}),
      ...(_collections.size ? { collections: [..._collections].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })) } : {}),
      faces: faces.sort((a, b) => a.style.localeCompare(b.style) || a.weight - b.weight || a.faceName.localeCompare(b.faceName)),
      ...(availability === 'download-required' ? { availability, packageId, version } : {}),
      ...(availability === 'publisher-source-required' ? { availability, publisherName, publisherSourceId } : {})
    }))
    .sort((a, b) => a.familyName.localeCompare(b.familyName, 'en', { sensitivity: 'base' }));
}

/** Safely quote an OS-reported family name for a CSS font-family declaration. */
function escapeFontFamily(familyName) {
  requireText(familyName, 'familyName');
  const escaped = [...familyName].map(character => {
    const code = character.codePointAt(0);
    if (character === '"' || character === '\\') return '\\' + character;
    if (code === 0) return '\\fffd ';
    if (code < 0x20 || code === 0x7f) return '\\' + code.toString(16) + ' ';
    return character;
  }).join('');
  return '"' + escaped + '", sans-serif';
}

function createElement(document, tagName, className, controlName) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (controlName) element.dataset.control = controlName;
  return element;
}

function createLabel(document, labelText, control, className) {
  const label = createElement(document, 'label', className);
  const caption = createElement(document, 'span');
  caption.textContent = labelText;
  control.setAttribute('aria-label', labelText);
  label.append(caption, control);
  return label;
}

function boundedNumber(rawValue, minimum, maximum, fallback) {
  const number = Number(rawValue);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(maximum, Math.max(minimum, number));
}

function boundedInteger(rawValue, minimum, maximum, fallback) {
  return Math.round(boundedNumber(rawValue, minimum, maximum, fallback));
}

/**
 * Create a framework-neutral, accessible font-picker control group.
 *
 * Pass local, bundled or Brightdesk catalogue metadata. Download requests
 * are delegated to the host application's Brightdesk update channel; this
 * component never fetches remote files or installs fonts itself.
 */
function createFontPicker({
  document,
  collection,
  initialValue = {},
  onChange,
  onDownload,
  onRefresh,
  onOpenSource,
  connectionMode = 'offline'
} = {}) {
  if (!document || typeof document.createElement !== 'function') {
    fail('a document with createElement() is required.');
  }
  if (onChange !== undefined && typeof onChange !== 'function') {
    fail('onChange must be a function when provided.');
  }
  if (onDownload !== undefined && typeof onDownload !== 'function') {
    fail('onDownload must be a function when provided.');
  }
  if (onRefresh !== undefined && typeof onRefresh !== 'function') {
    fail('onRefresh must be a function when provided.');
  }
  if (onOpenSource !== undefined && typeof onOpenSource !== 'function') {
    fail('onOpenSource must be a function when provided.');
  }
  let currentConnectionMode = normalizeConnectionMode(connectionMode);
  if (!isRecord(initialValue)) fail('initialValue must be an object.');

  let collectionSource = collection === undefined ? 'system' : collection.source;
  let families = normalizeFontFamilies(collection === undefined
    ? { source: 'system', families: [] }
    : collection);

  const root = createElement(document, 'section', 'bd-font-picker');
  root.setAttribute('aria-label', 'Typography controls');

  const controls = createElement(document, 'div', 'bd-font-picker__controls');
  const searchInput = createElement(document, 'input', 'bd-font-picker__search', 'search');
  searchInput.type = 'search';
  searchInput.maxLength = 120;
  const collectionSelect = createElement(document, 'select', 'bd-font-picker__collection', 'collection');
  const familySelect = createElement(document, 'select', 'bd-font-picker__family', 'family');
  const faceSelect = createElement(document, 'select', 'bd-font-picker__face', 'face');
  const axisControls = createElement(document, 'div', 'bd-font-picker__axes', 'axes');
  const sizeInput = createElement(document, 'input', 'bd-font-picker__size', 'size');
  sizeInput.type = 'number';
  sizeInput.min = String(MIN_FONT_SIZE);
  sizeInput.max = String(MAX_FONT_SIZE);
  sizeInput.step = '1';

  const weightInput = createElement(document, 'input', 'bd-font-picker__weight', 'weight');
  weightInput.type = 'number';
  weightInput.min = '1';
  weightInput.max = '1000';
  weightInput.step = '1';

  const italicInput = createElement(document, 'input', 'bd-font-picker__italic', 'italic');
  italicInput.type = 'checkbox';

  const specimenInput = createElement(document, 'input', 'bd-font-picker__specimen', 'specimen');
  specimenInput.type = 'text';
  specimenInput.maxLength = 240;

  const connectionStatus = createElement(document, 'p', 'bd-font-picker__connection', 'connection-status');
  connectionStatus.setAttribute('role', 'status');
  connectionStatus.setAttribute('aria-live', 'polite');

  const availabilityStatus = createElement(document, 'p', 'bd-font-picker__availability', 'availability');
  availabilityStatus.setAttribute('role', 'status');
  availabilityStatus.setAttribute('aria-live', 'polite');
  availabilityStatus.hidden = true;

  const downloadButton = createElement(document, 'button', 'bd-font-picker__download', 'download');
  downloadButton.type = 'button';
  downloadButton.textContent = 'Download font';
  downloadButton.hidden = true;

  const refreshButton = createElement(document, 'button', 'bd-font-picker__download bd-font-picker__refresh', 'refresh');
  refreshButton.type = 'button';
  refreshButton.textContent = 'Check for font updates';
  refreshButton.hidden = currentConnectionMode !== 'online' || !onRefresh;

  const sourceButton = createElement(document, 'button', 'bd-font-picker__download bd-font-picker__source', 'open-source');
  sourceButton.type = 'button';
  sourceButton.textContent = 'Open official source';
  sourceButton.hidden = true;

  const preview = createElement(document, 'p', 'bd-font-picker__preview', 'preview');
  preview.setAttribute('role', 'region');
  preview.setAttribute('aria-label', 'Font preview');
  preview.setAttribute('aria-live', 'polite');

  controls.append(
    createLabel(document, 'Search fonts', searchInput, 'bd-font-picker__field bd-font-picker__field--search'),
    createLabel(document, 'Font collection', collectionSelect, 'bd-font-picker__field bd-font-picker__field--collection'),
    createLabel(document, 'Font family', familySelect, 'bd-font-picker__field bd-font-picker__field--family'),
    createLabel(document, 'Installed font face', faceSelect, 'bd-font-picker__field bd-font-picker__field--face'),
    createLabel(document, 'Font size (points)', sizeInput, 'bd-font-picker__field'),
    createLabel(document, 'Font weight', weightInput, 'bd-font-picker__field'),
    createLabel(document, 'Italic', italicInput, 'bd-font-picker__field bd-font-picker__field--checkbox')
  );
  root.append(
    controls,
    connectionStatus,
    availabilityStatus,
    refreshButton,
    downloadButton,
    sourceButton,
    axisControls,
    createLabel(document, 'Preview text', specimenInput, 'bd-font-picker__specimen-field'),
    preview
  );

  let axisInputs = new Map();
  const pendingDownloads = new Set();
  const pendingPublisherSources = new Set();
  let pendingRefresh = false;

  function selectedFamily() {
    return families.find(family => family.familyName === familySelect.value) || null;
  }

  function updateConnectionUi() {
    connectionStatus.textContent = currentConnectionMode === 'online'
      ? (onRefresh
        ? 'Online — browsing the saved font catalogue. Check for updates to discover more fonts.'
        : 'Online — browsing the saved font catalogue. Font catalogue updates are not connected in this product yet.')
      : 'Offline — browsing the saved font catalogue. Search and preview locally available fonts.';
    refreshButton.hidden = currentConnectionMode !== 'online' || !onRefresh;
    refreshButton.disabled = currentConnectionMode !== 'online' || pendingRefresh;
  }

  function familyCollections(family) {
    if (family.collections && family.collections.length) return [...new Set([...(family.category ? [family.category] : []), ...family.collections])];
    if (family.category) return [family.category];
    if (collectionSource === 'system') return ['System Fonts'];
    if (collectionSource === 'bundled') return ['Bundled Fonts'];
    return ['Other'];
  }

  function filteredFamilies() {
    const query = searchInput.value.trim().normalize('NFKC').toLocaleLowerCase('en');
    const selectedCollection = collectionSelect.value;
    return families.filter(family => {
      const categories = familyCollections(family);
      const matchesCollection = !selectedCollection || selectedCollection === 'all' || categories.includes(selectedCollection);
      const searchable = [family.familyName, family.category || '', ...categories].join(' ').normalize('NFKC').toLocaleLowerCase('en');
      return matchesCollection && (!query || searchable.includes(query));
    });
  }

  function rebuildCollectionOptions(preferredCollection = collectionSelect.value) {
    const available = [...new Set(families.flatMap(familyCollections))]
      .sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
    collectionSelect.replaceChildren();
    const all = createElement(document, 'option');
    all.value = 'all';
    all.textContent = 'All collections';
    collectionSelect.append(all);
    for (const name of available) {
      const option = createElement(document, 'option');
      option.value = name;
      option.textContent = name;
      collectionSelect.append(option);
    }
    collectionSelect.disabled = available.length === 0;
    collectionSelect.value = available.includes(preferredCollection) ? preferredCollection : 'all';
  }

  function selectedFace() {
    const family = selectedFamily();
    if (!family || faceSelect.value === '') return null;
    return family.faces[Number(faceSelect.value)] || null;
  }

  function currentValue() {
    const face = selectedFace();
    const weightAxis = face && face.axes.find(axis => axis.tag === 'wght');
    const minimumWeight = weightAxis ? weightAxis.min : 1;
    const maximumWeight = weightAxis ? weightAxis.max : 1000;
    const weight = weightAxis
      ? boundedNumber(weightInput.value, minimumWeight, maximumWeight, face ? face.weight : weightAxis.default)
      : boundedInteger(weightInput.value, minimumWeight, maximumWeight, face ? face.weight : 400);
    const axes = {};
    if (weightAxis) axes.wght = weight;
    for (const [tag, input] of axisInputs) axes[tag] = Number(input.value);

    return {
      familyName: familySelect.value,
      faceName: face ? face.faceName : '',
      fontSizePt: boundedInteger(sizeInput.value, MIN_FONT_SIZE, MAX_FONT_SIZE, 12),
      weight,
      style: italicInput.checked ? 'italic' : (face && face.style === 'oblique' ? 'oblique' : 'normal'),
      axes,
      text: specimenInput.value
    };
  }

  function axisLabel(tag) {
    const labels = {
      wdth: 'Width',
      opsz: 'Optical size',
      slnt: 'Slant',
      ital: 'Italic axis',
      GRAD: 'Grade'
    };
    return labels[tag] || tag;
  }

  function renderAxisControls(face, preferredAxes = {}) {
    axisControls.replaceChildren();
    axisInputs = new Map();
    const axes = face ? face.axes : [];
    const weightAxis = axes.find(axis => axis.tag === 'wght');
    weightInput.min = String(weightAxis ? weightAxis.min : 1);
    weightInput.max = String(weightAxis ? weightAxis.max : 1000);
    weightInput.step = weightAxis ? 'any' : '1';

    for (const axis of axes) {
      if (axis.tag === 'wght') continue;
      const label = createElement(document, 'label', 'bd-font-picker__axis-field');
      const caption = createElement(document, 'span');
      caption.textContent = axisLabel(axis.tag) + ' (' + axis.tag + ')';
      const input = createElement(document, 'input', 'bd-font-picker__axis', 'axis-' + axis.tag.toLowerCase());
      input.type = 'range';
      input.min = String(axis.min);
      input.max = String(axis.max);
      input.step = 'any';
      const requested = preferredAxes[axis.tag] === undefined ? axis.default : preferredAxes[axis.tag];
      const numeric = Number(requested);
      input.value = String(Number.isFinite(numeric) ? Math.min(axis.max, Math.max(axis.min, numeric)) : axis.default);
      input.setAttribute('aria-label', caption.textContent);
      label.append(caption, input);
      axisControls.append(label);
      axisInputs.set(axis.tag, input);
      input.addEventListener('input', update);
    }
    axisControls.hidden = axisInputs.size === 0;
  }

  function rebuildFaceOptions(preferred = {}) {
    faceSelect.replaceChildren();
    const family = selectedFamily();
    if (!family) {
      faceSelect.disabled = true;
      renderAxisControls(null);
      return;
    }
    if (family.availability === 'download-required' || family.availability === 'publisher-source-required') {
      const option = createElement(document, 'option');
      option.value = '';
      option.textContent = family.availability === 'publisher-source-required'
        ? 'Open the official source and install this font'
        : 'Download to use this font';
      option.disabled = true;
      faceSelect.append(option);
      faceSelect.value = '';
      faceSelect.disabled = true;
      renderAxisControls(null);
      return;
    }

    for (const [index, face] of family.faces.entries()) {
      const option = createElement(document, 'option');
      option.value = String(index);
      option.textContent = face.faceName;
      faceSelect.append(option);
    }

    const preferredIndex = family.faces.findIndex(face =>
      (preferred.faceName && face.faceName === preferred.faceName) &&
      (!preferred.style || face.style === preferred.style) &&
      (preferred.weight === undefined || face.weight === preferred.weight)
    );
    const styleWeightIndex = family.faces.findIndex(face =>
      (!preferred.style || face.style === preferred.style) &&
      (preferred.weight === undefined || face.weight === preferred.weight)
    );
    const selectedIndex = preferredIndex >= 0
      ? preferredIndex
      : (styleWeightIndex >= 0 ? styleWeightIndex : 0);
    faceSelect.disabled = false;
    faceSelect.value = String(selectedIndex);

    const face = selectedFace();
    if (preferred.weight === undefined) weightInput.value = String(face.weight);
    if (preferred.style === undefined) italicInput.checked = face.italic;
    renderAxisControls(face, preferred.axes || {});
  }

  function rebuildFamilyOptions(preferredFamily, preferred = {}) {
    familySelect.replaceChildren();
    const visibleFamilies = filteredFamilies();
    for (const family of visibleFamilies) {
      const option = createElement(document, 'option');
      option.value = family.familyName;
      option.textContent = family.availability === 'download-required'
        ? family.familyName + ' (Download required)'
        : (family.availability === 'publisher-source-required'
          ? family.familyName + ' (Official source)'
          : family.familyName);
      familySelect.append(option);
    }

    if (visibleFamilies.length === 0) {
      const option = createElement(document, 'option');
      option.value = '';
      option.textContent = families.length === 0 ? 'No fonts available' : 'No matching fonts';
      familySelect.append(option);
      familySelect.value = '';
      familySelect.disabled = true;
      faceSelect.replaceChildren();
      faceSelect.disabled = true;
      renderAxisControls(null);
      return;
    }

    familySelect.disabled = false;
    const selected = visibleFamilies.find(family => family.familyName === preferredFamily) || visibleFamilies[0];
    familySelect.value = selected.familyName;
    rebuildFaceOptions(preferred);
  }

  function updateInitialAxisWeight() {
    const face = selectedFace();
    const weightAxis = face && face.axes.find(axis => axis.tag === 'wght');
    if (weightAxis && initialValue.weight === undefined) {
      weightInput.value = String(weightAxis.default);
    }
  }

  function apply(emitChange = true) {
    const value = currentValue();
    const family = selectedFamily();
    const hasFamily = Boolean(value.familyName);
    const isDownloadRequired = Boolean(family && family.availability === 'download-required');
    const isPublisherSourceRequired = Boolean(family && family.availability === 'publisher-source-required');
    const isUnavailable = isDownloadRequired || isPublisherSourceRequired;
    const isReady = hasFamily && !isUnavailable;

    for (const control of [faceSelect, sizeInput, weightInput, italicInput, specimenInput]) {
      control.disabled = !isReady;
    }
    availabilityStatus.hidden = !isUnavailable;
    downloadButton.hidden = !isDownloadRequired;
    downloadButton.disabled = currentConnectionMode !== 'online' || !onDownload || pendingDownloads.has(family && family.familyName);
    sourceButton.hidden = !isPublisherSourceRequired;
    sourceButton.disabled = currentConnectionMode !== 'online' || !onOpenSource || pendingPublisherSources.has(family && family.publisherSourceId);

    if (isPublisherSourceRequired) {
      availabilityStatus.textContent = currentConnectionMode === 'offline'
        ? 'Offline — reconnect to open the official ' + family.publisherName + ' source. Brightdesk does not host this font.'
        : (onOpenSource
          ? family.publisherName + ' provides this font directly. Brightdesk cannot host or redistribute these files.'
          : 'The official ' + family.publisherName + ' source is not connected by this product.');
      preview.textContent = 'Install this font from its official publisher before using it.';
      preview.style.fontFamily = '';
      preview.style.fontSize = '';
      preview.style.fontWeight = '';
      preview.style.fontStyle = '';
      preview.style.fontVariationSettings = 'normal';
      return;
    }

    if (isDownloadRequired) {
      availabilityStatus.textContent = currentConnectionMode === 'offline'
        ? 'Offline — this font is in the saved catalogue. Reconnect to download it through approved Brightdesk updates.'
        : (onDownload
          ? 'Download and install this font before using it.'
          : 'This font needs an approved Brightdesk download handler before it can be used.');
      preview.textContent = 'Download and install this font to use it.';
      preview.style.fontFamily = '';
      preview.style.fontSize = '';
      preview.style.fontWeight = '';
      preview.style.fontStyle = '';
      preview.style.fontVariationSettings = 'normal';
      return;
    }

    if (!hasFamily) {
      availabilityStatus.hidden = true;
      preview.textContent = families.length === 0
        ? 'No installed fonts were found.'
        : 'No fonts match the current search or collection filter.';
      preview.style.fontFamily = '';
      preview.style.fontSize = '';
      preview.style.fontWeight = '';
      preview.style.fontStyle = '';
      preview.style.fontVariationSettings = 'normal';
      return;
    }

    preview.style.fontFamily = escapeFontFamily(value.familyName);
    preview.style.fontSize = (value.fontSizePt * 4 / 3) + 'px';
    preview.style.fontWeight = String(value.weight);
    preview.style.fontStyle = value.style;
    const variationSettings = Object.entries(value.axes)
      .filter(([tag]) => tag !== 'wght')
      .map(([tag, amount]) => '"' + tag + '" ' + amount)
      .join(', ');
    preview.style.fontVariationSettings = variationSettings || 'normal';
    preview.textContent = value.text;
    if (emitChange && onChange) onChange(value);
  }

  function update() {
    const face = selectedFace();
    const weightAxis = face && face.axes.find(axis => axis.tag === 'wght');
    const minimumWeight = weightAxis ? weightAxis.min : 1;
    const maximumWeight = weightAxis ? weightAxis.max : 1000;
    weightInput.value = String(weightAxis
      ? boundedNumber(weightInput.value, minimumWeight, maximumWeight, face ? face.weight : weightAxis.default)
      : boundedInteger(weightInput.value, minimumWeight, maximumWeight, face ? face.weight : 400));
    apply(true);
  }

  function handleFaceChange() {
    const face = selectedFace();
    if (face) {
      weightInput.value = String(face.weight);
      italicInput.checked = face.italic;
      renderAxisControls(face);
    } else {
      renderAxisControls(null);
    }
    update();
  }

  function setCollection(nextCollection) {
    const previous = currentValue();
    const nextFamilies = normalizeFontFamilies(nextCollection);
    collectionSource = nextCollection.source;
    families = nextFamilies;
    rebuildCollectionOptions();
    rebuildFamilyOptions(previous.familyName, previous);
    apply(false);
    return currentValue();
  }

  function requestDownload() {
    const family = selectedFamily();
    if (!family || family.availability !== 'download-required' || !onDownload || currentConnectionMode !== 'online') return;

    const request = Object.freeze({
      familyName: family.familyName,
      packageId: family.packageId,
      version: family.version
    });
    pendingDownloads.add(family.familyName);
    apply(false);
    availabilityStatus.textContent = 'Requesting an approved font package from Brightdesk updates.';

    const finish = nextCollection => {
      pendingDownloads.delete(family.familyName);
      if (isRecord(nextCollection) && Array.isArray(nextCollection.families)) {
        setCollection(nextCollection);
      } else {
        apply(false);
        if (selectedFamily() && selectedFamily().familyName === family.familyName) {
          availabilityStatus.textContent = 'Download request submitted. Refresh font availability after Brightdesk verifies and installs the package.';
        }
      }
    };
    const reject = error => {
      pendingDownloads.delete(family.familyName);
      apply(false);
      const message = error && typeof error.message === 'string' ? error.message.slice(0, 200) : 'Please try again.';
      if (selectedFamily() && selectedFamily().familyName === family.familyName) {
        availabilityStatus.textContent = 'Font download failed. ' + message;
      }
    };

    try {
      const result = onDownload(request);
      if (result && typeof result.then === 'function') {
        return result.then(finish).catch(reject);
      }
      finish(result);
      return result;
    } catch (error) {
      reject(error);
      return undefined;
    }
  }

  async function requestRefresh() {
    if (currentConnectionMode !== 'online' || !onRefresh || pendingRefresh) return;
    pendingRefresh = true;
    updateConnectionUi();
    availabilityStatus.hidden = false;
    availabilityStatus.textContent = 'Checking for approved Brightdesk font catalogue updates.';
    try {
      const nextCollection = await onRefresh();
      if (!isRecord(nextCollection) || !Array.isArray(nextCollection.families)) {
        fail('onRefresh must return a normalized font collection.');
      }
      setCollection(nextCollection);
      availabilityStatus.hidden = false;
      availabilityStatus.textContent = 'The Brightdesk font catalogue has been refreshed.';
      return nextCollection;
    } catch (error) {
      const message = error && typeof error.message === 'string' ? error.message.slice(0, 200) : 'Please try again.';
      availabilityStatus.hidden = false;
      availabilityStatus.textContent = 'Font catalogue refresh failed. ' + message;
      return undefined;
    } finally {
      pendingRefresh = false;
      updateConnectionUi();
    }
  }

  function requestPublisherSource() {
    const family = selectedFamily();
    if (!family || family.availability !== 'publisher-source-required' ||
      !onOpenSource || currentConnectionMode !== 'online') return;

    const request = Object.freeze({
      familyName: family.familyName,
      publisherName: family.publisherName,
      publisherSourceId: family.publisherSourceId
    });
    pendingPublisherSources.add(family.publisherSourceId);
    apply(false);
    availabilityStatus.hidden = false;
    availabilityStatus.textContent = 'Opening the official ' + family.publisherName + ' source. Download and installation are handled by the publisher.';

    const finish = () => {
      pendingPublisherSources.delete(family.publisherSourceId);
      apply(false);
      if (selectedFamily() && selectedFamily().familyName === family.familyName) {
        availabilityStatus.hidden = false;
        availabilityStatus.textContent = 'The official publisher source request completed. Download and install the font using the publisher\'s instructions.';
      }
    };
    const reject = error => {
      pendingPublisherSources.delete(family.publisherSourceId);
      apply(false);
      const message = error && typeof error.message === 'string' ? error.message.slice(0, 200) : 'Please try again.';
      if (selectedFamily() && selectedFamily().familyName === family.familyName) {
        availabilityStatus.hidden = false;
        availabilityStatus.textContent = 'Could not open the official publisher source. ' + message;
      }
    };

    try {
      const result = onOpenSource(request);
      if (result && typeof result.then === 'function') return result.then(finish).catch(reject);
      finish();
      return result;
    } catch (error) {
      reject(error);
      return undefined;
    }
  }

  searchInput.addEventListener('input', () => {
    rebuildFamilyOptions(currentValue().familyName, currentValue());
    apply(false);
  });
  collectionSelect.addEventListener('change', () => {
    rebuildFamilyOptions(currentValue().familyName, currentValue());
    apply(false);
  });
  familySelect.addEventListener('change', () => {
    rebuildFaceOptions();
    update();
  });
  downloadButton.addEventListener('click', requestDownload);
  refreshButton.addEventListener('click', requestRefresh);
  sourceButton.addEventListener('click', requestPublisherSource);
  faceSelect.addEventListener('change', handleFaceChange);
  sizeInput.addEventListener('input', update);
  weightInput.addEventListener('input', update);
  italicInput.addEventListener('change', update);
  specimenInput.addEventListener('input', update);

  const initialFamily = typeof initialValue.familyName === 'string'
    ? initialValue.familyName
    : families[0] && families[0].familyName;
  sizeInput.value = String(boundedInteger(initialValue.fontSizePt === undefined ? 12 : initialValue.fontSizePt, MIN_FONT_SIZE, MAX_FONT_SIZE, 12));
  specimenInput.value = typeof initialValue.text === 'string' ? initialValue.text.slice(0, 240) : DEFAULT_SPECIMEN;
  rebuildCollectionOptions();
  rebuildFamilyOptions(initialFamily, {
    faceName: initialValue.faceName,
    style: initialValue.style === undefined ? 'normal' : initialValue.style,
    weight: initialValue.weight === undefined ? 400 : initialValue.weight,
    axes: initialValue.axes
  });
  if (initialValue.weight !== undefined) {
    weightInput.value = String(initialValue.weight);
  } else if (isRecord(initialValue.axes) && initialValue.axes.wght !== undefined) {
    weightInput.value = String(initialValue.axes.wght);
  }
  if (initialValue.style !== undefined) {
    italicInput.checked = initialValue.style === 'italic';
  } else if (initialValue.italic !== undefined) {
    italicInput.checked = initialValue.italic === true;
  } else {
    italicInput.checked = Boolean(selectedFace() && selectedFace().italic);
  }
  if (initialValue.weight === undefined && !(isRecord(initialValue.axes) && initialValue.axes.wght !== undefined)) updateInitialAxisWeight();
  updateConnectionUi();
  apply(false);

  return {
    element: root,
    getValue: currentValue,
    getAvailability() {
      const family = selectedFamily();
      if (!family) return { familyName: '', status: 'none' };
      if (family.availability === 'download-required') {
        return { familyName: family.familyName, status: 'download-required', packageId: family.packageId, version: family.version };
      }
      if (family.availability === 'publisher-source-required') {
        return {
          familyName: family.familyName,
          status: 'publisher-source-required',
          publisherName: family.publisherName,
          publisherSourceId: family.publisherSourceId
        };
      }
      return { familyName: family.familyName, status: 'ready' };
    },
    getConnectionMode() {
      return currentConnectionMode;
    },
    setConnectionMode(nextMode) {
      currentConnectionMode = normalizeConnectionMode(nextMode);
      updateConnectionUi();
      apply(false);
      return currentConnectionMode;
    },
    setCollection,
    setValue(nextValue) {
      if (!isRecord(nextValue)) fail('setValue() expects an object.');
      const previous = currentValue();
      const preferredFamily = nextValue.familyName === undefined ? familySelect.value : nextValue.familyName;
      const preferredFace = nextValue.faceName === undefined ? previous.faceName : nextValue.faceName;
      const preferredStyle = nextValue.style === undefined ? previous.style : nextValue.style;
      const preferredAxes = nextValue.axes === undefined ? previous.axes : nextValue.axes;
      const preferredWeight = nextValue.weight === undefined
        ? (isRecord(preferredAxes) && preferredAxes.wght !== undefined ? preferredAxes.wght : previous.weight)
        : nextValue.weight;
      if (nextValue.fontSizePt !== undefined) sizeInput.value = String(nextValue.fontSizePt);
      if (nextValue.text !== undefined) specimenInput.value = String(nextValue.text).slice(0, 240);
      rebuildFamilyOptions(preferredFamily, {
        faceName: preferredFace,
        style: preferredStyle,
        weight: preferredWeight,
        axes: preferredAxes
      });
      weightInput.value = String(preferredWeight);
      italicInput.checked = preferredStyle === 'italic';
      update();
      return currentValue();
    }
  };
}
  root.BrightdeskFontPicker = Object.freeze({
    normalizeFontFamilies,
    escapeFontFamily,
    createFontPicker
  });
})(typeof window === 'object' ? window : globalThis);
