'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const vendorRoot = path.resolve(__dirname, '..', 'src', 'vendor', 'microsoft', 'fluentui-web-components');

const pilotFiles = [
  'fluent-design-system.ts',
  'patterns/start-end.ts',
  'utils/apply-mixins.ts',
  'utils/autofocus.ts',
  'utils/element-internals.ts',
  'utils/support.ts',
  'utils/template-helpers.ts',
  'utils/typings.ts',
  'utils/display.ts',
  'theme/design-tokens.ts',
  'styles/states/index.ts',
  'button/button.base.ts',
  'button/button.options.ts',
  'button/button.ts',
  'button/button.definition.ts',
  'button/button.styles.ts',
  'button/button.template.ts',
  'button/define.ts',
  'checkbox/checkbox.base.ts',
  'checkbox/checkbox.options.ts',
  'checkbox/checkbox.ts',
  'checkbox/checkbox.definition.ts',
  'checkbox/checkbox.styles.ts',
  'checkbox/checkbox.template.ts',
  'checkbox/define.ts',
];

test('the Fluent UI button and checkbox pilot source is present', () => {
  for (const relativePath of pilotFiles) {
    const absolutePath = path.join(vendorRoot, relativePath);
    assert.ok(fs.existsSync(absolutePath), 'Missing pinned Fluent UI source: ' + relativePath);
    assert.ok(fs.statSync(absolutePath).isFile(), 'Expected a source file: ' + relativePath);
  }

  assert.ok(fs.existsSync(path.join(vendorRoot, 'LICENSE')), 'The upstream MIT licence notice must remain present.');
});

test('every relative import used by the Fluent UI button and checkbox pilot resolves locally', () => {
  const externalImports = new Set();

  for (const relativePath of pilotFiles) {
    const absolutePath = path.join(vendorRoot, relativePath);
    const source = fs.readFileSync(absolutePath, 'utf8');
    const imports = source.matchAll(/(?:from\s*|import\s*)['"]([^'"]+)['"]/g);

    for (const match of imports) {
      const specifier = match[1];
      if (!specifier.startsWith('.')) {
        externalImports.add(specifier);
        continue;
      }

      const resolvedPath = path.resolve(path.dirname(absolutePath), specifier.replace(/\.js$/, '.ts'));
      assert.ok(
        resolvedPath.startsWith(vendorRoot + path.sep),
        'Import escapes the pinned vendor folder: ' + relativePath + ' -> ' + specifier
      );
      assert.ok(
        fs.existsSync(resolvedPath),
        'Unresolved local import: ' + relativePath + ' -> ' + specifier
      );
    }
  }

  assert.deepEqual([...externalImports].sort(), ['@microsoft/fast-element']);
});
