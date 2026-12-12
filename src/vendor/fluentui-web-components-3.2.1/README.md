# Microsoft Fluent UI Web Components source intake

Selected unchanged source files from Microsoft's `@fluentui/web-components` 3.2.1.

- Source: https://github.com/microsoft/fluentui/tree/%40fluentui/web-components_v3.2.1/packages/web-components
- Licence: MIT; see the original `LICENSE` file here.
- Included: design tokens, button styles/template/options, checkbox styles/template.

These files are retained for future integration and are not yet imported into the Brightdesk runtime. They depend on the wider Fluent UI source graph and packages including `@microsoft/fast-element`, `@fluentui/tokens`, and `tslib`. Do not treat this partial intake as a working component library.

Brightdesk must retain its own names, identity, colours, fonts, icons and artwork. Microsoft fonts/icons are excluded because they have separate asset terms. No OneDrive, cloud drive, SharePoint storage, syncing, cloud sharing or remote document-storage code is included. Any future integration must be local/offline and tested.
