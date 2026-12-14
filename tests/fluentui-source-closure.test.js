'use strict';
const crypto = require('node:crypto');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vendorRoot = path.resolve(__dirname, '..', 'src', 'vendor', 'microsoft', 'fluentui-web-components');
const manifestPath = path.join(vendorRoot, 'SOURCE_MANIFEST.json');
const sourceManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const pilotFiles = [
  "fluent-design-system.ts",
  "patterns/start-end.ts",
  "utils/apply-mixins.ts",
  "utils/autofocus.ts",
  "utils/element-internals.ts",
  "utils/support.ts",
  "utils/template-helpers.ts",
  "utils/typings.ts",
  "utils/display.ts",
  "theme/design-tokens.ts",
  "styles/states/index.ts",
  "button/button.base.ts",
  "button/button.options.ts",
  "button/button.ts",
  "button/button.definition.ts",
  "button/button.styles.ts",
  "button/button.template.ts",
  "button/define.ts",
  "checkbox/checkbox.base.ts",
  "checkbox/checkbox.options.ts",
  "checkbox/checkbox.ts",
  "checkbox/checkbox.definition.ts",
  "checkbox/checkbox.styles.ts",
  "checkbox/checkbox.template.ts",
  "checkbox/define.ts",
  "text-input/text-input.definition.ts",
  "text-input/text-input.styles.ts",
  "text-input/text-input.template.ts",
  "text-input/define.ts",
  "dialog/dialog.options.ts",
  "dialog/dialog.ts",
  "dialog/dialog.definition.ts",
  "dialog/dialog.styles.ts",
  "dialog/dialog.template.ts",
  "dialog/define.ts",
  "dropdown/dropdown.base.ts",
  "dropdown/dropdown.options.ts",
  "dropdown/dropdown.ts",
  "dropdown/dropdown.definition.ts",
  "dropdown/dropdown.styles.ts",
  "dropdown/dropdown.template.ts",
  "dropdown/define.ts",
  "listbox/listbox.options.ts",
  "listbox/listbox.ts",
  "listbox/listbox.definition.ts",
  "listbox/listbox.styles.ts",
  "listbox/listbox.template.ts",
  "listbox/define.ts",
  "option/option.options.ts",
  "option/option.ts",
  "option/option.definition.ts",
  "option/option.styles.ts",
  "option/option.template.ts",
  "option/define.ts",
  "utils/direction.ts",
  "utils/language.ts",
  "utils/request-idle-callback.ts",
  "utils/unique-id.ts",
  "styles/partials/typography.partials.ts",
  "menu/menu.definition.ts",
  "menu/menu.options.ts",
  "menu/menu.ts",
  "menu/menu.styles.ts",
  "menu/menu.template.ts",
  "menu/define.ts",
  "menu-item/menu-item.definition.ts",
  "menu-item/menu-item.options.ts",
  "menu-item/menu-item.ts",
  "menu-item/menu-item.styles.ts",
  "menu-item/menu-item.template.ts",
  "menu-item/define.ts",
];
function gitBlobSha(filePath) {
  const content = fs.readFileSync(filePath);
  return crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob ' + content.length + '\0', 'utf8'), content])).digest('hex');
}
test('the Fluent UI button, checkbox, text-input, dialog, dropdown, listbox, option, menu and menu-item pilot matches the pinned Microsoft source commit', () => {
  assert.ok(fs.existsSync(manifestPath), 'The pinned upstream source manifest must be present.');
  assert.equal(sourceManifest.schemaVersion, 1);
  assert.equal(sourceManifest.upstream.repository, 'microsoft/fluentui');
  assert.equal(sourceManifest.upstream.package, '@fluentui/web-components');
  assert.equal(sourceManifest.upstream.packageVersion, '3.2.6');
  assert.equal(sourceManifest.upstream.commit, 'e94c027c56db4f2b5596fdcec57a2f7486c27ef0');
  assert.equal(sourceManifest.license, 'MIT');
  assert.deepEqual(Object.keys(sourceManifest.files).sort(), pilotFiles.slice().sort());
  for (const relativePath of pilotFiles) {
    const absolutePath = path.join(vendorRoot, relativePath);
    assert.ok(fs.existsSync(absolutePath), 'Missing pinned Fluent UI source: ' + relativePath);
    assert.equal(gitBlobSha(absolutePath), sourceManifest.files[relativePath], 'Source does not match pinned Microsoft Git blob: ' + relativePath);
  }
  assert.ok(fs.existsSync(path.join(vendorRoot, 'LICENSE')), 'The upstream MIT licence notice must remain present.');
});
test('every relative import used by the Fluent UI button, checkbox, text-input, dialog, dropdown, listbox, option, menu and menu-item pilot resolves locally', () => {
  const externalImports = new Set();
  for (const relativePath of pilotFiles) {
    const absolutePath = path.join(vendorRoot, relativePath);
    const source = fs.readFileSync(absolutePath, 'utf8');
    const imports = source.matchAll(/(?:from\s*|import\s*)['"]([^'"]+)['"]/g);
    for (const match of imports) {
      const specifier = match[1];
      if (!specifier.startsWith('.')) { externalImports.add(specifier); continue; }
      const resolvedPath = path.resolve(path.dirname(absolutePath), specifier.replace(/\.js$/, '.ts'));
      assert.ok(resolvedPath.startsWith(vendorRoot + path.sep), 'Import escapes pinned vendor folder: ' + relativePath + ' -> ' + specifier);
      assert.ok(fs.existsSync(resolvedPath), 'Unresolved local import: ' + relativePath + ' -> ' + specifier);
    }
  }
  assert.deepEqual([...externalImports].sort(), ['@microsoft/fast-element']);
});
