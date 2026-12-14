# Brightdesk Notes

> **Portfolio contract:** This repository follows the [Brightdesk Portfolio Charter](https://github.com/conz20/Brightdesk-suite/blob/main/docs/architecture/BRIGHTDESK_PORTFOLIO_CHARTER.md) alongside its repository-specific requirements.


<p align="center"><img src="src/branding/mark.svg" alt="Brightdesk brand mark" width="82" height="82"><br><strong>Brightdesk</strong></p>
<p align="center"><img src="src/branding/icons/notes.svg" alt="Brightdesk Notes application icon" width="112" height="112"></p>

<p align="center"><strong>Capture notes, pages, sections, lists and ideas.</strong></p>

<p align="center"><a href="https://raw.githubusercontent.com/conz20/Brightdesk-Notes/main/src/branding/previews/notes.svg"><img src="src/branding/previews/notes.svg" alt="Brightdesk Notes interface design" width="100%"></a></p>

<p align="center"><sub>Select the interface image to open the full-size design.</sub></p>

> **Interface design artwork — not a screenshot.** This image shows the intended Brightdesk interface. It is not a capture from the running desktop build. A genuine product screenshot will be added after the current desktop build has been launched and its primary workflow verified.

Brightdesk Notes is a dedicated desktop application within the independent Brightdesk Office Suite. It uses the shared Brightdesk design language and opens directly into Notes.

## Shared Brightdesk design standard

This product follows the [Brightdesk visual and interaction standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md) for branding, icon usage, layout, responsive behaviour and accessibility.



### Live interaction motion

The shared motion stylesheet now animates the entry of the document and product workspaces, the Get apps and Languages views, and native disclosure-panel content. Product buttons use the shared timing and easing scale while preserving the existing horizontal navigation hover treatment. Update checks and downloads show a decorative loading spinner beside the live status text; presentation mode uses the shared open/close overlay and closes immediately when reduced motion is requested.

## Shared motion foundation

This product bundles the canonical Brightdesk motion stylesheet locally at `src/motion.css`, loaded after `src/design-system.css`. Existing product controls use the shared fast timing and standard easing tokens (120 ms); the shared scale also defines 180 ms and 260 ms transitions. Reusable surface, interactive-control, overlay, progress and loading-indicator primitives are available for product-owned components.

The stylesheet is packaged with the desktop product and does not load from GitHub or another network service at runtime. The `prefers-reduced-motion: reduce` setting disables the shared transitions and spinner animation. Motion does not replace keyboard focus, accessibility semantics or component-specific state handling.

## Cross-platform consistency

The Windows, macOS and Linux editions use the same approved Brightdesk interface and supported product scope. Shared layout, typography, spacing, component states and navigation follow the [Brightdesk visual and interaction standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md). This product's original icon and approved accent remain the same on every operating system. Only operating-system integrations such as window controls, native file dialogs, keyboard conventions and package formats may adapt to platform conventions.

| Operating system | Configured package targets |
| --- | --- |
| Windows | x64 NSIS installer (.exe) |
| macOS | Universal disk image (.dmg), package installer (.pkg) and archive (.zip) |
| Linux | x64 AppImage (.AppImage) and Debian package (.deb) |

These are configured build targets, not confirmation that a package has passed its native build, installation, upgrade and removal checks. Each operating system must pass its own release verification before its download is described as available.

**Terms and first launch:** A valid acceptance of the current Brightdesk Terms and Conditions is required before the product opens. When no current acceptance record exists, a blocking agreement window is shown. Accept continues; declining or closing the window exits the product. This first-use gate is present in the product source for Windows, macOS and Linux. Follow any additional agreement shown by the native installer.

**Updates and removal:** The approved product version and feature scope must remain aligned across all operating systems. Update packages must come from the same tested release. Native installation and removal controls can differ by operating system, but the expected outcome is consistent: remove the product without silently deleting local project data. Do not claim update, upgrade or uninstall verification for an operating system until its native workflow has passed. When official update delivery is configured, Brightdesk never downloads or installs updates in the background: customers choose **Download update** and then **Install update** themselves.

## Current first-use workflows

- Capture and edit quick notes and ideas.
- Keep note text saved locally as you work.
- Choose an approved bundled or locally installed font family for each note using the existing family menu or the searchable **Browse fonts** panel. The shared browser combines the eight offline Brightdesk families with fonts detected by the local operating system; applying a choice saves only the family preference for that note and does not change its text.
- Markdown and plain-text exports remain unformatted and contain the note text only.
- Export a note as Markdown or plain text.
- Use the shared Brightdesk display-language and spelling tools where supported.

The note editor's font-family choice is a local display preference. It does not embed or redistribute font files, and it is not included in Markdown or plain-text exports.

### Local system-font discovery

The Notes host has a sender-validated Electron bridge for local operating-system font discovery. The pinned Brightdesk Type Preview contract validates OS-reported family and face metadata; platform collectors use Windows DirectWrite, macOS Core Text or Linux Fontconfig. Discovery runs locally, does not access the network, and never installs fonts or reads customer document text.

The shared **Browse fonts** panel uses the same searchable local catalogue in online and offline modes. It combines the eight bundled Brightdesk font families with families and faces reported by the local operating system. Search, filtering, catalogue details and real local previews remain available offline. Applying a choice changes only the note's saved font-family preference; the advanced picker controls for face, size and weight are hidden because Notes currently stores only the family choice.

Aptos, Aptos Display, Aptos Mono, Aptos Narrow and Aptos Serif appear as searchable publisher-only entries when absent from the local system. They become selectable only when native discovery reports an exact installed family and real face metadata. An absent Aptos entry has no local face or false preview. A user can select **Open official source** to visit Microsoft's fixed official Download Center page; the renderer sends only the opaque `microsoft-aptos` source ID to the trusted main process. Brightdesk does not fetch, proxy, cache, package, install, embed or redistribute Aptos. If a platform helper has not been built or packaged, Notes retains the normal Inter fallback and must not claim that Aptos is installed.

Signed Brightdesk font-package downloads and online catalogue refresh are not connected to Notes yet. Those actions remain disabled until the approved signed Resource Delivery path is implemented. The product's general updater is not treated as a font service.

The standalone installer build compiles and stages the matching native helper before Electron Builder packages it, then checks that the helper is present and executable in the packaged app; the macOS check also requires both universal CPU slices. Linux Debian packages declare the Fontconfig runtime dependency. The shared Linux, Windows and macOS collectors have passed their live build/adapter acceptance matrix in the public Brightdesk Suite workflow [#49212752982](https://github.com/conz20/Brightdesk-suite/actions/runs/49212752982); this validates the vendored collector sources, not a Notes-specific installer. Notes still requires its own successful full test suite and packaged-installer acceptance before this product integration can be marked complete. The dedicated GitHub Actions workflow builds and tests each collector on its matching hosted operating system. Actual runtime and installer verification remains pending until those jobs execute successfully on allocated runners.

**Known boundaries:** The current Notes workflow is a quick-note editor. Do not describe notebook hierarchies, sections, linked pages, attachments or collaborative notebooks as finished features.
## Desktop installers

| Platform | Installer |
| --- | --- |
| Windows | Windows x64 installer (.exe) |
| macOS | Universal installer (.dmg), package (.pkg) and archive (.zip) |
| Linux | x64 AppImage and Debian package (.deb) |

Installers are built and verified by this repository's release workflow. Publishing a GitHub Release is a separate manual choice and is disabled by default.

The complete ten-product desktop suite remains available from [Brightdesk-suite](https://github.com/conz20/Brightdesk-suite).

## Quality and security

Pull requests and pushes run the product and shared-engine test suite, verify the dependency lock and third-party licences, check release preflight and block high-severity dependency vulnerabilities. The same checks repeat daily. Dependabot checks npm packages and GitHub Actions weekly.

## Run from source

Use Node.js **24.22.2**.

This update uses Electron **45.6.1**, which embeds Node.js **24.23.0**. Electron's bundled runtime is separate from the development runtime. The coordinated Node.js **26.14.0 LTS** toolchain update is tracked separately in [Brightdesk Notes PR #51](https://github.com/conz20/Brightdesk-Notes/pull/51) and must be reconciled before these changes are integrated together.

    npm ci
    npm start

To build and verify an installer on its native operating system:

    npm run dist:product:mac
    npm run verify:product:mac

Use win on Windows or linux on Linux instead of mac.

## Project structure

- src/ — Brightdesk desktop renderer and product modules.
- `src/branding/icons/notes.svg` — original Brightdesk Notes application icon.
- `src/branding/previews/notes.svg` — workspace interface design.
- scripts/ — build and release verification tools.
- tests/ — automated product and shared-engine tests.

## Related project

[Brightdesk Office Suite](https://github.com/conz20/Brightdesk-suite) brings all ten approved Brightdesk products together in one desktop installer.

## Licence and project identity

Brightdesk Notes source code is licensed under the standard MIT License in [LICENSE](LICENSE). MIT permits use, modification and redistribution of covered code, including commercial use and sale, provided the required notices are retained. Official Brightdesk downloads remain free of charge; that distribution policy does not narrow the MIT rights already granted.

MIT does not grant a general right to present a modified build as an official Brightdesk release or to use Brightdesk branding misleadingly. Third-party dependencies, fonts and other bundled resources retain their own terms; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The portfolio-wide [licensing and brand standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/LICENSING_AND_BRAND_STANDARD.md) and [official release identity policy](https://github.com/conz20/Brightdesk-suite/blob/main/BRAND-AND-RELEASE-IDENTITY.md) explain those boundaries.

## CI and installer build cadence

Pull requests and pushes to `main` run the product validation job. Markdown-only changes are excluded from this test workflow because they do not change executable product code; the README freshness check remains responsible for documentation changes.

A scheduled maintenance validation runs every **Wednesday at 04:41 UTC**. The scheduled run performs the Ubuntu-based test, release-preflight and dependency-audit job only; it does not create desktop installers.

The required test and README checks use GitHub-hosted Ubuntu runners; no private Mac runner or personal computer is needed. Windows, macOS and Linux installer builds remain manual, separate GitHub-hosted jobs. Publishing remains a separate opt-in action after all platform builds pass. No installer matrix runs on ordinary pull requests or pushes.

## Documentation freshness

The root README is maintained alongside the product, not as an end-of-project task. Every pull request that changes application code, tests, UI, design assets, screenshots, icons, configuration, dependencies, packaging, or build/release workflows must also update this README in the same pull request. Keep feature status, screenshots and visual references, application icons, setup/build instructions, platform compatibility, and repository links aligned with the latest verified implementation. Describe planned or untested functionality as planned, never as completed. The **README freshness** GitHub Actions check requires a root `README.md` update whenever a pull request or direct push to `main` changes a non-Markdown file; a passing check confirms inclusion, while reviewers remain responsible for checking factual accuracy and current visuals.


## Shared local storage foundation

This product vendors the browser-compatible JSON storage helper from [Brightdesk Common Libraries](https://github.com/conz20/Brightdesk-Common-Libs/blob/0f1bd6bc1c4d88466dea4bd35f89f69660ad7d3c/src/browser/json-storage.js). The upstream commit is `0f1bd6bc1c4d88466dea4bd35f89f69660ad7d3c`; the source Git blob is pinned to `c32eed522d283bcf24aeda25729c79f655b37497`.

The checked-in copy is loaded locally before the renderer. It is not fetched from a package registry or any remote service at runtime. Existing document keys are preserved: current documents continue to save under `brightdesk-docs-v3`, legacy `brightdesk-docs-v2` data remains readable, and setup preferences remain under `brightdesk-app-setup-v1`. Document content and settings remain on this device.

## Customer network policy

Once installed, this product uses the internet only to check for, download and install official Brightdesk updates. The product does not provide separate in-product installer downloads, customer accounts, passwords, profiles, subscriptions, cloud storage or online services. Normal product work remains local and available offline. Initial installer distribution takes place outside the running product. Spelling checks run locally. Already-installed, integrity-verified dictionaries remain available offline. Entries that are not included in this build are catalogue information only and cannot be downloaded in-product. Future dictionary pack discovery, download and updates must use verified official Brightdesk resources; automatic hybrid fallback and the complete pack catalogue are still pending for this product.


## Shared local JSON storage

Notes uses the Brightdesk Common-Libs JSON storage helper from a checked-in local copy at `src/vendor/brightdesk-common-libs/json-storage.js`. The renderer loads it before `app.js`; no package registry, GitHub access or runtime network request is required. `src/vendor/brightdesk-common-libs/UPSTREAM.json` records the exact upstream revision and Git blob SHA. The consumer test verifies that provenance and the local storage contract.

## Application identity

The Electron main process validates the configured product ID against the shared ten-product catalogue exported by `src/standalone-downloads.js`. The startup import is covered by `tests/main-product-catalog.test.js`, which guards the approved product list so unsupported IDs cannot enter the product launch path.

## Test discovery

`npm test` uses Node.js 24's built-in automatic test discovery (`node --test`). It runs discovered test files under `tests/`, including newly added regression tests, without maintaining a manually curated file list. Platform-specific installer acceptance must still be run on the relevant native operating system; a macOS test run does not verify Windows or Linux installer behaviour.


## Dependency security

ExcelJS's nested `unzipper` dependency is pinned to the patched `0.12.5` release. The lockfile and regression test guard the resolved version, and GitHub Actions runs the high-severity npm audit.

## Imported Microsoft source code

The Microsoft Fluent UI Web Components source snapshot is committed on this repository's `main` branch under `src/vendor/microsoft/fluentui-web-components/` for engineering review. It is not yet loaded by the Brightdesk Notes runtime. Before use, the complete FAST dependency set must be bundled locally, Brightdesk styling and accessibility reviewed, and product tests passed. See [the Microsoft source import map](docs/MICROSOFT_SOURCE_IMPORT_MAP.md).

Brightdesk is an independent product; these source imports do not imply Microsoft affiliation.


## Offline font families

Brightdesk Notes includes eight font families for offline typography: Inter, Roboto, Open Sans, IBM Plex Sans, Playfair Display, Carter One, Archivo and Geist Mono. Original font files and full OFL 1.1 notices are stored under `src/assets/fonts/` and `src/licenses/fonts/`. Shared `src/fonts.css` exposes local family variables and utility classes. The shared Notes font browser uses a pinned local Brightdesk Design System picker, Brightdesk Fonts catalogue and Type Preview adapter; its browser build can be regenerated with `npm run build:font-picker-browser` and checked with `npm run check:font-picker-browser`. Aptos is never bundled by Brightdesk; the five Aptos family names are local-system compatibility entries or user-initiated Microsoft publisher references only.
