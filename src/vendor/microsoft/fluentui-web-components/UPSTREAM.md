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
