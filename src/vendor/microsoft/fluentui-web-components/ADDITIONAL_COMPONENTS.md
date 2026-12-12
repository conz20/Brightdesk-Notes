# Microsoft Fluent UI source acquisition — additional components

Source snapshot date: 2026-12-12  
Upstream: https://github.com/microsoft/fluentui/tree/master/packages/web-components/src  
Observed upstream package version: `@fluentui/web-components` 3.2.6  
Licence: MIT — original Microsoft licence retained at `src/vendor/microsoft/fluentui-web-components/LICENSE`.

## Copied source groups

- Button and checkbox component snapshots (already preserved in their component folders).
- Menu and dialog components (preserved with their component-level source notes).
- Text input, multi-line text area and dropdown components, including their upstream base classes where present, options, component classes, CSS styles and HTML templates.

These sources are retained to accelerate future UI implementation across Brightdesk. They are **not yet connected to the live renderer**. The upstream TypeScript components import FAST and other Fluent UI internal modules. A complete local dependency closure, local build/bundling, Brightdesk theme mapping, accessibility checks and functional tests are still required before runtime integration.

## Brightdesk boundaries

- Keep Brightdesk's names, product identity, interface artwork, fonts, icons and branding original.
- Do not include Microsoft's separately licensed font or icon assets.
- Do not add OneDrive, cloud-drive storage, SharePoint document storage, cloud file sharing, file syncing, Microsoft Graph, Microsoft account sign-in, external CDNs or remote document services.
- Any future component integration must bundle locally and work offline.
- Retain upstream MIT copyright and licence notices with the copied source.
