# Microsoft Fluent UI Web Components — upstream provenance

- Repository: https://github.com/microsoft/fluentui
- Component package: `@fluentui/web-components`
- Package version observed in the upstream package manifest: `3.2.6`
- Source revision copied: `e94c027c56db4f2b5596fdcec57a2f7486c27ef0`
- Revision date: 2026-12-11
- Licence: MIT; see `LICENSE` in this folder.
- Upstream package folder: https://github.com/microsoft/fluentui/tree/e94c027c56db4f2b5596fdcec57a2f7486c27ef0/packages/web-components

## Component families preserved

- button
- checkbox
- dialog
- menu
- menu-item
- text-input

The copied source files are kept in their original component folders. They have not been wired into Brightdesk runtime. The source depends on FAST, Fluent UI shared patterns, tokens and other modules. Integrate only after vendoring the complete local dependency closure, adding all dependency notices, adapting the theme to Brightdesk's own branding, and passing accessibility and product tests.

No Microsoft CDN, account, cloud API or remote runtime connection is used.


## Additional source files copied — 12 December 2026

Nineteen additional source files were copied from the exact pinned upstream revision `e94c027c56db4f2b5596fdcec57a2f7486c27ef0`. All 19 Git blob hashes match the corresponding source content. The additions complete the relative TypeScript source graph for the selected **button** and **checkbox** pilot controls: Fluent registration, shared patterns/utilities, design-token references, component definitions, TypeScript styles/templates and registration entry points.

The branch also contains `tests/fluentui-source-closure.test.js`, which checks the required pilot source files, the retained upstream MIT notice and every relative source import, while limiting the selected pilot's external import boundary to `@microsoft/fast-element`.

This remains source intake only. The product has not yet pinned/locked `@microsoft/fast-element`, compiled or bundled these components, mapped the Fluent token variables to Brightdesk-owned tokens, or loaded either control in its Electron renderer. The other copied Fluent UI component families still need independent dependency-closure work.
