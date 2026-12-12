# Brightdesk Notes — shared foundation audit

**Reviewed:** 12 December 2026  
**Repository:** `conz20/Brightdesk-Notes`  
**Review branch:** `feature/notes-notebook-foundation`  
**Reviewed head:** `be833df9b3996d0d69b27701eb5b4b32db43ac6c`

This review is deliberately limited to Brightdesk Notes and the shared Brightdesk foundations that can materially improve it. It does not expand the scope of the other nine products.

## Findings

| Shared area | What Notes has today | What is not ready or is missing |
|---|---|---|
| Common-Libs storage | The review branch vendors `src/browser/json-storage.js` locally, records its upstream commit and Git blob SHA in `src/vendor/brightdesk-common-libs/UPSTREAM.json`, loads it before `app.js`, and includes a consumer test for provenance, load order and legacy storage keys. | Keep this local/offline integration. Do not add a runtime package-registry or GitHub dependency. Recheck the pinned source and consumer test when Common-Libs changes. |
| Design System | Notes loads local `design-system.css` and `motion.css`. The product stylesheet owns Notes' visual treatment and accent; the motion file contains shared motion primitives plus additional product/suite animation rules. `app.js` recognises the Notes product launch argument. | The current `index.html` does not load the canonical Design-System `tokens.css` or `product-window.css`. The app does not add the required `is-product-window` root class, the outer sidebar has no accessible collapse/expand control, and the shared shell's `.notes-wrap` selector does not match Notes' actual `.notes-notebook-workspace` element. The local motion file is extended and is not byte-for-byte identical to the canonical motion stylesheet. Integrate the shared shell with Notes-specific selectors and provenance without losing notebook navigation, styling or animation. |
| Localization | Notes currently carries its own local interface-language and proofing-language code, with bundled `en-AU`, `fr-FR`, `de-DE` and `es-ES` resources. | The shared Localization schema and offline resolver exist, but the shared repository reports no reviewed translated locales and no verified ten-product integration. Keep the existing Notes translations. Plan a later migration to the shared contract only when reviewed catalogues and a Notes product catalogue are available. Never conflate interface translations with spelling dictionaries or document proofing language. |
| Spelling | Notes has a local dictionary service and verifies bundled language resources. The service's upstream dictionary references are provenance metadata; its install path states that resources are delivered only through official Brightdesk updates and that it does not download from third-party dictionary hosts. | The shared Rust/Node-API spelling engine is not approved for customer use. The shared language-resource index reports zero verified downloadable dictionary packs. Keep the current local behaviour until the shared engine, packs, licences, installers and Windows/macOS/Linux product integration are approved. No remote document spellchecking. |
| Typography | Notes uses its local editor and the operating-system/browser font fallback. | Type Preview has useful local font-face and installed-system-font APIs, but product UI/native-helper integration and platform acceptance remain outstanding; the Brightdesk-Fonts catalogue currently has zero font families. Do not bundle unapproved font files. Integrate a Notes font picker when the catalogue, helper and licences pass their release gates. |
| Sync and sharing | Notes has a documented future design for optional online sharing; offline notebooks and local project data remain local. | No shared Brightdesk sync service or server exists. This must be a Notes-specific Brightdesk-owned capability, optional and self-hostable, with no OneDrive, Dropbox, Google Drive, paid provider, subscription, or external customer-data store. The online service is not implemented. |

## Notes work to add

- [ ] **Design-system alignment:** vendor the canonical Brightdesk Design-System token and product-window styles into the Notes source tree, with upstream commit/blob provenance. Load them locally before Notes' product-specific styles. Apply `is-product-window` only when the Notes desktop product is launched; keep Notes' notebook/section/page navigation inside its workspace and retain its own accent.
- [ ] **Product-window behaviour:** add an accessible collapse/expand control for the outer Brightdesk product navigation rail, with a correct accessible name and `aria-expanded` state. Add a Notes-owned selector for `.notes-notebook-workspace` rather than changing the shared Design-System stylesheet to fit one product. Verify the compact/expanded layout at supported desktop widths and ensure the notebook/page editor remains usable.
- [ ] **Design-system verification:** add consumer checks for local stylesheet load order, upstream provenance, keyboard focus, responsive navigation, readable contrast and reduced-motion behaviour. Keep Notes-specific motion extensions separate from the canonical shared motion primitives and reconcile them when the upstream stylesheet changes.
- [ ] **Shared localisation adoption:** add a Notes product catalogue to the shared contract and adopt the shared offline resolver only after its reviewed translation catalogues and integration tests are available. Preserve current Notes language resources until an equivalent or better reviewed replacement exists; English source text must always remain available offline.
- [ ] **Shared spelling-engine adoption:** evaluate and integrate the shared engine only after production approval, verified/licensed language packs, packaged native helpers and acceptance on Windows, macOS and Linux. Continue to check all text locally.
- [ ] **Typography integration:** add a Notes font-family/face picker using the shared Type Preview contract when its catalogue, native helper and platform tests are production-ready. Support locally installed system fonts, and only bundle fonts whose redistribution and embedding permissions are verified.
- [ ] **Notes-owned sync:** implement the separately approved Brightdesk Notes sync protocol/server in its own isolated service boundary. It must support optional self-hosting, client-side encryption, server-enforced permissions, conflict-safe sync, export/deletion and recovery. Keep local editing, saving, backup and export fully functional if no server exists or it is unavailable.
- [ ] **Online security boundary:** keep the current no-network renderer policy for offline use. When the optional Notes service is implemented, allow network connections only to the explicitly selected Brightdesk-compatible service endpoint; document and test the permitted endpoint rules. Do not weaken the Content Security Policy as a shortcut.
- [ ] **Cross-platform acceptance:** verify each Notes integration separately on Windows, macOS and Linux. Do not count shared-repository tests as proof that Notes has packaged or integrated the feature.

## Rules

1. Reuse an existing Brightdesk foundation when it is implemented, approved, compatible and locally packaged. Do not create a duplicate Notes implementation just because a shared repository exists.
2. A shared repository's design, draft PR, test result or README is not proof of a finished Notes integration.
3. Do not pull unfinished or unapproved shared code into customer builds.
4. Do not add mobile, web-only or non-desktop targets to Notes. Its supported desktop targets remain Windows, macOS and Linux.
5. Do not add paid services, subscriptions, usage charges, third-party consumer-cloud dependencies, advertising, telemetry or remote document processing.
6. Keep every new integration optional where practical and make the offline Notes experience independent of all network services.

## Evidence references

- [Brightdesk Common-Libs](https://github.com/conz20/Brightdesk-Common-Libs) — JSON storage API and local vendor guidance.
- [Brightdesk Design System](https://github.com/conz20/Brightdesk-Design-System) — `css/tokens.css`, `css/product-window.css`, `css/motion.css`.
- [Brightdesk Localization](https://github.com/conz20/Brightdesk-Localization) — translation catalogue contract and official resource-download boundaries.
- [Brightdesk Engine](https://github.com/conz20/Brightdesk-Engine) — shared local spelling engine; production approval is not granted.
- [Brightdesk Type Preview](https://github.com/conz20/Brightdesk-Type-Preview) — local font-face and installed-system-font APIs.
- [Brightdesk Fonts](https://github.com/conz20/Brightdesk-Fonts) — font catalogue and licensing evidence.

This audit is a tracking document, not a claim that any item above is complete. Update it only when the exact Notes branch has implementation and relevant verification evidence.
